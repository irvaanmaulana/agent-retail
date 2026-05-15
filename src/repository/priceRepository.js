'use strict';
const { getPool, sql } = require('../config/db');

async function getPriceByItem(itemCodeOrName, priceListNum = 1) {
    const pool = await getPool();
    const req = pool.request();
    req.input('search', sql.NVarChar(100), '%' + itemCodeOrName + '%');
    req.input('priceListNum', sql.Int, priceListNum);
    const result = await req.query(`
    SELECT T0.[ItemCode] AS itemCode, T0.[ItemName] AS itemName,
           T2.[ListName] AS priceListName, T1.[Price] AS price, T1.[Currency] AS currency
    FROM [dbo].[OITM] T0
    INNER JOIN [dbo].[ITM1] T1 ON T0.[ItemCode]=T1.[ItemCode] AND T1.[PriceList]=@priceListNum
    INNER JOIN [dbo].[OPLN] T2 ON T1.[PriceList]=T2.[ListNum]
    WHERE T0.[Canceled]='N'
      AND (T0.[ItemCode] LIKE @search OR T0.[ItemName] LIKE @search)
    ORDER BY T0.[ItemCode]
  `);
    return result.recordset;
}

module.exports = { getPriceByItem };