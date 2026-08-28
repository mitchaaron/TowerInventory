const express = require('express');
const pool = require('../db');

const router = express.Router();

function isValidDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

router.post('/', async (req, res) => {
  const locationId = req.body?.location_id;
  const categoryId = req.body?.category_id;
  const inventoryDate = req.body?.date;
  const updatedBy = String(req.body?.updated_by || '').trim() || null;
  const submittedValues = Array.isArray(req.body?.values)
    ? req.body.values
    : [];

  if (!locationId || !categoryId || !isValidDate(inventoryDate)) {
    return res.status(400).json({
      ok: false,
      error: 'location_id, category_id and date (YYYY-MM-DD) are required'
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const categoryResult = await client.query(`
      SELECT
        c.id,
        c.location_id,
        c.name,
        c.sort_order
      FROM inventory_categories c
      JOIN inventory_locations l
        ON l.id = c.location_id
      WHERE c.id = $1
        AND c.location_id = $2
        AND l.is_template = FALSE
      LIMIT 1
    `, [categoryId, locationId]);

    if (categoryResult.rows.length === 0) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        ok: false,
        error: 'Category not found'
      });
    }

    const category = categoryResult.rows[0];

    const reportResult = await client.query(`
      INSERT INTO inventory_reports (
        location_id,
        inventory_date,
        created_by,
        updated_by
      )
      VALUES ($1, $2, $3, $3)

      ON CONFLICT (location_id, inventory_date)
      DO UPDATE SET
        updated_by = EXCLUDED.updated_by

      RETURNING id
    `, [
      locationId,
      inventoryDate,
      updatedBy
    ]);

    const reportId = reportResult.rows[0].id;

    let reportCategoryResult = await client.query(`
      SELECT
        id,
        expected_value_count
      FROM inventory_report_categories
      WHERE report_id = $1
        AND source_category_id = $2
      LIMIT 1
    `, [
      reportId,
      categoryId
    ]);

    let reportCategoryId;

    if (reportCategoryResult.rows.length === 0) {
      const expectedResult = await client.query(`
        SELECT
          (
            SELECT COUNT(*)
            FROM inventory_items
            WHERE category_id = $1
              AND is_active = TRUE
          )
          *
          (
            SELECT COUNT(*)
            FROM inventory_count_types
            WHERE category_id = $1
              AND is_active = TRUE
          ) AS expected_count
      `, [categoryId]);

      const expectedCount =
        Number(expectedResult.rows[0].expected_count || 0);

      const insertCategoryResult = await client.query(`
        INSERT INTO inventory_report_categories (
          report_id,
          source_category_id,
          category_name_snapshot,
          category_sort_order_snapshot,
          expected_value_count,
          last_saved_by,
          last_saved_at
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          NOW()
        )
        RETURNING id
      `, [
        reportId,
        categoryId,
        category.name,
        category.sort_order,
        expectedCount,
        updatedBy
      ]);

      reportCategoryId =
        insertCategoryResult.rows[0].id;

      await client.query(`
        INSERT INTO inventory_report_values (
          report_category_id,
          source_item_id,
          source_count_type_id,

          item_name_snapshot,
          item_sort_order_snapshot,

          count_type_name_snapshot,
          count_type_sort_order_snapshot,
          field_type_snapshot,

          has_value,
          updated_by
        )
        SELECT
          $1,
          i.id,
          ct.id,

          i.name,
          i.sort_order,

          ct.name,
          ct.sort_order,
          ct.field_type,

          FALSE,
          $2

        FROM inventory_items i
        CROSS JOIN inventory_count_types ct

        WHERE i.category_id = $3
          AND i.is_active = TRUE
          AND ct.category_id = $3
          AND ct.is_active = TRUE

        ORDER BY
          i.sort_order,
          ct.sort_order
      `, [
        reportCategoryId,
        updatedBy,
        categoryId
      ]);
    } else {
      reportCategoryId =
        reportCategoryResult.rows[0].id;
    }

    const snapshotResult = await client.query(`
      SELECT
        id,
        source_item_id,
        source_count_type_id,
        field_type_snapshot
      FROM inventory_report_values
      WHERE report_category_id = $1
      ORDER BY
        item_sort_order_snapshot,
        count_type_sort_order_snapshot
    `, [reportCategoryId]);

    const submittedMap = new Map();

    for (const entry of submittedValues) {
      const itemId = entry?.item_id;
      const countTypeId = entry?.count_type_id;

      if (!itemId || !countTypeId) {
        continue;
      }

      submittedMap.set(
        `${itemId}|${countTypeId}`,
        entry.value
      );
    }

    const dropdownOptionIds = [];

    for (const row of snapshotResult.rows) {
      if (row.field_type_snapshot !== 'dropdown') {
        continue;
      }

      const key =
        `${row.source_item_id}|${row.source_count_type_id}`;

      const value = submittedMap.get(key);

      if (
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ''
      ) {
        dropdownOptionIds.push(String(value));
      }
    }

    const dropdownOptions = new Map();

    if (dropdownOptionIds.length > 0) {
      const optionResult = await client.query(`
        SELECT
          id,
          count_type_id,
          label,
          option_rank,
          sort_order
        FROM inventory_count_options
        WHERE id = ANY($1::UUID[])
      `, [dropdownOptionIds]);

      for (const option of optionResult.rows) {
        dropdownOptions.set(option.id, option);
      }
    }

    for (const row of snapshotResult.rows) {
      const key =
        `${row.source_item_id}|${row.source_count_type_id}`;

      const submittedValue = submittedMap.has(key)
        ? submittedMap.get(key)
        : null;

      let hasValue = false;

      let numericValue = null;
      let booleanValue = null;
      let textValue = null;

      let selectedOptionId = null;
      let selectedOptionLabel = null;
      let selectedOptionRank = null;
      let selectedOptionSortOrder = null;

      if (
        submittedValue !== null &&
        submittedValue !== undefined &&
        submittedValue !== ''
      ) {
        if (row.field_type_snapshot === 'dropdown') {
          const option =
            dropdownOptions.get(String(submittedValue));

          if (!option) {
            throw new Error(
              `Invalid dropdown option for ${key}`
            );
          }

          if (
            option.count_type_id !==
            row.source_count_type_id
          ) {
            throw new Error(
              `Dropdown option does not belong to count type for ${key}`
            );
          }

          hasValue = true;

          selectedOptionId = option.id;
          selectedOptionLabel = option.label;
          selectedOptionRank = option.option_rank;
          selectedOptionSortOrder = option.sort_order;
        }

        else if (
          row.field_type_snapshot === 'integer'
        ) {
          const number = Number(submittedValue);

          if (
            !Number.isFinite(number) ||
            !Number.isInteger(number)
          ) {
            throw new Error(
              `Invalid integer value for ${key}`
            );
          }

          hasValue = true;
          numericValue = number;
        }

        else if (
          row.field_type_snapshot === 'decimal'
        ) {
          const number = Number(submittedValue);

          if (!Number.isFinite(number)) {
            throw new Error(
              `Invalid decimal value for ${key}`
            );
          }

          hasValue = true;
          numericValue = number;
        }

        else if (
          row.field_type_snapshot === 'yes_no' ||
          row.field_type_snapshot === 'checkbox'
        ) {
          if (
            submittedValue !== true &&
            submittedValue !== false
          ) {
            throw new Error(
              `Invalid boolean value for ${key}`
            );
          }

          hasValue = true;
          booleanValue = submittedValue;
        }

        else if (
          row.field_type_snapshot === 'text'
        ) {
          const text = String(submittedValue).trim();

          if (text !== '') {
            hasValue = true;
            textValue = text;
          }
        }
      }

      await client.query(`
        UPDATE inventory_report_values
        SET
          has_value = $2,

          numeric_value = $3,
          boolean_value = $4,
          text_value = $5,

          selected_option_id = $6,
          selected_option_label_snapshot = $7,
          selected_option_rank_snapshot = $8,
          selected_option_sort_order_snapshot = $9,

          updated_by = $10

        WHERE id = $1
      `, [
        row.id,
        hasValue,

        numericValue,
        booleanValue,
        textValue,

        selectedOptionId,
        selectedOptionLabel,
        selectedOptionRank,
        selectedOptionSortOrder,

        updatedBy
      ]);
    }

    await client.query(`
      UPDATE inventory_report_categories
      SET
        last_saved_by = $2,
        last_saved_at = NOW()
      WHERE id = $1
    `, [
      reportCategoryId,
      updatedBy
    ]);

    const progressResult = await client.query(`
      SELECT
        COUNT(*) FILTER (
          WHERE item_complete = TRUE
        )::INTEGER AS entered,

        COUNT(*)::INTEGER AS expected

      FROM (
        SELECT
          source_item_id,
          BOOL_AND(has_value) AS item_complete

        FROM inventory_report_values

        WHERE report_category_id = $1

        GROUP BY source_item_id
      ) item_progress
    `, [reportCategoryId]);

    await client.query('COMMIT');

    res.json({
      ok: true,

      report_id: reportId,
      report_category_id: reportCategoryId,

      progress: {
        entered:
          progressResult.rows[0].entered,
        expected:
          progressResult.rows[0].expected
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');

    console.error(
      'Error saving inventory category:',
      error
    );

    res.status(500).json({
      ok: false,
      error: error.message ||
        'Unable to save inventory category'
    });
  } finally {
    client.release();
  }
});

module.exports = router;