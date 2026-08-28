const express = require('express');
const pool = require('../db');

const router = express.Router();

function isValidDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function makeValue(row, prefix, fieldType, includeDate = false) {
  const hasValue = row[`${prefix}_has_value`];

  if (!hasValue) {
    return null;
  }

  let value = null;
  let displayValue = null;

  if (fieldType === 'dropdown') {
    value = row[`${prefix}_selected_option_id`];
    displayValue = row[`${prefix}_selected_option_label`];
  } else if (fieldType === 'integer' || fieldType === 'decimal') {
    const raw = row[`${prefix}_numeric_value`];

    value = raw === null || raw === undefined
      ? null
      : Number(raw);

    displayValue = value;
  } else if (fieldType === 'yes_no' || fieldType === 'checkbox') {
    value = row[`${prefix}_boolean_value`];
    displayValue = value ? 'Yes' : 'No';
  } else if (fieldType === 'text') {
    value = row[`${prefix}_text_value`];
    displayValue = value;
  }

  const result = {
    value,
    display_value: displayValue
  };

  if (fieldType === 'dropdown') {
    result.option_id = row[`${prefix}_selected_option_id`];
    result.option_label = row[`${prefix}_selected_option_label`];
    result.option_rank = row[`${prefix}_selected_option_rank`];
  }

  if (includeDate) {
    result.inventory_date = row.previous_inventory_date;
  }

  return result;
}

router.get('/', async (req, res) => {
  const locationId = req.query.location_id;
  const categoryId = req.query.category_id;
  const inventoryDate = req.query.date;

  if (!locationId || !categoryId || !isValidDate(inventoryDate)) {
    return res.status(400).json({
      ok: false,
      error: 'location_id, category_id and date (YYYY-MM-DD) are required'
    });
  }

  try {
    const categoryResult = await pool.query(`
      SELECT
        c.id,
        c.name,
        c.sort_order,
        c.is_active,
        l.name AS location_name
      FROM inventory_categories c
      JOIN inventory_locations l
        ON l.id = c.location_id
      WHERE c.id = $1
        AND c.location_id = $2
        AND l.is_template = FALSE
      LIMIT 1
    `, [categoryId, locationId]);

    if (categoryResult.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'Category not found'
      });
    }

    const category = categoryResult.rows[0];

    const reportResult = await pool.query(`
      SELECT id
      FROM inventory_reports
      WHERE location_id = $1
        AND inventory_date = $2
      LIMIT 1
    `, [locationId, inventoryDate]);

    const reportId = reportResult.rows[0]?.id || null;

    let reportCategory = null;

    if (reportId) {
      const reportCategoryResult = await pool.query(`
        SELECT
          id,
          category_name_snapshot,
          category_sort_order_snapshot,
          expected_value_count,
          last_saved_by,
          last_saved_at
        FROM inventory_report_categories
        WHERE report_id = $1
          AND source_category_id = $2
        LIMIT 1
      `, [reportId, categoryId]);

      reportCategory = reportCategoryResult.rows[0] || null;
    }

    let valuesResult;

    if (reportCategory) {
      valuesResult = await pool.query(`
        SELECT
          rv.id AS report_value_id,

          rv.source_item_id,
          rv.source_count_type_id,

          rv.item_name_snapshot AS item_name,
          rv.item_sort_order_snapshot AS item_sort_order,

          rv.count_type_name_snapshot AS count_type_name,
          rv.count_type_sort_order_snapshot AS count_type_sort_order,

          rv.field_type_snapshot AS field_type,

          rv.has_value AS current_has_value,
          rv.numeric_value::TEXT AS current_numeric_value,
          rv.boolean_value AS current_boolean_value,
          rv.text_value AS current_text_value,

          rv.selected_option_id AS current_selected_option_id,
          rv.selected_option_label_snapshot AS current_selected_option_label,
          rv.selected_option_rank_snapshot AS current_selected_option_rank,

          TO_CHAR(previous.inventory_date, 'YYYY-MM-DD') AS previous_inventory_date,
          (previous.id IS NOT NULL) AS previous_has_value,
          previous.numeric_value::TEXT AS previous_numeric_value,
          previous.boolean_value AS previous_boolean_value,
          previous.text_value AS previous_text_value,
          previous.selected_option_id AS previous_selected_option_id,
          previous.selected_option_label_snapshot AS previous_selected_option_label,
          previous.selected_option_rank_snapshot AS previous_selected_option_rank

        FROM inventory_report_values rv

        LEFT JOIN LATERAL (
          SELECT
            pv.id,
            pr.inventory_date,
            pv.numeric_value,
            pv.boolean_value,
            pv.text_value,
            pv.selected_option_id,
            pv.selected_option_label_snapshot,
            pv.selected_option_rank_snapshot

          FROM inventory_report_values pv

          JOIN inventory_report_categories pc
            ON pc.id = pv.report_category_id

          JOIN inventory_reports pr
            ON pr.id = pc.report_id

          WHERE pr.location_id = $1
            AND pr.inventory_date < $2
            AND pv.source_item_id = rv.source_item_id
            AND pv.source_count_type_id = rv.source_count_type_id
            AND pv.has_value = TRUE

          ORDER BY
            pr.inventory_date DESC,
            pv.updated_at DESC

          LIMIT 1
        ) previous ON TRUE

        WHERE rv.report_category_id = $3

        ORDER BY
          rv.item_sort_order_snapshot,
          rv.item_name_snapshot,
          rv.count_type_sort_order_snapshot,
          rv.count_type_name_snapshot
      `, [
        locationId,
        inventoryDate,
        reportCategory.id
      ]);
    } else {
      valuesResult = await pool.query(`
        SELECT
          NULL::UUID AS report_value_id,

          i.id AS source_item_id,
          ct.id AS source_count_type_id,

          i.name AS item_name,
          i.sort_order AS item_sort_order,

          ct.name AS count_type_name,
          ct.sort_order AS count_type_sort_order,

          ct.field_type,

          FALSE AS current_has_value,
          NULL::TEXT AS current_numeric_value,
          NULL::BOOLEAN AS current_boolean_value,
          NULL::TEXT AS current_text_value,

          NULL::UUID AS current_selected_option_id,
          NULL::TEXT AS current_selected_option_label,
          NULL::INTEGER AS current_selected_option_rank,

          TO_CHAR(previous.inventory_date, 'YYYY-MM-DD') AS previous_inventory_date,
          (previous.id IS NOT NULL) AS previous_has_value,
          previous.numeric_value::TEXT AS previous_numeric_value,
          previous.boolean_value AS previous_boolean_value,
          previous.text_value AS previous_text_value,
          previous.selected_option_id AS previous_selected_option_id,
          previous.selected_option_label_snapshot AS previous_selected_option_label,
          previous.selected_option_rank_snapshot AS previous_selected_option_rank

        FROM inventory_items i

        CROSS JOIN inventory_count_types ct

        LEFT JOIN LATERAL (
          SELECT
            pv.id,
            pr.inventory_date,
            pv.numeric_value,
            pv.boolean_value,
            pv.text_value,
            pv.selected_option_id,
            pv.selected_option_label_snapshot,
            pv.selected_option_rank_snapshot

          FROM inventory_report_values pv

          JOIN inventory_report_categories pc
            ON pc.id = pv.report_category_id

          JOIN inventory_reports pr
            ON pr.id = pc.report_id

          WHERE pr.location_id = $1
            AND pr.inventory_date < $2
            AND pv.source_item_id = i.id
            AND pv.source_count_type_id = ct.id
            AND pv.has_value = TRUE

          ORDER BY
            pr.inventory_date DESC,
            pv.updated_at DESC

          LIMIT 1
        ) previous ON TRUE

        WHERE i.category_id = $3
          AND i.is_active = TRUE
          AND ct.category_id = $3
          AND ct.is_active = TRUE

        ORDER BY
          i.sort_order,
          i.name,
          ct.sort_order,
          ct.name
      `, [
        locationId,
        inventoryDate,
        categoryId
      ]);
    }

    const rows = valuesResult.rows;

    const countTypeIds = [
      ...new Set(
        rows
          .map(row => row.source_count_type_id)
          .filter(Boolean)
      )
    ];

    let options = [];

    if (countTypeIds.length > 0) {
      const optionsResult = await pool.query(`
        SELECT
          id,
          count_type_id,
          label,
          option_rank,
          sort_order,
          is_active
        FROM inventory_count_options
        WHERE count_type_id = ANY($1::UUID[])
        ORDER BY
          count_type_id,
          sort_order,
          label
      `, [countTypeIds]);

      options = optionsResult.rows;
    }

    const optionsByCountType = new Map();

    for (const option of options) {
      if (!optionsByCountType.has(option.count_type_id)) {
        optionsByCountType.set(option.count_type_id, []);
      }

      optionsByCountType
        .get(option.count_type_id)
        .push(option);
    }

    const itemsById = new Map();

    const itemCompletion = new Map();

    for (const row of rows) {
      if (!itemCompletion.has(row.source_item_id)) {
        itemCompletion.set(
          row.source_item_id,
          true
        );
      }

      if (!row.current_has_value) {
        itemCompletion.set(
          row.source_item_id,
          false
        );
      }

      if (!itemsById.has(row.source_item_id)) {
        itemsById.set(row.source_item_id, {
          id: row.source_item_id,
          name: row.item_name,
          sort_order: row.item_sort_order,
          count_types: []
        });
      }

      const allOptions =
        optionsByCountType.get(row.source_count_type_id) || [];

      const visibleOptions = allOptions.filter(option =>
        option.is_active === true ||
        option.id === row.current_selected_option_id
      );

      itemsById.get(row.source_item_id).count_types.push({
        id: row.source_count_type_id,
        name: row.count_type_name,
        field_type: row.field_type,
        sort_order: row.count_type_sort_order,

        options: visibleOptions.map(option => ({
          id: option.id,
          label: option.label,
          rank: option.option_rank,
          sort_order: option.sort_order
        })),

        current_value: makeValue(
          row,
          'current',
          row.field_type
        ),

        previous_value: makeValue(
          row,
          'previous',
          row.field_type,
          true
        )
      });
    }

    const items = Array.from(itemsById.values());

    const expectedCount = itemCompletion.size;

    const enteredCount = Array
      .from(itemCompletion.values())
      .filter(isComplete => isComplete)
      .length;

    res.json({
      ok: true,

      location: {
        id: locationId,
        name: category.location_name
      },

      inventory_date: inventoryDate,

      report_id: reportId,

      category: {
        id: categoryId,
        name: reportCategory
          ? reportCategory.category_name_snapshot
          : category.name,

        sort_order: reportCategory
          ? reportCategory.category_sort_order_snapshot
          : category.sort_order,

        report_category_id: reportCategory?.id || null,

        last_saved_by:
          reportCategory?.last_saved_by || null,

        last_saved_at:
          reportCategory?.last_saved_at || null
      },

      progress: {
        entered: enteredCount,
        expected: expectedCount
      },

      items
    });

  } catch (error) {
    console.error('Error loading inventory category:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load inventory category'
    });
  }
});

module.exports = router;