const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/location/:locationId', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        location_id,
        name,
        sort_order,
        is_active,
        created_at,
        updated_at
      FROM inventory_categories
      WHERE location_id = $1
      ORDER BY sort_order, name
    `, [req.params.locationId]);

    res.json({
      ok: true,
      categories: result.rows
    });
  } catch (error) {
    console.error('Error loading categories:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load categories'
    });
  }
});

router.post('/', async (req, res) => {
  const locationId = req.body?.location_id;
  const name = String(req.body?.name || '').trim();

  if (!locationId || !name) {
    return res.status(400).json({
      ok: false,
      error: 'location_id and name are required'
    });
  }

  try {
    const result = await pool.query(`
      INSERT INTO inventory_categories (
        location_id,
        name,
        sort_order,
        is_active
      )
      VALUES (
        $1,
        $2,
        (
          SELECT COALESCE(MAX(sort_order), 0) + 1
          FROM inventory_categories
          WHERE location_id = $1
        ),
        TRUE
      )
      RETURNING
        id,
        location_id,
        name,
        sort_order,
        is_active
    `, [locationId, name]);

    res.status(201).json({
      ok: true,
      category: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating category:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'That category already exists at this location'
      });
    }

    res.status(500).json({
      ok: false,
      error: 'Unable to create category'
    });
  }
});

router.patch('/:categoryId', async (req, res) => {
  const name =
    req.body?.name === undefined
      ? null
      : String(req.body.name).trim();

  const sortOrder =
    req.body?.sort_order === undefined
      ? null
      : Number(req.body.sort_order);

  const isActive =
    req.body?.is_active === undefined
      ? null
      : Boolean(req.body.is_active);

  try {
    const result = await pool.query(`
      UPDATE inventory_categories
      SET
        name = COALESCE($2, name),
        sort_order = COALESCE($3, sort_order),
        is_active = COALESCE($4, is_active)
      WHERE id = $1
      RETURNING
        id,
        location_id,
        name,
        sort_order,
        is_active,
        updated_at
    `, [
      req.params.categoryId,
      name,
      sortOrder,
      isActive
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'Category not found'
      });
    }

    res.json({
      ok: true,
      category: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating category:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to update category'
    });
  }
});

module.exports = router;