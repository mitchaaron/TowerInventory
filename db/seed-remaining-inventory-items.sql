INSERT INTO inventory_items (
    category_id,
    name,
    sort_order,
    is_active
)
SELECT
    c.id,
    v.item_name,
    v.sort_order,
    TRUE
FROM inventory_categories c
JOIN inventory_locations l
    ON l.id = c.location_id
JOIN (
    VALUES

        -- PDM
        ('PDM', 'Chocolate', 1),
        ('PDM', 'Peanut Cookie', 2),
        ('PDM', 'Vanilla', 3),

        -- HM
        ('HM', 'Banana Caramel', 1),
        ('HM', 'Cafe Latte', 2),
        ('HM', 'Chocolate', 3),
        ('HM', 'Cookies and Cream', 4),
        ('HM', 'Dulce', 5),
        ('HM', 'Mint', 6),
        ('HM', 'Orange Cream', 7),
        ('HM', 'Pina Colada', 8),
        ('HM', 'Pralines', 9),
        ('HM', 'Wild Berry', 10),
        ('HM', 'Vanilla', 11),

        -- Rebuild
        ('Rebuild', 'Chocolate', 1),
        ('Rebuild', 'Vanilla', 2),
        ('Rebuild', 'Strawberry', 3),

        -- Coffee
        ('Coffee', 'House Blend', 1),
        ('Coffee', 'Mocha', 2),
        ('Coffee', 'Caramel Macchiato', 3),

        -- Aloe
        ('Aloe', 'Cranberry', 1),
        ('Aloe', 'Grape', 2),
        ('Aloe', 'Mango', 3),
        ('Aloe', 'Mandarin', 4),

        -- La Croix
        ('La Croix', 'Cherry Lime', 1),
        ('La Croix', 'Coconut', 2),
        ('La Croix', 'Lemon', 3),
        ('La Croix', 'Lime', 4),
        ('La Croix', 'Orange', 5),
        ('La Croix', 'Razz Cran', 6),
        ('La Croix', 'Straw Peach', 7),
        ('La Croix', 'Original', 8),

        -- Creamy Mix
        ('Creamy Mix', 'PB Fit', 1),
        ('Creamy Mix', 'Banana Creamy', 2),
        ('Creamy Mix', 'Chocolate', 3),
        ('Creamy Mix', 'Caramel', 4),

        -- Cheesecake
        ('Cheesecake', 'Vanilla', 1),
        ('Cheesecake', 'White Chocolate', 2),

        -- Torani
        ('Torani', 'Coconut', 1),
        ('Torani', 'Blueberry', 2),
        ('Torani', 'Brown Sug Cin', 3),
        ('Torani', 'Cookie Dough', 4),
        ('Torani', 'Hazelnut', 5),
        ('Torani', 'Salted Caramel', 6),
        ('Torani', 'Smores', 7),
        ('Torani', 'Strawberry', 8),
        ('Torani', 'Toasted Marshmallow', 9),

        -- Toppings & Extras
        ('Toppings & Extras', 'Almonds', 1),
        ('Toppings & Extras', 'Chocolate Chips', 2),
        ('Toppings & Extras', 'Cinnamon', 3),
        ('Toppings & Extras', 'Coffee Pods', 4),
        ('Toppings & Extras', 'Fruity Pebbles', 5),
        ('Toppings & Extras', 'Graham Crackers', 6),
        ('Toppings & Extras', 'Honey', 7),
        ('Toppings & Extras', 'Maple Syrup', 8),
        ('Toppings & Extras', 'Oats', 9),
        ('Toppings & Extras', 'Oreo', 10),
        ('Toppings & Extras', 'PB Chips', 11),
        ('Toppings & Extras', 'Peanut Butter', 12),
        ('Toppings & Extras', 'Pecans', 13),
        ('Toppings & Extras', 'Salt', 14),
        ('Toppings & Extras', 'Sprinkles', 15),
        ('Toppings & Extras', 'Vanilla Wafers', 16),
        ('Toppings & Extras', 'Whip Cream', 17),
        ('Toppings & Extras', 'White Choc Chips', 18),
        ('Toppings & Extras', 'Rice Krispy Cereal', 19),

        -- Change
        ('Change', 'Pennies', 1),
        ('Change', 'Nickels', 2),
        ('Change', 'Dimes', 3),
        ('Change', 'Quarter', 4),

        -- Product
        ('Product', 'Tea', 1),
        ('Product', 'NRG Original', 2),
        ('Product', 'NRG Hibiscus', 3),
        ('Product', 'Lemon Niteworks', 4),
        ('Product', 'Orange Niteworks', 5),
        ('Product', 'Orange H30', 6),
        ('Product', 'CR7', 7),
        ('Product', 'Collagen Unflavor', 8),
        ('Product', 'Collagen Straw Lem', 9),
        ('Product', 'Wild Berry Bev Mix', 10),
        ('Product', 'Peach Mango Bev Mix', 11),
        ('Product', 'Watermelon Pre-Workout', 12),
        ('Product', 'Tropical Pre-Workout', 13),
        ('Product', 'Prolessa', 14),
        ('Product', 'Orange Best Defense', 15),
        ('Product', 'Watermelon Best Defense', 16),
        ('Product', 'Ginger Best Defense', 17),
        ('Product', 'Immunity Essentials', 18),
        ('Product', 'Probiotic', 19),
        ('Product', 'Fiber', 20),
        ('Product', 'Extra Protein', 21),
        ('Product', 'BCAA', 22),
        ('Product', 'Creatine', 23),

        -- Creamers
        ('Creamers', 'Vanilla Creamer', 1),
        ('Creamers', 'Caramel Creamer', 2),
        ('Creamers', 'Hazelnut Creamer', 3),
        ('Creamers', 'Italian Creamer', 4),
        ('Creamers', 'Coconut Milk', 5),

        -- Sauce
        ('Sauce', 'Chocolate Sauce', 1),
        ('Sauce', 'Caramel Sauce', 2),

        -- Cleaning
        ('Cleaning', 'Paper Towels', 1),
        ('Cleaning', 'Toilet Paper', 2),
        ('Cleaning', 'White Trash Bags', 3),
        ('Cleaning', 'Black Trash Bags', 4),
        ('Cleaning', 'Clorox Wipes', 5),
        ('Cleaning', 'Bathroom Soap', 6),
        ('Cleaning', 'Mop Cleaner', 7),
        ('Cleaning', 'Febreeze', 8),
        ('Cleaning', 'Cleaning Spray', 9),

        -- Supplies
        ('Supplies', 'Tea Straws', 1),
        ('Supplies', 'Shake Straws', 2),
        ('Supplies', 'Drink Carriers', 3),
        ('Supplies', 'Stacker Cups', 4),
        ('Supplies', 'Stacker Lids', 5),
        ('Supplies', 'Protein Ball Lids', 6),
        ('Supplies', 'Protein Ball Containers', 7),
        ('Supplies', 'Gloves', 8),
        ('Supplies', 'Gift Cards', 9),
        ('Supplies', 'ToGo Black Packet', 10),
        ('Supplies', 'ToGo Pink Packet', 11),
        ('Supplies', 'To Go Tea Packet', 12),

        -- Cups & Lids
        ('Cups & Lids', 'Large Cups', 1),
        ('Cups & Lids', 'Large Lids', 2),
        ('Cups & Lids', 'Small Cups', 3),
        ('Cups & Lids', 'Small Lids', 4),
        ('Cups & Lids', 'Jumbo Cups', 5),
        ('Cups & Lids', 'Jumbo Lids', 6),
        ('Cups & Lids', 'Dome Lids', 7)

) AS v(category_name, item_name, sort_order)
    ON LOWER(c.name) = LOWER(v.category_name)

WHERE l.is_template = TRUE
  AND LOWER(l.name) = LOWER('Default Inventory')

ON CONFLICT (category_id, (LOWER(name)))
DO UPDATE SET
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;