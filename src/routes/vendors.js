const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        name,
        is_active,
        created_at,
        updated_at
      FROM inventory_vendors
      ORDER BY is_active DESC, name
    `);

    res.json({
      ok: true,
      vendors: result.rows
    });
  } catch (error) {
    console.error('Error loading vendors:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load vendors'
    });
  }
});

router.post('/', async (req, res) => {
  const name = String(req.body?.name || '').trim();

  if (!name) {
    return res.status(400).json({
      ok: false,
      error: 'Vendor name is required'
    });
  }

  try {
    const result = await pool.query(`
      INSERT INTO inventory_vendors (
        name,
        is_active
      )
      VALUES ($1, TRUE)
      RETURNING *
    `, [name]);

    res.status(201).json({
      ok: true,
      vendor: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating vendor:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'That vendor already exists'
      });
    }

    res.status(500).json({
      ok: false,
      error: 'Unable to create vendor'
    });
  }
});

router.patch('/:vendorId', async (req, res) => {
  try {
    const existingResult = await pool.query(`
      SELECT *
      FROM inventory_vendors
      WHERE id = $1
      LIMIT 1
    `, [req.params.vendorId]);

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'Vendor not found'
      });
    }

    const existing = existingResult.rows[0];

    const name =
      req.body?.name === undefined
        ? existing.name
        : String(req.body.name).trim();

    const isActive =
      req.body?.is_active === undefined
        ? existing.is_active
        : req.body.is_active;

    if (!name || typeof isActive !== 'boolean') {
      return res.status(400).json({
        ok: false,
        error: 'Invalid vendor values'
      });
    }

    const result = await pool.query(`
      UPDATE inventory_vendors
      SET
        name = $2,
        is_active = $3
      WHERE id = $1
      RETURNING *
    `, [
      req.params.vendorId,
      name,
      isActive
    ]);

    res.json({
      ok: true,
      vendor: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating vendor:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to update vendor'
    });
  }
});

router.get('/item/:itemId', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        v.id,
        v.name,
        iv.is_preferred
      FROM inventory_item_vendors iv
      JOIN inventory_vendors v
        ON v.id = iv.vendor_id
      WHERE iv.item_id = $1
      ORDER BY iv.is_preferred DESC, v.name
    `, [req.params.itemId]);

    res.json({
      ok: true,
      vendors: result.rows
    });
  } catch (error) {
    console.error('Error loading item vendors:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load item vendors'
    });
  }
});

router.put('/item/:itemId', async (req, res) => {
  const vendors = Array.isArray(req.body?.vendors)
    ? req.body.vendors
    : [];

  const preferredCount = vendors.filter(
    vendor => vendor?.is_preferred === true
  ).length;

  if (preferredCount > 1) {
    return res.status(400).json({
      ok: false,
      error: 'Only one vendor may be preferred'
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const itemResult = await client.query(`
      SELECT id
      FROM inventory_items
      WHERE id = $1
      LIMIT 1
    `, [req.params.itemId]);

    if (itemResult.rows.length === 0) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        ok: false,
        error: 'Item not found'
      });
    }

    await client.query(`
      DELETE FROM inventory_item_vendors
      WHERE item_id = $1
    `, [req.params.itemId]);

    for (const vendor of vendors) {
      if (!vendor?.vendor_id) {
        continue;
      }

      await client.query(`
        INSERT INTO inventory_item_vendors (
          item_id,
          vendor_id,
          is_preferred
        )
        VALUES ($1, $2, $3)
      `, [
        req.params.itemId,
        vendor.vendor_id,
        vendor.is_preferred === true
      ]);
    }

    await client.query('COMMIT');

    const result = await pool.query(`
      SELECT
        v.id,
        v.name,
        iv.is_preferred
      FROM inventory_item_vendors iv
      JOIN inventory_vendors v
        ON v.id = iv.vendor_id
      WHERE iv.item_id = $1
      ORDER BY iv.is_preferred DESC, v.name
    `, [req.params.itemId]);

    res.json({
      ok: true,
      vendors: result.rows
    });
  } catch (error) {
    await client.query('ROLLBACK');

    console.error('Error saving item vendors:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to save item vendors'
    });
  } finally {
    client.release();
  }
});

module.exports = router;