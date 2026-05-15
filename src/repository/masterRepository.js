'use strict';
const { getPool, sql } = require('../config/db');

/**
 * Base filter builder untuk semua query master
 */
function buildMasterWhere(req, filters) {
    const conditions = ["T0.[Canceled] = 'N'", "T0.[ItmsGrpCod] = 101"];

    if (filters.distribusi) {
        req.input('distribusi', sql.NVarChar(100), `%${filters.distribusi}%`);
        conditions.push('T0.[U_STEM_Level1Desc] LIKE @distribusi');
    }
    if (filters.brand) {
        req.input('brand', sql.NVarChar(100), `%${filters.brand}%`);
        conditions.push('T0.[U_STEM_Level5Desc] LIKE @brand');
    }
    if (filters.channel) {
        req.input('channel', sql.NVarChar(100), `%${filters.channel}%`);
        conditions.push('T0.[U_STEM_Level6Desc] LIKE @channel');
    }
    if (filters.productType) {
        req.input('productType', sql.NVarChar(100), `%${filters.productType}%`);
        conditions.push('T0.[U_STEM_Level4Desc] LIKE @productType');
    }
    if (filters.motif) {
        req.input('motif', sql.NVarChar(100), `%${filters.motif}%`);
        conditions.push('T0.[U_STEM_Level3Desc] LIKE @motif');
    }

    return conditions.join(' AND ');
}

/**
 * Ambil daftar brand (Level5) dan channel (Level6)
 */
async function getCategories(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const where = buildMasterWhere(req, filters);

    const result = await req.query(`
    SELECT
      T0.[U_STEM_Level5Desc] AS brand,
      T0.[U_STEM_Level6Desc] AS channel,
      COUNT(T0.[ItemCode])   AS totalItem
    FROM [dbo].[OITM] T0
    WHERE ${where}
      AND T0.[U_STEM_Level5Desc] IS NOT NULL
      AND T0.[U_STEM_Level5Desc] != ''
    GROUP BY T0.[U_STEM_Level5Desc], T0.[U_STEM_Level6Desc]
    ORDER BY T0.[U_STEM_Level5Desc], T0.[U_STEM_Level6Desc]
  `);

    return result.recordset;
}

/**
 * Ambil daftar tipe produk (Level4) — Polo Shirt, T-Shirt, dll
 */
async function getProductTypes(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const where = buildMasterWhere(req, filters);

    const result = await req.query(`
    SELECT
      T0.[U_STEM_Level4Desc] AS productType,
      T0.[U_STEM_Level5Desc] AS brand,
      COUNT(T0.[ItemCode])   AS totalItem
    FROM [dbo].[OITM] T0
    WHERE ${where}
      AND T0.[U_STEM_Level4Desc] IS NOT NULL
      AND T0.[U_STEM_Level4Desc] != ''
    GROUP BY T0.[U_STEM_Level4Desc], T0.[U_STEM_Level5Desc]
    ORDER BY T0.[U_STEM_Level5Desc], T0.[U_STEM_Level4Desc]
  `);

    return result.recordset;
}

/**
 * Ambil daftar motif/pattern (Level3) — Stripe, Plain, dll
 */
async function getMotifs(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const where = buildMasterWhere(req, filters);

    const result = await req.query(`
    SELECT
      T0.[U_STEM_Level3Desc] AS motif,
      T0.[U_STEM_Level5Desc] AS brand,
      COUNT(T0.[ItemCode])   AS totalItem
    FROM [dbo].[OITM] T0
    WHERE ${where}
      AND T0.[U_STEM_Level3Desc] IS NOT NULL
      AND T0.[U_STEM_Level3Desc] != ''
    GROUP BY T0.[U_STEM_Level3Desc], T0.[U_STEM_Level5Desc]
    ORDER BY T0.[U_STEM_Level5Desc], T0.[U_STEM_Level3Desc]
  `);

    return result.recordset;
}

/**
 * Ambil daftar warna, optional filter per brand
 */
async function getColors(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const where = buildMasterWhere(req, filters);

    const result = await req.query(`
    SELECT DISTINCT
      T3.[U_CharCode] AS colorCode,
      T3.[U_Desc]     AS colorName,
      COUNT(DISTINCT T0.[ItemCode]) AS totalItem
    FROM [dbo].[OITM] T0
    INNER JOIN [@ST_VARIANT]  T1 ON T0.[ItemCode]      = T1.[U_GenericCode]
    INNER JOIN [@ST_VRNTDET]  T2 ON T1.[U_VariantCode] = T2.[U_VariantCode]
                                 AND T2.[U_CharConfigCode] = 'COLOR'
    INNER JOIN [@ST_ITMCHAR]  T3 ON T2.[U_CharCode]    = T3.[U_CharCode]
                                 AND T3.[U_ConfigCode]  = 'COLOR'
    WHERE ${where}
      AND T3.[U_Desc] IS NOT NULL
      AND T3.[U_Desc] NOT IN ('No Colour', 'Mix colour', 'Mixed collor')
    GROUP BY T3.[U_CharCode], T3.[U_Desc]
    ORDER BY T3.[U_Desc]
  `);

    return result.recordset;
}

/**
 * Ambil daftar size, optional filter per brand
 */
async function getSizes(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const where = buildMasterWhere(req, filters);

    const result = await req.query(`
    SELECT DISTINCT
      T3.[U_CharCode] AS sizeCode,
      T3.[U_Desc]     AS sizeName,
      COUNT(DISTINCT T0.[ItemCode]) AS totalItem
    FROM [dbo].[OITM] T0
    INNER JOIN [@ST_VARIANT]  T1 ON T0.[ItemCode]      = T1.[U_GenericCode]
    INNER JOIN [@ST_VRNTDET]  T2 ON T1.[U_VariantCode] = T2.[U_VariantCode]
                                 AND T2.[U_CharConfigCode] = 'SIZE'
    INNER JOIN [@ST_ITMCHAR]  T3 ON T2.[U_CharCode]    = T3.[U_CharCode]
                                 AND T3.[U_ConfigCode]  = 'SIZE'
    WHERE ${where}
      AND T3.[U_Desc] IS NOT NULL
      AND T3.[U_Desc] NOT IN ('No Size', 'Mixed Size', 'Mixed size')
    GROUP BY T3.[U_CharCode], T3.[U_Desc]
    ORDER BY T3.[U_Desc]
  `);

    return result.recordset;
}

/**
 * Ambil daftar item/produk dengan detail lengkap
 */
async function getProductList(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const where = buildMasterWhere(req, filters);

    const result = await req.query(`
    SELECT TOP 50
      T0.[ItemCode]          AS itemCode,
      T0.[ItemName]          AS itemName,
      T0.[U_STEM_Level1Desc] AS distribusi,
      T0.[U_STEM_Level3Desc] AS motif,
      T0.[U_STEM_Level4Desc] AS productType,
      T0.[U_STEM_Level5Desc] AS brand,
      T0.[U_STEM_Level6Desc] AS channel,
      T0.[OnHand]            AS onHand,
      T0.[IsCommited]        AS committed,
      (T0.[OnHand] - T0.[IsCommited]) AS available
    FROM [dbo].[OITM] T0
    WHERE ${where}
    ORDER BY T0.[U_STEM_Level5Desc], T0.[ItemCode]
  `);

    return result.recordset;
}

module.exports = { getCategories, getProductTypes, getMotifs, getColors, getSizes, getProductList };