const express = require('express');
const cors = require('cors');
require('dotenv').config();

const locationsRouter = require('./routes/locations');
const categoriesRouter = require('./routes/categories');
const itemsRouter = require('./routes/items');
const countTypesRouter = require('./routes/count-types');
const vendorsRouter = require('./routes/vendors');

const inventoryRouter = require('./routes/inventory');
const inventoryCategoryRouter = require('./routes/inventory-category');
const inventorySaveRouter = require('./routes/inventory-save');
const inventoryReportRouter = require('./routes/inventory-report');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({
    ok: true,
    message: 'Tower Inventory API is running'
  });
});

app.use('/locations', locationsRouter);
app.use('/categories', categoriesRouter);
app.use('/items', itemsRouter);
app.use('/count-types', countTypesRouter);
app.use('/vendors', vendorsRouter);

app.use('/inventory/category/save', inventorySaveRouter);
app.use('/inventory/category', inventoryCategoryRouter);
app.use('/inventory/report', inventoryReportRouter);
app.use('/inventory', inventoryRouter);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Tower Inventory API running on port ${PORT}`);
});