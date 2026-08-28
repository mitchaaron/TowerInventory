const express = require('express');
const pool = require('../db');

const router = express.Router();

function isValidDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

router.patch('/', async (req, res) => {
  const locationId = req.body?.location_id;
  const inventoryDate = req.body?.date;
  const updatedBy = String(req.body?.updated_by || '').trim() || null;

  const hasNotes = Object.prototype.hasOwnProperty.call(req.body || {}, 'notes');
  const hasCompleted = Object.prototype.hasOwnProperty.call(req.body || {}, 'completed');

  if (!locationId || !isValidDate(inventoryDate)) {
    return res.status(400).json({
      ok: false,
      error: 'location_id and date (YYYY-MM-DD) are required'
    });
  }

  if (!hasNotes && !hasCompleted) {
    return res.status(400).json({
      ok: false,
      error: 'Provide notes and/or completed'
    });
  }

  if (hasCompleted && typeof req.body.completed !== 'boolean') {
    return res.status(400).json({
      ok: false,
      error: 'completed must be true or false'
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const locationResult = await client.query(`
      SELECT id, name
      FROM inventory_locations
      WHERE id = $1
        AND is_active = TRUE
        AND is_template = FALSE
      LIMIT 1
    `, [locationId]);

    if (locationResult.rows.length === 0) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        ok: false,
        error: 'Location not found'
      });
    }

    const existingReportResult = await client.query(`
      SELECT id
      FROM inventory_reports
      WHERE location_id = $1
        AND inventory_date = $2
      LIMIT 1
    `, [locationId, inventoryDate]);

    let reportId;

    if (existingReportResult.rows.length === 0) {
      const insertResult = await client.query(`
        INSERT INTO inventory_reports (
          location_id,
          inventory_date,
          notes,
          created_by,
          updated_by
        )
        VALUES ($1, $2, $3, $4, $4)
        RETURNING id
      `, [
        locationId,
        inventoryDate,
        hasNotes
          ? (String(req.body.notes || '').trim() || null)
          : null,
        updatedBy
      ]);

      reportId = insertResult.rows[0].id;
    } else {
      reportId = existingReportResult.rows[0].id;

      if (hasNotes) {
        await client.query(`
          UPDATE inventory_reports
          SET
            notes = $2,
            updated_by = $3
          WHERE id = $1
        `, [
          reportId,
          String(req.body.notes || '').trim() || null,
          updatedBy
        ]);
      }
    }

    const progressResult = await client.query(`
      WITH current_categories AS (
        SELECT
          c.id AS category_id,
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
          rc.source_category_id AS category_id,
          rv.source_item_id,
          BOOL_AND(rv.has_value) AS item_complete
        FROM inventory_report_categories rc
        JOIN inventory_report_values rv
          ON rv.report_category_id = rc.id
        WHERE rc.report_id = $2
        GROUP BY
          rc.source_category_id,
          rv.source_item_id
      ),

      saved_categories AS (
        SELECT
          category_id,
          COUNT(*)::INTEGER AS expected_value_count,
          COUNT(*) FILTER (
            WHERE item_complete = TRUE
          )::INTEGER AS entered_count
        FROM saved_item_status
        GROUP BY category_id
      ),

      combined AS (
        SELECT
          cc.category_id,
          COALESCE(
            sc.expected_value_count,
            cc.current_expected_count
          ) AS expected_count,
          COALESCE(
            sc.entered_count,
            0
          ) AS entered_count
        FROM current_categories cc
        LEFT JOIN saved_categories sc
          ON sc.category_id = cc.category_id

        UNION ALL

        SELECT
          sc.category_id,
          sc.expected_value_count,
          sc.entered_count
        FROM saved_categories sc
        LEFT JOIN current_categories cc
          ON cc.category_id = sc.category_id
        WHERE cc.category_id IS NULL
      )

      SELECT
        COALESCE(SUM(entered_count), 0)::INTEGER AS entered,
        COALESCE(SUM(expected_count), 0)::INTEGER AS expected
      FROM combined
    `, [locationId, reportId]);

    const progress = progressResult.rows[0];

    if (hasCompleted) {
      if (
        req.body.completed === true &&
        progress.entered < progress.expected
      ) {
        await client.query('ROLLBACK');

        return res.status(409).json({
          ok: false,
          error: 'Inventory is incomplete',
          progress
        });
      }

      if (req.body.completed === true) {
        await client.query(`
          UPDATE inventory_reports
          SET
            completed_at = NOW(),
            completed_by = $2,
            updated_by = $2
          WHERE id = $1
        `, [reportId, updatedBy]);
      } else {
        await client.query(`
          UPDATE inventory_reports
          SET
            completed_at = NULL,
            completed_by = NULL,
            updated_by = $2
          WHERE id = $1
        `, [reportId, updatedBy]);
      }
    }

    const finalResult = await client.query(`
      SELECT
        id,
        TO_CHAR(inventory_date, 'YYYY-MM-DD') AS inventory_date,
        notes,
        completed_at,
        completed_by,
        created_by,
        updated_by,
        created_at,
        updated_at
      FROM inventory_reports
      WHERE id = $1
    `, [reportId]);

    await client.query('COMMIT');

    res.json({
      ok: true,
      report: finalResult.rows[0],
      progress
    });

  } catch (error) {
    await client.query('ROLLBACK');

    console.error('Error updating inventory report:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to update inventory report'
    });
  } finally {
    client.release();
  }
});

module.exports = router;