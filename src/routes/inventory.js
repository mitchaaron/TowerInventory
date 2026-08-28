const express = require('express');
const pool = require('../db');

const router = express.Router();

function isValidDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

router.get('/day', async (req, res) => {
  const locationId = req.query.location_id;
  const inventoryDate = req.query.date;

  if (!locationId || !isValidDate(inventoryDate)) {
    return res.status(400).json({
      ok: false,
      error: 'location_id and date (YYYY-MM-DD) are required'
    });
  }

  try {
    const locationResult = await pool.query(`
      SELECT
        id,
        name
      FROM inventory_locations
      WHERE id = $1
        AND is_active = TRUE
        AND is_template = FALSE
      LIMIT 1
    `, [locationId]);

    if (locationResult.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'Location not found'
      });
    }

    const reportResult = await pool.query(`
      SELECT
        id,
        notes,
        completed_at,
        completed_by,
        created_at,
        updated_at
      FROM inventory_reports
      WHERE location_id = $1
        AND inventory_date = $2
      LIMIT 1
    `, [locationId, inventoryDate]);

    const report = reportResult.rows[0] || null;
    const reportId = report?.id || null;

    const categoriesResult = await pool.query(`
      WITH current_categories AS (
        SELECT
          c.id AS category_id,
          c.name,
          c.sort_order,
          (
            SELECT COUNT(*)
            FROM inventory_items i
            WHERE i.category_id = c.id
              AND i.is_active = TRUE
          )::INTEGER AS current_expected_count
        FROM inventory_categories c
        WHERE c.location_id = $1
          AND c.is_active = TRUE
      ),

      saved_item_status AS (
        SELECT
          rc.id AS report_category_id,
          rc.source_category_id AS category_id,
          rc.category_name_snapshot,
          rc.category_sort_order_snapshot,
          rc.last_saved_by,
          rc.last_saved_at,
          rv.source_item_id,
          BOOL_AND(rv.has_value) AS item_complete,
          BOOL_OR(rv.has_value) AS item_started
        FROM inventory_report_categories rc
        JOIN inventory_report_values rv
          ON rv.report_category_id = rc.id
        WHERE rc.report_id = $2
        GROUP BY
          rc.id,
          rc.source_category_id,
          rc.category_name_snapshot,
          rc.category_sort_order_snapshot,
          rc.last_saved_by,
          rc.last_saved_at,
          rv.source_item_id
      ),

      saved_categories AS (
        SELECT
          report_category_id,
          category_id,
          category_name_snapshot,
          category_sort_order_snapshot,
          COUNT(*)::INTEGER AS expected_value_count,
          COUNT(*) FILTER (
            WHERE item_complete = TRUE
          )::INTEGER AS entered_count,
          COUNT(*) FILTER (
            WHERE item_started = TRUE
          )::INTEGER AS started_count,
          last_saved_by,
          last_saved_at
        FROM saved_item_status
        GROUP BY
          report_category_id,
          category_id,
          category_name_snapshot,
          category_sort_order_snapshot,
          last_saved_by,
          last_saved_at
      ),

      combined AS (
        SELECT
          cc.category_id,
          sc.report_category_id,
          COALESCE(sc.category_name_snapshot, cc.name) AS name,
          COALESCE(
            sc.category_sort_order_snapshot,
            cc.sort_order
          ) AS sort_order,
          COALESCE(
            sc.expected_value_count,
            cc.current_expected_count
          ) AS expected_count,
          COALESCE(sc.entered_count, 0) AS entered_count,
          COALESCE(sc.started_count, 0) AS started_count,
          sc.last_saved_by,
          sc.last_saved_at
        FROM current_categories cc
        LEFT JOIN saved_categories sc
          ON sc.category_id = cc.category_id

        UNION ALL

        SELECT
          sc.category_id,
          sc.report_category_id,
          sc.category_name_snapshot AS name,
          sc.category_sort_order_snapshot AS sort_order,
          sc.expected_value_count AS expected_count,
          sc.entered_count,
          sc.started_count,
          sc.last_saved_by,
          sc.last_saved_at
        FROM saved_categories sc
        LEFT JOIN current_categories cc
          ON cc.category_id = sc.category_id
        WHERE cc.category_id IS NULL
      )

      SELECT
        category_id,
        report_category_id,
        name,
        sort_order,
        expected_count,
        entered_count,
        CASE
          WHEN started_count = 0 THEN 'not_started'
          WHEN entered_count < expected_count THEN 'incomplete'
          ELSE 'complete'
        END AS status,
        last_saved_by,
        last_saved_at
      FROM combined
      ORDER BY sort_order, name
    `, [locationId, reportId]);

    const totalExpected = categoriesResult.rows.reduce(
      (sum, row) => sum + Number(row.expected_count || 0),
      0
    );

    const totalEntered = categoriesResult.rows.reduce(
      (sum, row) => sum + Number(row.entered_count || 0),
      0
    );

    res.json({
      ok: true,
      location: locationResult.rows[0],
      inventory_date: inventoryDate,
      report,
      progress: {
        entered: totalEntered,
        expected: totalExpected
      },
      categories: categoriesResult.rows
    });
  } catch (error) {
    console.error('Error loading daily inventory:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load daily inventory'
    });
  }
});

module.exports = router;