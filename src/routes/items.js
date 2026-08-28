const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/category/:categoryId', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        category_id,
        name,
        ordering_notes,
        sort_order,
        is_active,
        created_at,
        updated_at
      FROM inventory_items
      WHERE category_id = $1
      ORDER BY sort_order, name
    `, [req.params.categoryId]);

    res.json({
      ok: true,
      items: result.rows
    });

  } catch (error) {
    console.error('Error loading inventory items:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load inventory items'
    });
  }
});

router.post('/', async (req, res) => {
  const categoryId = req.body?.category_id;
  const name = String(req.body?.name || '').trim();
  const orderingNotes =
    String(req.body?.ordering_notes || '').trim() || null;

  if (!categoryId || !name) {
    return res.status(400).json({
      ok: false,
      error: 'category_id and name are required'
    });
  }

  try {
    const result = await pool.query(`
      INSERT INTO inventory_items (
        category_id,
        name,
        ordering_notes,
        sort_order,
        is_active
      )
      VALUES (
        $1,
        $2,
        $3,
        (
          SELECT COALESCE(MAX(sort_order), 0) + 1
          FROM inventory_items
          WHERE category_id = $1
        ),
        TRUE
      )
      RETURNING
        id,
        category_id,
        name,
        ordering_notes,
        sort_order,
        is_active,
        created_at,
        updated_at
    `, [
      categoryId,
      name,
      orderingNotes
    ]);

    res.status(201).json({
      ok: true,
      item: result.rows[0]
    });

  } catch (error) {
    console.error('Error creating inventory item:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'That item already exists in this category'
      });
    }

    res.status(500).json({
      ok: false,
      error: 'Unable to create inventory item'
    });
  }
});

router.patch('/:itemId', async (req, res) => {
  try {
    const existingResult = await pool.query(`
      SELECT *
      FROM inventory_items
      WHERE id = $1
      LIMIT 1
    `, [req.params.itemId]);

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'Item not found'
      });
    }

    const existing = existingResult.rows[0];

    const name =
      req.body?.name === undefined
        ? existing.name
        : String(req.body.name).trim();

    if (!name) {
      return res.status(400).json({
        ok: false,
        error: 'Item name cannot be blank'
      });
    }

    const orderingNotes =
      req.body?.ordering_notes === undefined
        ? existing.ordering_notes
        : (String(req.body.ordering_notes || '').trim() || null);

    const sortOrder =
      req.body?.sort_order === undefined
        ? existing.sort_order
        : Number(req.body.sort_order);

    if (!Number.isInteger(sortOrder)) {
      return res.status(400).json({
        ok: false,
        error: 'sort_order must be an integer'
      });
    }

    const isActive =
      req.body?.is_active === undefined
        ? existing.is_active
        : req.body.is_active;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({
        ok: false,
        error: 'is_active must be true or false'
      });
    }

    const result = await pool.query(`
      UPDATE inventory_items
      SET
        name = $2,
        ordering_notes = $3,
        sort_order = $4,
        is_active = $5
      WHERE id = $1
      RETURNING
        id,
        category_id,
        name,
        ordering_notes,
        sort_order,
        is_active,
        created_at,
        updated_at
    `, [
      req.params.itemId,
      name,
      orderingNotes,
      sortOrder,
      isActive
    ]);

    res.json({
      ok: true,
      item: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating inventory item:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'That item name already exists in this category'
      });
    }

    res.status(500).json({
      ok: false,
      error: 'Unable to update inventory item'
    });
  }
});

module.exports = router;