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
        ('Berry Pom', 1),
        ('Blackberry', 2),
        ('Blue Blast', 3),
        ('Blue Raspberry', 4),
        ('Cherry', 5),
        ('Coconut', 6),
        ('Cranberry', 7),
        ('Cucumber Lime', 8),
        ('Fruit Punch', 9),
        ('Grape', 10),
        ('Green Apple', 11),
        ('Jungle Juice', 12),
        ('Lemonade', 13),
        ('Limeade', 14),
        ('Margarita', 15),
        ('Mango', 16),
        ('Orange', 17),
        ('Passionfruit', 18),
        ('Peach', 19),
        ('Pineapple', 20),
        ('Pina Colada', 21),
        ('Pink Starburst', 22),
        ('Prickly Pear', 23),
        ('Rainbow Candy', 24),
        ('Raspberry', 25),
        ('Sour Cherry', 26),
        ('Strawberry', 27),
        ('Straw Kiwi', 28),
        ('Straw Watermelon', 29),
        ('Sweet Tea Mio', 30),
        ('Watermelon', 31),
        ('White Grape', 32),
        ('Vanilla', 33)
) AS v(name, sort_order)
    ON LOWER(c.name) = LOWER('Flavors')
WHERE l.is_template = TRUE
  AND LOWER(l.name) = LOWER('Default Inventory')
ON CONFLICT (category_id, (LOWER(name)))
DO UPDATE SET
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;