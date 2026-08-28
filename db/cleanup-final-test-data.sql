BEGIN;

DELETE FROM inventory_report_values
WHERE report_category_id IN (
    SELECT rc.id
    FROM inventory_report_categories rc
    JOIN inventory_reports r
      ON r.id = rc.report_id
    JOIN inventory_locations l
      ON l.id = r.location_id
    WHERE LOWER(l.name) = LOWER('Stillwater')
      AND r.inventory_date = '2026-08-27'
      AND r.created_by = 'Test User'
);

DELETE FROM inventory_report_categories
WHERE report_id IN (
    SELECT r.id
    FROM inventory_reports r
    JOIN inventory_locations l
      ON l.id = r.location_id
    WHERE LOWER(l.name) = LOWER('Stillwater')
      AND r.inventory_date = '2026-08-27'
      AND r.created_by = 'Test User'
);

DELETE FROM inventory_reports
WHERE location_id = (
    SELECT id
    FROM inventory_locations
    WHERE LOWER(name) = LOWER('Stillwater')
      AND is_template = FALSE
    LIMIT 1
)
AND inventory_date = '2026-08-27'
AND created_by = 'Test User';

COMMIT;