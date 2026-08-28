INSERT INTO inventory_count_options (
    count_type_id,
    label,
    option_rank,
    sort_order,
    is_active
)
SELECT
    ct.id,
    v.label,
    v.option_rank,
    v.sort_order,
    TRUE
FROM inventory_count_types ct
JOIN inventory_categories c
    ON c.id = ct.category_id
JOIN inventory_locations l
    ON l.id = c.location_id
CROSS JOIN (
    VALUES
        ('High', 3, 1),
        ('Medium', 2, 2),
        ('Low', 1, 3)
) AS v(label, option_rank, sort_order)
WHERE l.is_template = TRUE
  AND LOWER(l.name) = LOWER('Default Inventory')
  AND ct.field_type = 'dropdown'
ON CONFLICT (count_type_id, (LOWER(label)))
DO UPDATE SET
    option_rank = EXCLUDED.option_rank,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;