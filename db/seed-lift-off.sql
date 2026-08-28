INSERT INTO inventory_items (
    category_id,
    name,
    sort_order,
    is_active
)
SELECT
    c.id,
    v.name,
    v.sort_order,
    TRUE
FROM inventory_categories c
JOIN inventory_locations l
    ON l.id = c.location_id
JOIN (
    VALUES
        ('Cola', 1),
        ('Orange', 2),
        ('Pomegranate', 3),
        ('Lemon-Lime', 4),
        ('Tropical', 5),
        ('Blackberry', 6),
        ('Pineapple', 7)
) AS v(name, sort_order)
    ON LOWER(c.name) = LOWER('Lift-Off')
WHERE l.is_template = TRUE
  AND LOWER(l.name) = LOWER('Default Inventory')
ON CONFLICT (category_id, (LOWER(name)))
DO UPDATE SET
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;