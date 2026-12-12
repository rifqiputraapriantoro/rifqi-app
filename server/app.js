// Entry point (loaded by root app.js, the Passenger startup file). Wiring only; logic lives in createApp.js.
const mysql = require('mysql2/promise');
const { createApp } = require('./createApp');

const hasDb = !!(process.env.DB_USER && process.env.DB_NAME);
const pool = hasDb
  ? mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER,
      password: process.env.DB_PASS,
      database: process.env.DB_NAME,
      connectionLimit: 5,
    })
  : null;

// Under Passenger, listen(...) is intercepted; PORT is used locally.
createApp({ pool }).listen(process.env.PORT || 3000, () => console.log('Server up'));
