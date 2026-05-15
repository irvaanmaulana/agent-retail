'use strict';
const { getPool, sql } = require('../config/db');

/**
 * Helper: bangun WHERE clause secara dinamis
 */
function buildWhere(req, filters) {
    const { dateFrom, dateTo, store, customer, distribusi, category, itemCode } = filters;
    const conditions = [
        "T0.[CANCELED] = 'N'",
        "T2.[ItmsGrpCod] = 101",  // hanya Finish Goods
    ];

    // WAJIB ada filter tanggal untuk performa — default 1 bulan terakhir
    if (dateFrom) {
        req.input('dateFrom', sql.Date, new Date(dateFrom));
        conditions.push('T0.[DocDate] >= @dateFrom');
    } else {
        const defaultFrom = new Date();
        defaultFrom.setMonth(defaultFrom.getMonth() - 1);
        req.input('dateFrom', sql.Date, defaultFrom);
        conditions.push('T0.[DocDate] >= @dateFrom');
    }

    if (dateTo) {
        req.input('dateTo', sql.Date, new Date(dateTo));
        conditions.push('T0.[DocDate] <= @dateTo');
    }

    // Filter spesifik Item Code (Tambahan untuk fungsi Last Sold)
    if (itemCode) {
        req.input('itemCode', sql.NVarChar(50), itemCode);
        conditions.push('T1.[ItemCode] = @itemCode');
    }

    if (store) {
        req.input('store', sql.NVarChar(50), `%${store}%`);
        conditions.push('T1.[WhsCode] LIKE @store');
    }

    if (customer) {
        req.input('customer', sql.NVarChar(100), `%${customer}%`);
        conditions.push('(T0.[CardCode] LIKE @customer OR T0.[CardName] LIKE @customer)');
    }

    if (distribusi) {
        req.input('distribusi', sql.NVarChar(100), `%${distribusi}%`);
        conditions.push('T2.[U_STEM_Level1Desc] LIKE @distribusi');
    }

    if (category) {
        req.input('category', sql.NVarChar(100), `%${category}%`);
        conditions.push('T2.[U_STEM_Level5Desc] LIKE @category');
    }

    const whereClause = conditions.join(' AND ');
    console.log('[buildWhere] filters in:', JSON.stringify(filters));
    console.log('[buildWhere] WHERE clause:', whereClause);

    return whereClause;
}

/**
 * Ambil mapping variant tanpa temp table.
 * Gunakan batching + IN clause dengan max 100 item per batch.
 */
async function getVariantMap(itemCodes) {
    if (!itemCodes || !itemCodes.length) return {};

    const pool = await getPool();
    const escape = s => (s || '').replace(/'/g, "''");
    const BATCH = 100;
    const allRows = [];

    for (let i = 0; i < itemCodes.length; i += BATCH) {
        const chunk = itemCodes.slice(i, i + BATCH);
        const inClause = chunk.map(c => `'${escape(c)}'`).join(',');

        const req = pool.request();
        const result = await req.query(`
            SELECT
                V.[U_VariantCode]                                                                   AS variantCode,
                MAX(CASE WHEN VD.[U_CharConfigCode] = 'COLOR'     THEN IC.[U_Desc] END) AS color,
                MAX(CASE WHEN VD.[U_CharConfigCode] = 'SIZE'      THEN IC.[U_Desc] END) AS size,
                MAX(CASE WHEN VD.[U_CharConfigCode] = 'SEASON'    THEN IC.[U_Desc] END) AS season,
                MAX(CASE WHEN VD.[U_CharConfigCode] = 'STATUS'    THEN IC.[U_Desc] END) AS priceStatus,
                MAX(CASE WHEN VD.[U_CharConfigCode] = 'YEAR'      THEN IC.[U_Desc] END) AS year,
                MAX(CASE WHEN VD.[U_CharConfigCode] = 'COMMODITY' THEN IC.[U_Desc] END) AS commodity
            FROM [@ST_VARIANT]  V
            INNER JOIN [@ST_VRNTDET]  VD ON V.[U_VariantCode] = VD.[U_VariantCode]
            INNER JOIN [@ST_ITMCHAR]  IC ON VD.[U_CharCode]   = IC.[U_CharCode]
                                         AND VD.[U_CharConfigCode] = IC.[U_ConfigCode]
            WHERE V.[U_VariantCode] IN (${inClause})
            GROUP BY V.[U_VariantCode]
        `);

        allRows.push(...result.recordset);
    }

    return Object.fromEntries(allRows.map(r => [r.variantCode, r]));
}

/**
 * Filter variant di sisi aplikasi setelah data diambil
 */
function applyVariantFilter(rows, variantMap, filters) {
    const { color, size, season, status } = filters;
    return rows.filter(r => {
        const v = variantMap[r.itemCode] || {};
        if (color && !(v.color || '').toLowerCase().includes(color.toLowerCase())) return false;
        if (size && !(v.size || '').toLowerCase().includes(size.toLowerCase())) return false;
        if (season && !(v.season || '').toLowerCase().includes(season.toLowerCase())) return false;
        if (status && !(v.priceStatus || '').toLowerCase().includes(status.toLowerCase())) return false;
        return true;
    });
}

/**
 * Detail transaksi penjualan dari OINV + INV1
 */
async function getSalesData(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const topN = parseInt(filters.topN || 50, 10);
    const where = buildWhere(req, filters);

    console.log('[getSalesData] topN:', topN);

    const result = await req.query(`
        SELECT TOP ${topN}
            T0.[DocNum]            AS docNum,
            T0.[DocDate]           AS docDate,
            T0.[CardCode]          AS customerCode,
            T0.[CardName]          AS customerName,
            T0.[DocStatus]         AS docStatus,
            T0.[U_ST_Ref]          AS posRef,
            T0.[U_STEM_CreateBy]   AS createdBy,
            T1.[WhsCode]           AS storeCode,
            T3.[WhsName]           AS storeName,
            T1.[ItemCode]          AS itemCode,
            T2.[ItemName]          AS itemName,
            T2.[U_STEM_Level1Desc] AS distribusi,
            T2.[U_STEM_Level5Desc] AS brand,
            T2.[U_STEM_Level4Desc] AS tipeProduct,
            T1.[Quantity]          AS qty,
            T1.[Price]             AS price,
            T1.[U_STEM_RPrice]     AS retailPrice,
            T1.[U_STEM_SPrice]     AS sellingPrice,
            T1.[DiscPrcnt]         AS discPct,
            T1.[U_DiscSKD]         AS discSKD,
            T1.[LineTotal]         AS nettSales,
            T0.[DocTotal]          AS docTotal,
            T0.[VatSum]            AS vatAmount,
            T0.[DiscSum]           AS discAmount
        FROM [dbo].[OINV] T0 WITH (NOLOCK)
        INNER JOIN [dbo].[INV1] T1 WITH (NOLOCK) ON T0.[DocEntry] = T1.[DocEntry]
        INNER JOIN [dbo].[OITM] T2 WITH (NOLOCK) ON T1.[ItemCode]  = T2.[ItemCode]
        INNER JOIN [dbo].[OWHS] T3 WITH (NOLOCK) ON T1.[WhsCode]   = T3.[WhsCode]
        WHERE ${where}
        ORDER BY T0.[DocDate] DESC, T0.[DocNum] DESC
    `);

    let rows = result.recordset;
    console.log('[getSalesData] raw rows count:', rows.length);

    if (!rows.length) return [];

    const uniqueItems = [...new Set(rows.map(r => r.itemCode))];
    const variantMap = await getVariantMap(uniqueItems);

    rows = rows.map(r => ({ ...r, ...(variantMap[r.itemCode] || {}) }));
    rows = applyVariantFilter(rows, variantMap, filters);

    console.log('[getSalesData] final rows count after variant filter:', rows.length);

    return rows;
}

/**
 * Summary penjualan dengan groupBy
 */
async function getSalesSummary(filters = {}) {
    const pool = await getPool();
    const req = pool.request();
    const where = buildWhere(req, filters);

    console.log('[getSalesSummary] groupBy received:', filters.groupBy);

    const groupMap = {
        store: { select: `T1.[WhsCode] AS storeCode, T3.[WhsName] AS storeName`, group: `T1.[WhsCode], T3.[WhsName]` },
        customer: { select: `T0.[CardCode] AS customerCode, T0.[CardName] AS customerName`, group: `T0.[CardCode], T0.[CardName]` },
        brand: { select: `T2.[U_STEM_Level5Desc] AS brand`, group: `T2.[U_STEM_Level5Desc]` },
        category: { select: `T2.[U_STEM_Level4Desc] AS category`, group: `T2.[U_STEM_Level4Desc]` },
        date: { select: `CONVERT(VARCHAR(10), T0.[DocDate], 120) AS salesDate`, group: `CONVERT(VARCHAR(10), T0.[DocDate], 120)` },
        item: { select: `T1.[ItemCode] AS itemCode, T2.[ItemName] AS itemName`, group: `T1.[ItemCode], T2.[ItemName]` },
        color: null,
        size: null,
    };

    const isVariantGroup = filters.groupBy === 'color' || filters.groupBy === 'size';
    const g = isVariantGroup ? null : (groupMap[filters.groupBy] || groupMap.store);

    console.log('[getSalesSummary] resolved groupMap key:', filters.groupBy, '→', JSON.stringify(g));

    let rows = [];

    if (!isVariantGroup) {
        // ── QUERY UTAMA untuk groupBy non-variant ──────────────
        const result = await req.query(`
            SELECT
                ${g.select},
                SUM(T1.[Quantity])            AS totalQty,
                SUM(T1.[LineTotal])           AS totalNettSales,
                SUM(T0.[VatSum])              AS totalVat,
                SUM(T0.[DiscSum])             AS totalDisc,
                COUNT(DISTINCT T0.[DocNum])   AS totalInvoice,
                COUNT(DISTINCT T0.[CardCode]) AS totalCustomer
            FROM [dbo].[OINV] T0 WITH (NOLOCK)
            INNER JOIN [dbo].[INV1] T1 WITH (NOLOCK) ON T0.[DocEntry] = T1.[DocEntry]
            INNER JOIN [dbo].[OITM] T2 WITH (NOLOCK) ON T1.[ItemCode]  = T2.[ItemCode]
            INNER JOIN [dbo].[OWHS] T3 WITH (NOLOCK) ON T1.[WhsCode]   = T3.[WhsCode]
            WHERE ${where}
            GROUP BY ${g.group}
            ORDER BY totalNettSales DESC
        `);

        rows = result.recordset;
        console.log('[getSalesSummary] raw rows count:', rows.length);

    } else {
        // ── QUERY untuk groupBy color/size — group di aplikasi ──
        const detailReq = pool.request();
        const detailWhere = buildWhere(detailReq, filters);
        const detailResult = await detailReq.query(`
            SELECT DISTINCT T1.[ItemCode]
            FROM [dbo].[OINV] T0
            INNER JOIN [dbo].[INV1] T1 ON T0.[DocEntry] = T1.[DocEntry]
            INNER JOIN [dbo].[OITM] T2 ON T1.[ItemCode]  = T2.[ItemCode]
            INNER JOIN [dbo].[OWHS] T3 ON T1.[WhsCode]   = T3.[WhsCode]
            WHERE ${detailWhere}
        `);

        const uniqueItems = detailResult.recordset.map(r => r.ItemCode);
        console.log('[getSalesSummary] variant groupBy — uniqueItems count:', uniqueItems.length);

        const variantMap = await getVariantMap(uniqueItems);

        const salesReq = pool.request();
        const salesWhere = buildWhere(salesReq, filters);
        const salesResult = await salesReq.query(`
            SELECT
                T1.[ItemCode] AS itemCode,
                SUM(T1.[Quantity])            AS totalQty,
                SUM(T1.[LineTotal])           AS totalNettSales,
                SUM(T0.[VatSum])              AS totalVat,
                SUM(T0.[DiscSum])             AS totalDisc,
                COUNT(DISTINCT T0.[DocNum])   AS totalInvoice
            FROM [dbo].[OINV] T0
            INNER JOIN [dbo].[INV1] T1 ON T0.[DocEntry] = T1.[DocEntry]
            INNER JOIN [dbo].[OITM] T2 ON T1.[ItemCode]  = T2.[ItemCode]
            INNER JOIN [dbo].[OWHS] T3 ON T1.[WhsCode]   = T3.[WhsCode]
            WHERE ${salesWhere}
            GROUP BY T1.[ItemCode]
        `);

        const grouped = {};
        for (const r of salesResult.recordset) {
            const v = variantMap[r.itemCode] || {};
            const key = filters.groupBy === 'color' ? (v.color || 'Unknown') : (v.size || 'Unknown');
            if (!grouped[key]) {
                grouped[key] = {
                    [filters.groupBy]: key,
                    totalQty: 0,
                    totalNettSales: 0,
                    totalVat: 0,
                    totalDisc: 0,
                    totalInvoice: 0,
                };
            }
            grouped[key].totalQty += r.totalQty || 0;
            grouped[key].totalNettSales += r.totalNettSales || 0;
            grouped[key].totalVat += r.totalVat || 0;
            grouped[key].totalDisc += r.totalDisc || 0;
            grouped[key].totalInvoice += r.totalInvoice || 0;
        }

        rows = Object.values(grouped).sort((a, b) => b.totalNettSales - a.totalNettSales);
        console.log('[getSalesSummary] variant grouped rows count:', rows.length);
    }

    return rows;
}

module.exports = { getSalesData, getSalesSummary };