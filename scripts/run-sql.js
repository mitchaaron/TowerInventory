const fs = require('fs');
const path = require('path');
const pool = require('../src/db');

async function runSql() {
  const fileArg = process.argv[2];

  if (!fileArg) {
    console.error('Usage: node scripts/run-sql.js <sql-file>');
    process.exit(1);
  }

  const filePath = path.resolve(fileArg);

  if (!fs.existsSync(filePath)) {
    console.error(`SQL file not found: ${filePath}`);
    process.exit(1);
  }

  const sql = fs.readFileSync(filePath, 'utf8');

  try {
    console.log(`Running ${fileArg}...`);
    await pool.query(sql);
    console.log('SQL completed successfully.');
  } catch (error) {
    console.error('SQL failed.');
    console.error(error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runSql();
