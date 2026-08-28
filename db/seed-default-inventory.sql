INSERT INTO inventory_locations (
    name,
    is_template,
    is_active,
    sort_order
)
VALUES (
    'Default Inventory',
    TRUE,
    TRUE,
    0
)
ON CONFLICT ((LOWER(name)))
DO UPDATE SET
    is_template = TRUE,
    is_active = TRUE;