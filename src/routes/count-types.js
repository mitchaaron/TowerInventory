const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/category/:categoryId', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        ct.id,
        ct.category_id,
        ct.name,
        ct.field_type,
        ct.sort_order,
        ct.is_active,
        COALESCE(
          json_agg(
            json_build_object(
              'id', o.id,
              'label', o.label,
              'option_rank', o.option_rank,
              'sort_order', o.sort_order,
              'is_active', o.is_active
            )
            ORDER BY o.sort_order, o.label
          ) FILTER (WHERE o.id IS NOT NULL),
          '[]'::json
        ) AS options
      FROM inventory_count_types ct
      LEFT JOIN inventory_count_options o
        ON o.count_type_id = ct.id
      WHERE ct.category_id = $1
      GROUP BY ct.id
      ORDER BY ct.sort_order, ct.name
    `, [req.params.categoryId]);

    res.json({
      ok: true,
      count_types: result.rows
    });
  } catch (error) {
    console.error('Error loading count types:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load count types'
    });
  }
});

router.post('/', async (req, res) => {
  const categoryId = req.body?.category_id;
  const name = String(req.body?.name || '').trim();
  const fieldType = String(req.body?.field_type || '').trim();

  const allowedTypes = [
    'dropdown',
    'integer',
    'decimal',
    'yes_no',
    'checkbox',
    'text'
  ];

  if (!categoryId || !name || !allowedTypes.includes(fieldType)) {
    return res.status(400).json({
      ok: false,
      error: 'category_id, name and valid field_type are required'
    });
  }

  try {
    const result = await pool.query(`
      INSERT INTO inventory_count_types (
        category_id,
        name,
        field_type,
        sort_order,
        is_active
      )
      VALUES (
        $1,
        $2,
        $3,
        (
          SELECT COALESCE(MAX(sort_order), 0) + 1
          FROM inventory_count_types
          WHERE category_id = $1
        ),
        TRUE
      )
      RETURNING *
    `, [categoryId, name, fieldType]);

    res.status(201).json({
      ok: true,
      count_type: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating count type:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'That count type already exists in this category'
      });
    }

    res.status(500).json({
      ok: false,
      error: 'Unable to create count type'
    });
  }
});

router.patch('/:countTypeId', async (req, res) => {
  try {
    const existingResult = await pool.query(`
      SELECT *
      FROM inventory_count_types
      WHERE id = $1
      LIMIT 1
    `, [req.params.countTypeId]);

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'Count type not found'
      });
    }

    const existing = existingResult.rows[0];

    const name =
      req.body?.name === undefined
        ? existing.name
        : String(req.body.name).trim();

    const fieldType =
      req.body?.field_type === undefined
        ? existing.field_type
        : String(req.body.field_type).trim();

    const allowedTypes = [
      'dropdown',
      'integer',
      'decimal',
      'yes_no',
      'checkbox',
      'text'
    ];

    const sortOrder =
      req.body?.sort_order === undefined
        ? existing.sort_order
        : Number(req.body.sort_order);

    const isActive =
      req.body?.is_active === undefined
        ? existing.is_active
        : req.body.is_active;

    if (
      !name ||
      !allowedTypes.includes(fieldType) ||
      !Number.isInteger(sortOrder) ||
      typeof isActive !== 'boolean'
    ) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid count type values'
      });
    }

    const result = await pool.query(`
      UPDATE inventory_count_types
      SET
        name = $2,
        field_type = $3,
        sort_order = $4,
        is_active = $5
      WHERE id = $1
      RETURNING *
    `, [
      req.params.countTypeId,
      name,
      fieldType,
      sortOrder,
      isActive
    ]);

    res.json({
      ok: true,
      count_type: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating count type:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to update count type'
    });
  }
});

router.post('/:countTypeId/options', async (req, res) => {
  const label = String(req.body?.label || '').trim();
  const optionRank = Number(req.body?.option_rank);

  if (!label || !Number.isInteger(optionRank)) {
    return res.status(400).json({
      ok: false,
      error: 'label and integer option_rank are required'
    });
  }

  try {
    const result = await pool.query(`
      INSERT INTO inventory_count_options (
        count_type_id,
        label,
        option_rank,
        sort_order,
        is_active
      )
      VALUES (
        $1,
        $2,
        $3,
        (
          SELECT COALESCE(MAX(sort_order), 0) + 1
          FROM inventory_count_options
          WHERE count_type_id = $1
        ),
        TRUE
      )
      RETURNING *
    `, [
      req.params.countTypeId,
      label,
      optionRank
    ]);

    res.status(201).json({
      ok: true,
      option: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating dropdown option:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'That dropdown option already exists'
      });
    }

    res.status(500).json({
      ok: false,
      error: 'Unable to create dropdown option'
    });
  }
});

router.patch('/options/:optionId', async (req, res) => {
  try {
    const existingResult = await pool.query(`
      SELECT *
      FROM inventory_count_options
      WHERE id = $1
      LIMIT 1
    `, [req.params.optionId]);

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'Dropdown option not found'
      });
    }

    const existing = existingResult.rows[0];

    const label =
      req.body?.label === undefined
        ? existing.label
        : String(req.body.label).trim();

    const optionRank =
      req.body?.option_rank === undefined
        ? existing.option_rank
        : Number(req.body.option_rank);

    const sortOrder =
      req.body?.sort_order === undefined
        ? existing.sort_order
        : Number(req.body.sort_order);

    const isActive =
      req.body?.is_active === undefined
        ? existing.is_active
        : req.body.is_active;

    if (
      !label ||
      !Number.isInteger(optionRank) ||
      !Number.isInteger(sortOrder) ||
      typeof isActive !== 'boolean'
    ) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid dropdown option values'
      });
    }

    const result = await pool.query(`
      UPDATE inventory_count_options
      SET
        label = $2,
        option_rank = $3,
        sort_order = $4,
        is_active = $5
      WHERE id = $1
      RETURNING *
    `, [
      req.params.optionId,
      label,
      optionRank,
      sortOrder,
      isActive
    ]);

    res.json({
      ok: true,
      option: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating dropdown option:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to update dropdown option'
    });
  }
});

module.exports = router;