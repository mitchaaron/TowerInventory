const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        name,
        sort_order
      FROM inventory_locations
      WHERE is_active = TRUE
        AND is_template = FALSE
      ORDER BY sort_order, name
    `);

    res.json({
      ok: true,
      locations: result.rows
    });
  } catch (error) {
    console.error('Error loading inventory locations:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load inventory locations'
    });
  }
});

router.post('/', async (req, res) => {
  const name = String(req.body?.name || '').trim();

  if (!name) {
    return res.status(400).json({
      ok: false,
      error: 'Location name is required'
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const templateResult = await client.query(`
      SELECT id
      FROM inventory_locations
      WHERE is_template = TRUE
        AND is_active = TRUE
      ORDER BY created_at
      LIMIT 1
    `);

    if (templateResult.rows.length === 0) {
      throw new Error('Default inventory template was not found');
    }

    const templateId = templateResult.rows[0].id;

    const locationResult = await client.query(`
      INSERT INTO inventory_locations (
        name,
        is_template,
        is_active,
        sort_order
      )
      VALUES (
        $1,
        FALSE,
        TRUE,
        (
          SELECT COALESCE(MAX(sort_order), 0) + 1
          FROM inventory_locations
          WHERE is_template = FALSE
        )
      )
      RETURNING
        id,
        name,
        sort_order
    `, [name]);

    const newLocation = locationResult.rows[0];

    const categoriesResult = await client.query(`
      SELECT
        id,
        name,
        sort_order,
        is_active
      FROM inventory_categories
      WHERE location_id = $1
      ORDER BY sort_order, name
    `, [templateId]);

    for (const oldCategory of categoriesResult.rows) {
      const newCategoryResult = await client.query(`
        INSERT INTO inventory_categories (
          location_id,
          name,
          sort_order,
          is_active
        )
        VALUES ($1, $2, $3, $4)
        RETURNING id
      `, [
        newLocation.id,
        oldCategory.name,
        oldCategory.sort_order,
        oldCategory.is_active
      ]);

      const newCategoryId = newCategoryResult.rows[0].id;

      const countTypesResult = await client.query(`
        SELECT
          id,
          name,
          field_type,
          sort_order,
          is_active
        FROM inventory_count_types
        WHERE category_id = $1
        ORDER BY sort_order, name
      `, [oldCategory.id]);

      for (const oldCountType of countTypesResult.rows) {
        const newCountTypeResult = await client.query(`
          INSERT INTO inventory_count_types (
            category_id,
            name,
            field_type,
            sort_order,
            is_active
          )
          VALUES ($1, $2, $3, $4, $5)
          RETURNING id
        `, [
          newCategoryId,
          oldCountType.name,
          oldCountType.field_type,
          oldCountType.sort_order,
          oldCountType.is_active
        ]);

        const newCountTypeId = newCountTypeResult.rows[0].id;

        const optionsResult = await client.query(`
          SELECT
            label,
            option_rank,
            sort_order,
            is_active
          FROM inventory_count_options
          WHERE count_type_id = $1
          ORDER BY sort_order, label
        `, [oldCountType.id]);

        for (const option of optionsResult.rows) {
          await client.query(`
            INSERT INTO inventory_count_options (
              count_type_id,
              label,
              option_rank,
              sort_order,
              is_active
            )
            VALUES ($1, $2, $3, $4, $5)
          `, [
            newCountTypeId,
            option.label,
            option.option_rank,
            option.sort_order,
            option.is_active
          ]);
        }
      }

      const itemsResult = await client.query(`
        SELECT
          id,
          name,
          ordering_notes,
          sort_order,
          is_active
        FROM inventory_items
        WHERE category_id = $1
        ORDER BY sort_order, name
      `, [oldCategory.id]);

      for (const oldItem of itemsResult.rows) {
        const newItemResult = await client.query(`
          INSERT INTO inventory_items (
            category_id,
            name,
            ordering_notes,
            sort_order,
            is_active
          )
          VALUES ($1, $2, $3, $4, $5)
          RETURNING id
        `, [
          newCategoryId,
          oldItem.name,
          oldItem.ordering_notes,
          oldItem.sort_order,
          oldItem.is_active
        ]);

        const newItemId = newItemResult.rows[0].id;

        const vendorsResult = await client.query(`
          SELECT
            vendor_id,
            is_preferred
          FROM inventory_item_vendors
          WHERE item_id = $1
        `, [oldItem.id]);

        for (const vendor of vendorsResult.rows) {
          await client.query(`
            INSERT INTO inventory_item_vendors (
              item_id,
              vendor_id,
              is_preferred
            )
            VALUES ($1, $2, $3)
          `, [
            newItemId,
            vendor.vendor_id,
            vendor.is_preferred
          ]);
        }
      }
    }

    await client.query('COMMIT');

    res.status(201).json({
      ok: true,
      location: newLocation
    });
  } catch (error) {
    await client.query('ROLLBACK');

    console.error('Error creating inventory location:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'A location with that name already exists'
      });
    }

    res.status(500).json({
      ok: false,
      error: 'Unable to create inventory location'
    });
  } finally {
    client.release();
  }
});

module.exports = router;