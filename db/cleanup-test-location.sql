BEGIN;

DELETE FROM inventory_locations
WHERE LOWER(name) = LOWER('Test Location')
  AND is_template = FALSE;

UPDATE inventory_locations
SET sort_order = 1
WHERE LOWER(name) = LOWER('Stillwater')
  AND is_template = FALSE;

COMMIT;