'use strict';
const { getPool, sql } = require('../config/db');

/**
 * Helper WHERE builder untuk stock summary
 */
function buildWhere(req, filters) {
    const { whsCode, brand, productType, motif } = filters;
    const conditions = [
        "T2.[Canceled]   = 'N'",
        "T2.[ItmsGrpCod] = 101",
        "T1.[OnHand]     > 0",
    ];

    if (whsCode) {
        req.input('whsCode', sql.NVarChar(20), whsCode);
        conditions.push("T1.[WhsCode] = @whsCode");
    }
    if (brand) {
        req.input('brand', sql.NVarChar(100), `%${brand}%`);
        conditions.push("T2.[U_STEM_Level5Desc] LIKE @brand");
    }
    if (productType) {
        req.input('productType', sql.NVarChar(100), `%${productType}%`);
        conditions.push("T2.[U_STEM_Level4Desc] LIKE @productType");
    }
    if (motif) {
        req.input('motif', sql.NVarChar(100), `%${motif}%`);
        conditions.push("T2.[U_STEM_Level3Desc] LIKE @motif");
    }

    return conditions.join(' AND ');
}

/**
 * Stok per brand per toko — query umum
 */
async function getStockByBrand(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    req.timeout = 120000;
    const where = buildWhere(req, filters);

    const result = await req.query(`
    SELECT
      T2.[U_STEM_Level5Desc]              AS brand,
      T1.[WhsCode]                        AS whsCode,
      T3.[WhsName]                        AS whsName,
      SUM(T1.[OnHand])                    AS totalOnHand,
      SUM(T1.[IsCommited])                AS totalCommitted,
      SUM(T1.[OnHand] - T1.[IsCommited])  AS totalAvailable,
      COUNT(DISTINCT T2.[ItemCode])       AS totalSKU
    FROM [dbo].[OITM]  T2 WITH (NOLOCK)
    INNER JOIN [dbo].[OITW] T1 WITH (NOLOCK) ON T2.[ItemCode] = T1.[ItemCode]
    INNER JOIN [dbo].[OWHS] T3 WITH (NOLOCK) ON T1.[WhsCode]  = T3.[WhsCode]
    WHERE ${where}
      AND T2.[U_STEM_Level5Desc] IS NOT NULL
    GROUP BY T2.[U_STEM_Level5Desc], T1.[WhsCode], T3.[WhsName]
    ORDER BY totalOnHand DESC
  `);

    return result.recordset;
}

/**
 * Stok per brand di toko tertentu — query ringan dengan filter whsCode wajib
 */
async function getStockByBrandPerStore(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    req.timeout = 60000;

    const conditions = [
        "T2.[Canceled]   = 'N'",
        "T2.[ItmsGrpCod] = 101",
        "T1.[OnHand]     > 0",
        "T2.[U_STEM_Level5Desc] IS NOT NULL",
    ];

    if (filters.whsCode) {
        req.input('whsCode', sql.NVarChar(20), filters.whsCode);
        conditions.push("T1.[WhsCode] = @whsCode");
    }
    if (filters.brand) {
        req.input('brand', sql.NVarChar(100), `%${filters.brand}%`);
        conditions.push("T2.[U_STEM_Level5Desc] LIKE @brand");
    }

    const where = conditions.join(' AND ');

    const result = await req.query(`
    SELECT
      T2.[U_STEM_Level5Desc]             AS brand,
      T1.[WhsCode]                       AS whsCode,
      T3.[WhsName]                       AS whsName,
      SUM(T1.[OnHand])                   AS totalOnHand,
      SUM(T1.[IsCommited])               AS totalCommitted,
      SUM(T1.[OnHand] - T1.[IsCommited]) AS totalAvailable,
      COUNT(DISTINCT T2.[ItemCode])      AS totalSKU
    FROM [dbo].[OITM]  T2 WITH (NOLOCK)
    INNER JOIN [dbo].[OITW] T1 WITH (NOLOCK) ON T2.[ItemCode] = T1.[ItemCode]
    INNER JOIN [dbo].[OWHS] T3 WITH (NOLOCK) ON T1.[WhsCode]  = T3.[WhsCode]
    WHERE ${where}
    GROUP BY T2.[U_STEM_Level5Desc], T1.[WhsCode], T3.[WhsName]
    ORDER BY totalOnHand DESC
  `);

    return result.recordset;
}

/**
 * Stok per tipe produk
 */
async function getStockByProductType(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    req.timeout = 120000;
    const where = buildWhere(req, filters);

    const result = await req.query(`
    SELECT
      T2.[U_STEM_Level4Desc]              AS productType,
      T2.[U_STEM_Level5Desc]              AS brand,
      T1.[WhsCode]                        AS whsCode,
      T3.[WhsName]                        AS whsName,
      SUM(T1.[OnHand])                    AS totalOnHand,
      SUM(T1.[IsCommited])                AS totalCommitted,
      SUM(T1.[OnHand] - T1.[IsCommited])  AS totalAvailable,
      COUNT(DISTINCT T2.[ItemCode])       AS totalSKU
    FROM [dbo].[OITM]  T2 WITH (NOLOCK)
    INNER JOIN [dbo].[OITW] T1 WITH (NOLOCK) ON T2.[ItemCode] = T1.[ItemCode]
    INNER JOIN [dbo].[OWHS] T3 WITH (NOLOCK) ON T1.[WhsCode]  = T3.[WhsCode]
    WHERE ${where}
      AND T2.[U_STEM_Level4Desc] IS NOT NULL
      AND T2.[U_STEM_Level4Desc] != ''
    GROUP BY T2.[U_STEM_Level4Desc], T2.[U_STEM_Level5Desc], T1.[WhsCode], T3.[WhsName]
    ORDER BY totalOnHand DESC
  `);

    return result.recordset;
}

/**
 * Stok per toko — wajib filter whsCode untuk performa
 */
async function getStockByStore(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    req.timeout = 120000;

    const conditions = [
        "T2.[Canceled]   = 'N'",
        "T2.[ItmsGrpCod] = 101",
        "T1.[OnHand]     > 0",
    ];

    if (filters.whsCode) {
        req.input('whsCode', sql.NVarChar(20), filters.whsCode);
        conditions.push("T1.[WhsCode] = @whsCode");
    }
    if (filters.brand) {
        req.input('brand', sql.NVarChar(100), `%${filters.brand}%`);
        conditions.push("T2.[U_STEM_Level5Desc] LIKE @brand");
    }

    const where = conditions.join(' AND ');

    const result = await req.query(`
    SELECT
      T1.[WhsCode]                           AS whsCode,
      T3.[WhsName]                           AS whsName,
      SUM(T1.[OnHand])                       AS totalOnHand,
      SUM(T1.[IsCommited])                   AS totalCommitted,
      SUM(T1.[OnHand] - T1.[IsCommited])     AS totalAvailable,
      COUNT(DISTINCT T2.[ItemCode])          AS totalSKU,
      COUNT(DISTINCT T2.[U_STEM_Level5Desc]) AS totalBrand
    FROM [dbo].[OITM]  T2 WITH (NOLOCK)
    INNER JOIN [dbo].[OITW] T1 WITH (NOLOCK) ON T2.[ItemCode] = T1.[ItemCode]
    INNER JOIN [dbo].[OWHS] T3 WITH (NOLOCK) ON T1.[WhsCode]  = T3.[WhsCode]
    WHERE ${where}
    GROUP BY T1.[WhsCode], T3.[WhsName]
    ORDER BY totalOnHand DESC
  `);

    return result.recordset;
}

/**
 * Top item stok terbanyak
 */
async function getStockByItem(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    req.timeout = 60000;
    const where = buildWhere(req, filters);
    const topN = parseInt(filters.topN || 20, 10);

    const result = await req.query(`
    SELECT TOP ${topN}
      T2.[ItemCode]                       AS itemCode,
      T2.[ItemName]                       AS itemName,
      T2.[U_STEM_Level5Desc]              AS brand,
      T2.[U_STEM_Level4Desc]              AS productType,
      T1.[WhsCode]                        AS whsCode,
      T3.[WhsName]                        AS whsName,
      T1.[OnHand]                         AS onHand,
      T1.[IsCommited]                     AS committed,
      (T1.[OnHand] - T1.[IsCommited])     AS available
    FROM [dbo].[OITM]  T2 WITH (NOLOCK)
    INNER JOIN [dbo].[OITW] T1 WITH (NOLOCK) ON T2.[ItemCode] = T1.[ItemCode]
    INNER JOIN [dbo].[OWHS] T3 WITH (NOLOCK) ON T1.[WhsCode]  = T3.[WhsCode]
    WHERE ${where}
    ORDER BY T1.[OnHand] DESC
  `);

    return result.recordset;
}

module.exports = {
    getStockByBrand,
    getStockByBrandPerStore,
    getStockByProductType,
    getStockByStore,
    getStockByItem,
};