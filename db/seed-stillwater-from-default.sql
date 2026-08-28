BEGIN;

-- Copy categories
INSERT INTO inventory_categories (
    location_id,
    name,
    sort_order,
    is_active
)
SELECT
    target.id,
    source_category.name,
    source_category.sort_order,
    source_category.is_active
FROM inventory_locations template
JOIN inventory_categories source_category
    ON source_category.location_id = template.id
JOIN inventory_locations target
    ON LOWER(target.name) = LOWER('Stillwater')
   AND target.is_template = FALSE
WHERE template.is_template = TRUE
  AND LOWER(template.name) = LOWER('Default Inventory')
ON CONFLICT (location_id, (LOWER(name)))
DO UPDATE SET
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active;


-- Copy count types
INSERT INTO inventory_count_types (
    category_id,
    name,
    field_type,
    sort_order,
    is_active
)
SELECT
    target_category.id,
    source_count_type.name,
    source_count_type.field_type,
    source_count_type.sort_order,
    source_count_type.is_active
FROM inventory_locations template
JOIN inventory_categories source_category
    ON source_category.location_id = template.id
JOIN inventory_count_types source_count_type
    ON source_count_type.category_id = source_category.id
JOIN inventory_locations target
    ON LOWER(target.name) = LOWER('Stillwater')
   AND target.is_template = FALSE
JOIN inventory_categories target_category
    ON target_category.location_id = target.id
   AND LOWER(target_category.name) = LOWER(source_category.name)
WHERE template.is_template = TRUE
  AND LOWER(template.name) = LOWER('Default Inventory')
ON CONFLICT (category_id, (LOWER(name)))
DO UPDATE SET
    field_type = EXCLUDED.field_type,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active;


-- Copy dropdown options
INSERT INTO inventory_count_options (
    count_type_id,
    label,
    option_rank,
    sort_order,
    is_active
)
SELECT
    target_count_type.id,
    source_option.label,
    source_option.option_rank,
    source_option.sort_order,
    source_option.is_active
FROM inventory_locations template
JOIN inventory_categories source_category
    ON source_category.location_id = template.id
JOIN inventory_count_types source_count_type
    ON source_count_type.category_id = source_category.id
JOIN inventory_count_options source_option
    ON source_option.count_type_id = source_count_type.id
JOIN inventory_locations target
    ON LOWER(target.name) = LOWER('Stillwater')
   AND target.is_template = FALSE
JOIN inventory_categories target_category
    ON target_category.location_id = target.id
   AND LOWER(target_category.name) = LOWER(source_category.name)
JOIN inventory_count_types target_count_type
    ON target_count_type.category_id = target_category.id
   AND LOWER(target_count_type.name) = LOWER(source_count_type.name)
WHERE template.is_template = TRUE
  AND LOWER(template.name) = LOWER('Default Inventory')
ON CONFLICT (count_type_id, (LOWER(label)))
DO UPDATE SET
    option_rank = EXCLUDED.option_rank,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active;


-- Copy items
INSERT INTO inventory_items (
    category_id,
    name,
    ordering_notes,
    sort_order,
    is_active
)
SELECT
    target_category.id,
    source_item.name,
    source_item.ordering_notes,
    source_item.sort_order,
    source_item.is_active
FROM inventory_locations template
JOIN inventory_categories source_category
    ON source_category.location_id = template.id
JOIN inventory_items source_item
    ON source_item.category_id = source_category.id
JOIN inventory_locations target
    ON LOWER(target.name) = LOWER('Stillwater')
   AND target.is_template = FALSE
JOIN inventory_categories target_category
    ON target_category.location_id = target.id
   AND LOWER(target_category.name) = LOWER(source_category.name)
WHERE template.is_template = TRUE
  AND LOWER(template.name) = LOWER('Default Inventory')
ON CONFLICT (category_id, (LOWER(name)))
DO UPDATE SET
    ordering_notes = EXCLUDED.ordering_notes,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active;


-- Copy vendor relationships if any exist
INSERT INTO inventory_item_vendors (
    item_id,
    vendor_id,
    is_preferred
)
SELECT
    target_item.id,
    source_item_vendor.vendor_id,
    source_item_vendor.is_preferred
FROM inventory_locations template
JOIN inventory_categories source_category
    ON source_category.location_id = template.id
JOIN inventory_items source_item
    ON source_item.category_id = source_category.id
JOIN inventory_item_vendors source_item_vendor
    ON source_item_vendor.item_id = source_item.id
JOIN inventory_locations target
    ON LOWER(target.name) = LOWER('Stillwater')
   AND target.is_template = FALSE
JOIN inventory_categories target_category
    ON target_category.location_id = target.id
   AND LOWER(target_category.name) = LOWER(source_category.name)
JOIN inventory_items target_item
    ON target_item.category_id = target_category.id
   AND LOWER(target_item.name) = LOWER(source_item.name)
WHERE template.is_template = TRUE
  AND LOWER(template.name) = LOWER('Default Inventory')
ON CONFLICT (item_id, vendor_id)
DO UPDATE SET
    is_preferred = EXCLUDED.is_preferred;

COMMIT;