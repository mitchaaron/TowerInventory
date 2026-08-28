const pool = require('../src/db');

async function checkTables() {
  try {
    const result = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name LIKE 'inventory_%'
      ORDER BY table_name
    `);

    console.table(result.rows);
    console.log(`Found ${result.rows.length} inventory tables.`);
  } catch (error) {
    console.error(error);
  } finally {
    await pool.end();
  }
}

checkTables();