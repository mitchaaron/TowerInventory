require('dotenv').config();

const pool = require('../src/db');

async function testDatabase() {
  try {
    const result = await pool.query(`
      SELECT
        current_database() AS database_name,
        NOW() AS connected_at
    `);

    console.log('Database connection successful.');
    console.log(result.rows[0]);
  } catch (error) {
    console.error('Database connection failed.');
    console.error(error);
  } finally {
    await pool.end();
  }
}

testDatabase();