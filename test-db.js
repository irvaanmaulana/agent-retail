'use strict';
const sql = require('mssql');

const config = {
  server:   '204.182.100.13',
  port:     1433,
  database: 'CKSM',
  user:     'slackbot',
  password: 'Osell@new2026',
  options: {
    encrypt:                false,
    trustServerCertificate: true,
    enableArithAbort:       true,
  },
};

console.log('mssql loaded:', typeof sql);
console.log('sql.connect:', typeof sql.connect);

sql.connect(config)
  .then(pool => {
    console.log('BERHASIL ?');
    return pool.request().query('SELECT SYSTEM_USER AS u, DB_NAME() AS db');
  })
  .then(r => {
    console.log(r.recordset[0]);
    process.exit(0);
  })
  .catch(err => {
    console.error('GAGAL:', err.message);
    console.error('Code :', err.code);
    process.exit(1);
  });