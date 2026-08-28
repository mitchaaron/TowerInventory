const pool = require('../src/db');

const BASE = 'http://localhost:3000';

let testCategoryId = null;
let testVendorId = null;
const testDate = '2099-12-31';

function check(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function api(method, path, body = undefined, allowedStatuses = []) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: body
      ? { 'Content-Type': 'application/json' }
      : undefined,
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await response.text();

  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok && !allowedStatuses.includes(response.status)) {
    throw new Error(
      `${method} ${path} failed (${response.status}): ${text}`
    );
  }

  return {
    status: response.status,
    data
  };
}

async function cleanup(locationId) {
  try {
    await pool.query('BEGIN');

    if (testCategoryId) {
      await pool.query(`
        DELETE FROM inventory_item_vendors
        WHERE item_id IN (
          SELECT id
          FROM inventory_items
          WHERE category_id = $1
        )
      `, [testCategoryId]);

      await pool.query(`
        DELETE FROM inventory_items
        WHERE category_id = $1
      `, [testCategoryId]);

      await pool.query(`
        DELETE FROM inventory_count_options
        WHERE count_type_id IN (
          SELECT id
          FROM inventory_count_types
          WHERE category_id = $1
        )
      `, [testCategoryId]);

      await pool.query(`
        DELETE FROM inventory_count_types
        WHERE category_id = $1
      `, [testCategoryId]);

      await pool.query(`
        DELETE FROM inventory_categories
        WHERE id = $1
      `, [testCategoryId]);
    }

    if (testVendorId) {
      await pool.query(`
        DELETE FROM inventory_vendors
        WHERE id = $1
      `, [testVendorId]);
    }

    if (locationId) {
      await pool.query(`
        DELETE FROM inventory_reports
        WHERE location_id = $1
          AND inventory_date = $2
      `, [locationId, testDate]);
    }

    await pool.query('COMMIT');
  } catch (error) {
    await pool.query('ROLLBACK');
    console.error('Cleanup failed:', error.message);
  }
}

async function run() {
  let locationId = null;

  try {
    console.log('');
    console.log('=== TOWER INVENTORY BACKEND TEST ===');
    console.log('');

    // 1. Health
    const health = await api('GET', '/');
    check(health.data?.ok === true, 'API health check failed');
    console.log('PASS  API server');

    // 2. Locations
    const locations = await api('GET', '/locations');

    const stillwater = locations.data.locations.find(
      x => x.name === 'Stillwater'
    );

    check(stillwater, 'Stillwater location not found');

    locationId = stillwater.id;

    console.log('PASS  Locations');

    // 3. Categories
    const categories = await api(
      'GET',
      `/categories/location/${locationId}`
    );

    const flavors = categories.data.categories.find(
      x => x.name === 'Flavors'
    );

    check(flavors, 'Flavors category not found');
    check(
      categories.data.categories.length >= 19,
      'Expected at least 19 categories'
    );

    console.log(
      `PASS  Categories (${categories.data.categories.length})`
    );

    // 4. Items
    const items = await api(
      'GET',
      `/items/category/${flavors.id}`
    );

    check(
      items.data.items.length === 33,
      `Expected 33 Flavors items, found ${items.data.items.length}`
    );

    console.log('PASS  Items (33 Flavors)');

    // 5. Count types/options
    const countTypes = await api(
      'GET',
      `/count-types/category/${flavors.id}`
    );

    check(
      countTypes.data.count_types.length === 2,
      'Flavors should have 2 count types'
    );

    for (const countType of countTypes.data.count_types) {
      check(
        countType.options.length === 3,
        `${countType.name} should have 3 dropdown options`
      );
    }

    console.log('PASS  Count types + dropdown options');

    // 6. Daily inventory loader
    const day = await api(
      'GET',
      `/inventory/day?location_id=${locationId}&date=${testDate}`
    );

    check(
      Number(day.data.progress.expected) === 231,
      `Expected 231 inventory fields, found ${day.data.progress.expected}`
    );

    console.log('PASS  Daily inventory loader (231 fields)');

    // 7. Report notes
    const notes = await api(
      'PATCH',
      '/inventory/report',
      {
        location_id: locationId,
        date: testDate,
        updated_by: 'Backend Test',
        notes: 'Automated backend test'
      }
    );

    check(
      notes.data.report.notes === 'Automated backend test',
      'Report notes did not save'
    );

    console.log('PASS  Report notes');

    // 8. Completion guard
    const completion = await api(
      'PATCH',
      '/inventory/report',
      {
        location_id: locationId,
        date: testDate,
        updated_by: 'Backend Test',
        completed: true
      },
      [409]
    );

    check(
      completion.status === 409 &&
      completion.data?.error === 'Inventory is incomplete',
      'Incomplete inventory was not blocked'
    );

    console.log('PASS  Completion guard');

    // 9. Create temporary category
    const testName = `ZZZ API TEST ${Date.now()}`;

    const categoryCreate = await api(
      'POST',
      '/categories',
      {
        location_id: locationId,
        name: testName
      }
    );

    testCategoryId = categoryCreate.data.category.id;

    check(testCategoryId, 'Test category was not created');

    console.log('PASS  Create category');

    // 10. Create count type
    const countTypeCreate = await api(
      'POST',
      '/count-types',
      {
        category_id: testCategoryId,
        name: 'Level',
        field_type: 'dropdown'
      }
    );

    const testCountTypeId =
      countTypeCreate.data.count_type.id;

    check(testCountTypeId, 'Count type was not created');

    console.log('PASS  Create count type');

    // 11. Create dropdown option
    const optionCreate = await api(
      'POST',
      `/count-types/${testCountTypeId}/options`,
      {
        label: 'High',
        option_rank: 3
      }
    );

    const testOptionId = optionCreate.data.option.id;

    check(testOptionId, 'Dropdown option was not created');

    console.log('PASS  Create dropdown option');

    // 12. Edit option
    const optionUpdate = await api(
      'PATCH',
      `/count-types/options/${testOptionId}`,
      {
        label: 'Full',
        option_rank: 4,
        sort_order: 1,
        is_active: true
      }
    );

    check(
      optionUpdate.data.option.label === 'Full',
      'Dropdown option did not update'
    );

    console.log('PASS  Edit dropdown option');

    // 13. Create item
    const itemCreate = await api(
      'POST',
      '/items',
      {
        category_id: testCategoryId,
        name: 'Test Item',
        ordering_notes: 'Original ordering note'
      }
    );

    const testItemId = itemCreate.data.item.id;

    check(testItemId, 'Item was not created');

    console.log('PASS  Create item');

    // 14. Edit item
    const itemUpdate = await api(
      'PATCH',
      `/items/${testItemId}`,
      {
        ordering_notes: 'Updated ordering note',
        sort_order: 1,
        is_active: true
      }
    );

    check(
      itemUpdate.data.item.ordering_notes ===
        'Updated ordering note',
      'Item ordering notes did not update'
    );

    console.log('PASS  Edit item');

    // 15. Create vendor
    const vendorCreate = await api(
      'POST',
      '/vendors',
      {
        name: `ZZZ API TEST VENDOR ${Date.now()}`
      }
    );

    testVendorId = vendorCreate.data.vendor.id;

    check(testVendorId, 'Vendor was not created');

    console.log('PASS  Create vendor');

    // 16. Assign preferred vendor
    const vendorAssign = await api(
      'PUT',
      `/vendors/item/${testItemId}`,
      {
        vendors: [
          {
            vendor_id: testVendorId,
            is_preferred: true
          }
        ]
      }
    );

    check(
      vendorAssign.data.vendors.length === 1 &&
      vendorAssign.data.vendors[0].is_preferred === true,
      'Preferred vendor assignment failed'
    );

    console.log('PASS  Assign preferred vendor');

    // 17. Read item vendors
    const itemVendors = await api(
      'GET',
      `/vendors/item/${testItemId}`
    );

    check(
      itemVendors.data.vendors.length === 1,
      'Item vendor lookup failed'
    );

    console.log('PASS  Load item vendors');

    // 18. Edit vendor
    const vendorUpdate = await api(
      'PATCH',
      `/vendors/${testVendorId}`,
      {
        name: `ZZZ API TEST VENDOR UPDATED ${Date.now()}`,
        is_active: true
      }
    );

    check(
      vendorUpdate.data.vendor.is_active === true,
      'Vendor update failed'
    );

    console.log('PASS  Edit vendor');

    // 19. Edit category
    const categoryUpdate = await api(
      'PATCH',
      `/categories/${testCategoryId}`,
      {
        name: `${testName} UPDATED`,
        sort_order: 999,
        is_active: false
      }
    );

    check(
      categoryUpdate.data.category.is_active === false,
      'Category deactivate failed'
    );

    console.log('PASS  Edit/deactivate category');

    console.log('');
    console.log('====================================');
    console.log('ALL BACKEND TESTS PASSED');
    console.log('====================================');
    console.log('');

  } catch (error) {
    console.log('');
    console.error('BACKEND TEST FAILED');
    console.error(error.message);
    console.log('');
    process.exitCode = 1;

  } finally {
    await cleanup(locationId);
    await pool.end();

    console.log('Temporary test records cleaned up.');
  }
}

run();