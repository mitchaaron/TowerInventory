INSERT INTO inventory_categories (
    location_id,
    name,
    sort_order,
    is_active
)
SELECT
    l.id,
    v.name,
    v.sort_order,
    TRUE
FROM inventory_locations l
CROSS JOIN (
    VALUES
        ('Flavors', 1),
        ('Lift-Off', 2),
        ('PDM', 3),
        ('HM', 4),
        ('Rebuild', 5),
        ('Coffee', 6),
        ('Aloe', 7),
        ('La Croix', 8),
        ('Creamy Mix', 9),
        ('Cheesecake', 10),
        ('Torani', 11),
        ('Toppings & Extras', 12),
        ('Change', 13),
        ('Product', 14),
        ('Creamers', 15),
        ('Sauce', 16),
        ('Cleaning', 17),
        ('Supplies', 18),
        ('Cups & Lids', 19)
) AS v(name, sort_order)
WHERE l.is_template = TRUE
  AND LOWER(l.name) = LOWER('Default Inventory')
ON CONFLICT (location_id, (LOWER(name)))
DO UPDATE SET
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;