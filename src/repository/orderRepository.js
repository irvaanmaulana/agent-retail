'use strict';
const { getPool, sql } = require('../config/db');

async function getOrderStatus(customerNameOrCode) {
    const pool = await getPool();
    const req = pool.request();
    req.input('search', sql.NVarChar(100), '%' + customerNameOrCode + '%');
    const result = await req.query(`
    SELECT TOP 20
      T0.[DocNum] AS docNum, T0.[DocDate] AS docDate, T0.[DocDueDate] AS dueDate,
      T0.[CardCode] AS customerCode, T0.[CardName] AS customerName,
      T0.[DocTotal] AS totalAmount, T0.[DocCur] AS currency, T0.[DocStatus] AS status
    FROM [dbo].[ORDR] T0
    WHERE T0.[Canceled]='N'
      AND (T0.[CardCode] LIKE @search OR T0.[CardName] LIKE @search)
    ORDER BY T0.[DocDate] DESC
  `);
    return result.recordset;
}

module.exports = { getOrderStatus };