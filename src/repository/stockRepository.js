'use strict';
const { getPool, sql } = require('../config/db');

async function getStockByItem(itemCodeOrName) {
    const pool = await getPool();
    const req = pool.request();
    req.input('search', sql.NVarChar(100), '%' + itemCodeOrName + '%');
    const result = await req.query(`
    SELECT T0.[ItemCode] AS itemCode, T0.[ItemName] AS itemName,
           T1.[WhsCode] AS warehouse, T1.[OnHand] AS onHand,
           T1.[IsCommited] AS committed, T1.[OnOrder] AS onOrder,
           (T1.[OnHand] - T1.[IsCommited]) AS available
    FROM [dbo].[OITM] T0
    INNER JOIN [dbo].[OITW] T1 ON T0.[ItemCode] = T1.[ItemCode]
    WHERE T0.[Canceled]='N' AND T0.[validFor]='Y'
      AND (T0.[ItemCode] LIKE @search OR T0.[ItemName] LIKE @search)
    ORDER BY T0.[ItemCode], T1.[WhsCode]
  `);
    return result.recordset;
}

module.exports = { getStockByItem };