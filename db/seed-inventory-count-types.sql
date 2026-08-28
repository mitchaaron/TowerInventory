INSERT INTO inventory_count_types (
    category_id,
    name,
    field_type,
    sort_order,
    is_active
)
SELECT
    c.id,
    v.count_type_name,
    v.field_type,
    v.sort_order,
    TRUE
FROM inventory_categories c
JOIN inventory_locations l
    ON l.id = c.location_id
JOIN (
    VALUES
        ('Flavors', 'Containers', 'dropdown', 1),
        ('Flavors', 'Storage', 'dropdown', 2),

        ('Lift-Off', 'Containers', 'dropdown', 1),
        ('Lift-Off', 'Storage', 'integer', 2),

        ('PDM', 'Containers', 'dropdown', 1),
        ('PDM', 'Storage', 'integer', 2),

        ('HM', 'Containers', 'dropdown', 1),
        ('HM', 'Storage', 'integer', 2),

        ('Rebuild', 'Total', 'integer', 1),

        ('Coffee', 'Containers', 'dropdown', 1),
        ('Coffee', 'Storage', 'dropdown', 2),

        ('Aloe', 'Total', 'integer', 1),

        ('La Croix', 'Total', 'integer', 1),

        ('Creamy Mix', 'Containers', 'dropdown', 1),
        ('Creamy Mix', 'Storage', 'dropdown', 2),

        ('Cheesecake', 'Containers', 'dropdown', 1),
        ('Cheesecake', 'Storage', 'dropdown', 2),

        ('Torani', 'Total', 'integer', 1),

        ('Toppings & Extras', 'Total', 'dropdown', 1),

        ('Change', 'Level', 'dropdown', 1),

        ('Product', 'Total', 'integer', 1),

        ('Creamers', 'Total', 'integer', 1),

        ('Sauce', 'Containers', 'dropdown', 1),

        ('Cleaning', 'Level', 'dropdown', 1),

        ('Supplies', 'Level', 'dropdown', 1),

        ('Cups & Lids', 'Level', 'dropdown', 1)
) AS v(category_name, count_type_name, field_type, sort_order)
    ON LOWER(c.name) = LOWER(v.category_name)
WHERE l.is_template = TRUE
  AND LOWER(l.name) = LOWER('Default Inventory')
ON CONFLICT (category_id, (LOWER(name)))
DO UPDATE SET
    field_type = EXCLUDED.field_type,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;