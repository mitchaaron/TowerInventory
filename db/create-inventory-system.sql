BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================================
-- LOCATIONS
-- A template location can be copied when creating a new store.
-- After that, each location is completely independent.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    is_template BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_locations_name
    ON inventory_locations (LOWER(name));


-- =========================================================
-- CATEGORIES
-- Categories belong directly to a location.
-- There is no section level.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL
        REFERENCES inventory_locations(id)
        ON DELETE RESTRICT,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_categories_location_name
    ON inventory_categories (location_id, LOWER(name));

CREATE INDEX IF NOT EXISTS ix_inventory_categories_location_order
    ON inventory_categories (location_id, is_active, sort_order);


-- =========================================================
-- COUNT TYPES
--
-- Every item in a category receives the same count types.
--
-- Supported field types:
-- dropdown
-- integer
-- decimal
-- yes_no
-- checkbox
-- text
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_count_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL
        REFERENCES inventory_categories(id)
        ON DELETE RESTRICT,
    name TEXT NOT NULL,
    field_type TEXT NOT NULL
        CHECK (
            field_type IN (
                'dropdown',
                'integer',
                'decimal',
                'yes_no',
                'checkbox',
                'text'
            )
        ),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_count_types_category_name
    ON inventory_count_types (category_id, LOWER(name));

CREATE INDEX IF NOT EXISTS ix_inventory_count_types_category_order
    ON inventory_count_types (category_id, is_active, sort_order);


-- =========================================================
-- DROPDOWN OPTIONS
--
-- Example:
-- High   rank 4
-- Medium rank 3
-- Low    rank 2
-- Out    rank 1
--
-- Rank lets us calculate how long inventory takes to move
-- from one level to another.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_count_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    count_type_id UUID NOT NULL
        REFERENCES inventory_count_types(id)
        ON DELETE RESTRICT,
    label TEXT NOT NULL,
    option_rank INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_count_options_type_label
    ON inventory_count_options (count_type_id, LOWER(label));

CREATE INDEX IF NOT EXISTS ix_inventory_count_options_type_order
    ON inventory_count_options (count_type_id, is_active, sort_order);


-- =========================================================
-- ITEMS
-- Each item belongs to one category only.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL
        REFERENCES inventory_categories(id)
        ON DELETE RESTRICT,
    name TEXT NOT NULL,
    ordering_notes TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_items_category_name
    ON inventory_items (category_id, LOWER(name));

CREATE INDEX IF NOT EXISTS ix_inventory_items_category_order
    ON inventory_items (category_id, is_active, sort_order);


-- =========================================================
-- VENDORS
-- Vendor is only a name for now, but is its own table so
-- additional vendor information can be added later.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_vendors_name
    ON inventory_vendors (LOWER(name));


-- =========================================================
-- ITEM VENDORS
-- An item can have multiple vendors.
-- Only one may be preferred.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_item_vendors (
    item_id UUID NOT NULL
        REFERENCES inventory_items(id)
        ON DELETE RESTRICT,
    vendor_id UUID NOT NULL
        REFERENCES inventory_vendors(id)
        ON DELETE RESTRICT,
    is_preferred BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (item_id, vendor_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_item_one_preferred_vendor
    ON inventory_item_vendors (item_id)
    WHERE is_preferred = TRUE;


-- =========================================================
-- DAILY REPORTS
--
-- Exactly one report per location per calendar date.
-- Merely opening a date does NOT create a report.
-- The first category save will create it.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL
        REFERENCES inventory_locations(id)
        ON DELETE RESTRICT,

    inventory_date DATE NOT NULL,

    notes TEXT,

    created_by TEXT,
    updated_by TEXT,

    completed_at TIMESTAMPTZ,
    completed_by TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (location_id, inventory_date)
);

CREATE INDEX IF NOT EXISTS ix_inventory_reports_location_date
    ON inventory_reports (location_id, inventory_date DESC);


-- =========================================================
-- DAILY CATEGORY SNAPSHOTS
--
-- The first time a category is saved for a day, its current
-- structure is snapshotted.
--
-- This keeps old reports accurate even if the category is
-- renamed/reordered/deactivated later.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_report_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    report_id UUID NOT NULL
        REFERENCES inventory_reports(id)
        ON DELETE RESTRICT,

    source_category_id UUID NOT NULL
        REFERENCES inventory_categories(id)
        ON DELETE RESTRICT,

    category_name_snapshot TEXT NOT NULL,
    category_sort_order_snapshot INTEGER NOT NULL DEFAULT 0,

    expected_value_count INTEGER NOT NULL DEFAULT 0
        CHECK (expected_value_count >= 0),

    last_saved_by TEXT,
    last_saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (report_id, source_category_id)
);

CREATE INDEX IF NOT EXISTS ix_inventory_report_categories_report
    ON inventory_report_categories (report_id);


-- =========================================================
-- DAILY INVENTORY VALUES
--
-- One row represents:
--
-- Item + Count Type + Day
--
-- Rows are created even when today's value is blank.
--
-- has_value tells us the difference between:
-- blank/not counted = FALSE
-- 0                = TRUE
-- false checkbox   = TRUE
--
-- Snapshot columns preserve exactly what the category looked
-- like on the day it was first saved.
-- =========================================================

CREATE TABLE IF NOT EXISTS inventory_report_values (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    report_category_id UUID NOT NULL
        REFERENCES inventory_report_categories(id)
        ON DELETE RESTRICT,

    source_item_id UUID NOT NULL
        REFERENCES inventory_items(id)
        ON DELETE RESTRICT,

    source_count_type_id UUID NOT NULL
        REFERENCES inventory_count_types(id)
        ON DELETE RESTRICT,

    item_name_snapshot TEXT NOT NULL,
    item_sort_order_snapshot INTEGER NOT NULL DEFAULT 0,

    count_type_name_snapshot TEXT NOT NULL,
    count_type_sort_order_snapshot INTEGER NOT NULL DEFAULT 0,

    field_type_snapshot TEXT NOT NULL
        CHECK (
            field_type_snapshot IN (
                'dropdown',
                'integer',
                'decimal',
                'yes_no',
                'checkbox',
                'text'
            )
        ),

    has_value BOOLEAN NOT NULL DEFAULT FALSE,

    numeric_value NUMERIC,
    boolean_value BOOLEAN,
    text_value TEXT,

    selected_option_id UUID
        REFERENCES inventory_count_options(id)
        ON DELETE RESTRICT,

    selected_option_label_snapshot TEXT,
    selected_option_rank_snapshot INTEGER,
    selected_option_sort_order_snapshot INTEGER,

    updated_by TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (
        report_category_id,
        source_item_id,
        source_count_type_id
    ),

    CHECK (
        (
            has_value = FALSE
            AND numeric_value IS NULL
            AND boolean_value IS NULL
            AND text_value IS NULL
            AND selected_option_id IS NULL
            AND selected_option_label_snapshot IS NULL
            AND selected_option_rank_snapshot IS NULL
        )
        OR
        (
            has_value = TRUE
            AND
            (
                (
                    field_type_snapshot = 'dropdown'
                    AND selected_option_id IS NOT NULL
                    AND selected_option_label_snapshot IS NOT NULL
                    AND selected_option_rank_snapshot IS NOT NULL
                )
                OR
                (
                    field_type_snapshot = 'integer'
                    AND numeric_value IS NOT NULL
                    AND numeric_value = TRUNC(numeric_value)
                )
                OR
                (
                    field_type_snapshot = 'decimal'
                    AND numeric_value IS NOT NULL
                )
                OR
                (
                    field_type_snapshot IN ('yes_no', 'checkbox')
                    AND boolean_value IS NOT NULL
                )
                OR
                (
                    field_type_snapshot = 'text'
                    AND text_value IS NOT NULL
                    AND BTRIM(text_value) <> ''
                )
            )
        )
    )
);

CREATE INDEX IF NOT EXISTS ix_inventory_report_values_category
    ON inventory_report_values (report_category_id);

CREATE INDEX IF NOT EXISTS ix_inventory_report_values_item_history
    ON inventory_report_values (source_item_id, source_count_type_id);

CREATE INDEX IF NOT EXISTS ix_inventory_report_values_option_rank
    ON inventory_report_values (
        source_count_type_id,
        selected_option_rank_snapshot
    )
    WHERE has_value = TRUE;


-- =========================================================
-- AUTOMATIC updated_at HANDLING
-- =========================================================

CREATE OR REPLACE FUNCTION inventory_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


DROP TRIGGER IF EXISTS trg_inventory_locations_updated_at
    ON inventory_locations;

CREATE TRIGGER trg_inventory_locations_updated_at
BEFORE UPDATE ON inventory_locations
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_categories_updated_at
    ON inventory_categories;

CREATE TRIGGER trg_inventory_categories_updated_at
BEFORE UPDATE ON inventory_categories
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_count_types_updated_at
    ON inventory_count_types;

CREATE TRIGGER trg_inventory_count_types_updated_at
BEFORE UPDATE ON inventory_count_types
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_count_options_updated_at
    ON inventory_count_options;

CREATE TRIGGER trg_inventory_count_options_updated_at
BEFORE UPDATE ON inventory_count_options
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_items_updated_at
    ON inventory_items;

CREATE TRIGGER trg_inventory_items_updated_at
BEFORE UPDATE ON inventory_items
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_vendors_updated_at
    ON inventory_vendors;

CREATE TRIGGER trg_inventory_vendors_updated_at
BEFORE UPDATE ON inventory_vendors
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_item_vendors_updated_at
    ON inventory_item_vendors;

CREATE TRIGGER trg_inventory_item_vendors_updated_at
BEFORE UPDATE ON inventory_item_vendors
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_reports_updated_at
    ON inventory_reports;

CREATE TRIGGER trg_inventory_reports_updated_at
BEFORE UPDATE ON inventory_reports
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_report_categories_updated_at
    ON inventory_report_categories;

CREATE TRIGGER trg_inventory_report_categories_updated_at
BEFORE UPDATE ON inventory_report_categories
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


DROP TRIGGER IF EXISTS trg_inventory_report_values_updated_at
    ON inventory_report_values;

CREATE TRIGGER trg_inventory_report_values_updated_at
BEFORE UPDATE ON inventory_report_values
FOR EACH ROW
EXECUTE FUNCTION inventory_set_updated_at();


COMMIT;
