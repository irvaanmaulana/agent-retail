'use strict';
const { getPool, sql } = require('../config/db');

const definition = {
    name: 'check_article',
    description: `Cek detail lengkap satu artikel/item produk fashion dari SAP B1.
Menampilkan: info produk, semua variant (warna + ukuran), dan stok per variant per gudang.
Gunakan function ini ketika user bertanya tentang:
- "warna artikel X apa saja?"
- "size item X apa saja?"
- "stok variant artikel X?"
- "detail produk kode X"
- "artikel X ada warna apa dan ukuran apa?"`,
    parameters: {
        type: 'object',
        properties: {
            itemCode: {
                type: 'string',
                description: 'Kode artikel/item. Bisa generic code atau variant code. Contoh: "323Y66014412", "323Y6601", "10206001"',
            },
            whsCode: {
                type: 'string',
                description: 'Filter gudang/toko tertentu. Opsional. Contoh: "CM287"',
            },
        },
        required: ['itemCode'],
    },
};

async function handler({ itemCode, whsCode }) {
    const pool = await getPool();
    const code = (itemCode || '').trim();

    // ── STEP 1: Resolve generic code ──────────────────────────
    // Input bisa berupa generic code atau variant code
    // Cari di @ST_VARIANT untuk tahu mana yang mana

    let genericCode = null;
    let itemInfo = null;

    // Coba sebagai generic code dulu (ada di @ST_VARIANT.U_GenericCode)
    const chkGenReq = pool.request();
    chkGenReq.input('code', sql.NVarChar(50), code);
    const chkGenRes = await chkGenReq.query(`
    SELECT TOP 1 U_GenericCode FROM [@ST_VARIANT] WHERE U_GenericCode = @code
  `);

    if (chkGenRes.recordset.length) {
        genericCode = code;
    } else {
        // Coba sebagai variant code
        const chkVarReq = pool.request();
        chkVarReq.input('code', sql.NVarChar(50), code);
        const chkVarRes = await chkVarReq.query(`
      SELECT TOP 1 U_GenericCode FROM [@ST_VARIANT] WHERE U_VariantCode = @code
    `);
        if (chkVarRes.recordset.length) {
            genericCode = chkVarRes.recordset[0].U_GenericCode;
        }
    }

    if (!genericCode) {
        // Fallback: cari langsung di OITM dengan LIKE
        const likeReq = pool.request();
        likeReq.input('code', sql.NVarChar(50), `%${code}%`);
        const likeRes = await likeReq.query(`
      SELECT TOP 1 ItemCode FROM OITM WHERE ItemCode LIKE @code AND Canceled = 'N'
    `);
        if (!likeRes.recordset.length) {
            return `Artikel dengan kode "${code}" tidak ditemukan di sistem SAP.`;
        }
        genericCode = likeRes.recordset[0].ItemCode;
    }

    // ── STEP 2: Ambil info item dari OITM ─────────────────────
    const infoReq = pool.request();
    infoReq.input('genericCode', sql.NVarChar(50), genericCode);
    const infoRes = await infoReq.query(`
    SELECT
      T0.[ItemCode]          AS itemCode,
      T0.[ItemName]          AS itemName,
      T0.[U_STEM_Level1Desc] AS distribusi,
      T0.[U_STEM_Level3Desc] AS motif,
      T0.[U_STEM_Level4Desc] AS productType,
      T0.[U_STEM_Level5Desc] AS brand,
      T0.[U_STEM_Level6Desc] AS channel,
      T0.[OnHand]            AS totalOnHand,
      T0.[IsCommited]        AS totalCommitted
    FROM [dbo].[OITM] T0
    WHERE T0.[ItemCode] = @genericCode
  `);

    itemInfo = infoRes.recordset.length ? infoRes.recordset[0] : {
        itemCode: genericCode, itemName: code,
        distribusi: '-', motif: '-', productType: '-', brand: '-', channel: '-',
        totalOnHand: 0, totalCommitted: 0,
    };

    // ── STEP 3: Ambil semua variant + karakteristik ────────────
    const varReq = pool.request();
    varReq.input('genericCode', sql.NVarChar(50), genericCode);
    const varRes = await varReq.query(`
    SELECT
      V.[U_VariantCode]                                                        AS variantCode,
      MAX(CASE WHEN VD.[U_CharConfigCode] = 'COLOR'  THEN IC.[U_Desc] END)    AS color,
      MAX(CASE WHEN VD.[U_CharConfigCode] = 'SIZE'   THEN IC.[U_Desc] END)    AS size,
      MAX(CASE WHEN VD.[U_CharConfigCode] = 'SEASON' THEN IC.[U_Desc] END)    AS season,
      MAX(CASE WHEN VD.[U_CharConfigCode] = 'STATUS' THEN IC.[U_Desc] END)    AS priceStatus,
      MAX(CASE WHEN VD.[U_CharConfigCode] = 'YEAR'   THEN IC.[U_Desc] END)    AS year
    FROM [@ST_VARIANT]  V
    INNER JOIN [@ST_VRNTDET]  VD ON V.[U_VariantCode] = VD.[U_VariantCode]
    INNER JOIN [@ST_ITMCHAR]  IC ON VD.[U_CharCode]   = IC.[U_CharCode]
                                 AND VD.[U_CharConfigCode] = IC.[U_ConfigCode]
    WHERE V.[U_GenericCode] = @genericCode
    GROUP BY V.[U_VariantCode]
    ORDER BY color, size
  `);

    const variants = varRes.recordset;

    // ── STEP 4: Ambil stok per variant ────────────────────────
    const stockReq = pool.request();
    stockReq.input('genericCode', sql.NVarChar(50), genericCode);
    let stockQuery = `
    SELECT
      W.[ItemCode]                    AS variantCode,
      W.[WhsCode]                     AS whsCode,
      H.[WhsName]                     AS whsName,
      W.[OnHand]                      AS onHand,
      W.[IsCommited]                  AS committed,
      (W.[OnHand] - W.[IsCommited])   AS available
    FROM [dbo].[OITW] W
    INNER JOIN [dbo].[OWHS]    H ON W.[WhsCode]   = H.[WhsCode]
    INNER JOIN [@ST_VARIANT]   V ON W.[ItemCode]   = V.[U_VariantCode]
    WHERE V.[U_GenericCode] = @genericCode
      AND W.[OnHand] > 0
  `;
    if (whsCode) {
        stockReq.input('whsCode', sql.NVarChar(20), whsCode);
        stockQuery += ' AND W.[WhsCode] = @whsCode';
    }
    stockQuery += ' ORDER BY W.[ItemCode], W.[WhsCode]';

    const stockRes = await stockReq.query(stockQuery);
    const stockMap = {};
    for (const s of stockRes.recordset) {
        if (!stockMap[s.variantCode]) stockMap[s.variantCode] = [];
        stockMap[s.variantCode].push(s);
    }

    // ── STEP 5: Format output ──────────────────────────────────
    const header =
        `🏷️ *Detail Artikel: ${itemInfo.itemCode}*\n` +
        `*${itemInfo.itemName}*\n` +
        `Brand: ${itemInfo.brand} | Tipe: ${itemInfo.productType || '-'} | Motif: ${itemInfo.motif || '-'}\n` +
        `Channel: ${itemInfo.channel} | Distribusi: ${itemInfo.distribusi}\n` +
        `Total On Hand: ${Number(itemInfo.totalOnHand).toLocaleString('id-ID')} pcs\n`;

    if (!variants.length) {
        return header + '\n_Tidak ada data variant ditemukan untuk artikel ini._';
    }

    // Group by warna
    const colorGroups = {};
    for (const v of variants) {
        const key = v.color || 'Unknown';
        if (!colorGroups[key]) colorGroups[key] = [];
        colorGroups[key].push(v);
    }

    const colorLines = Object.entries(colorGroups).map(([color, vList]) => {
        const sizeLines = vList.map(v => {
            const stocks = stockMap[v.variantCode] || [];
            const stockStr = stocks.length
                ? stocks.map(s => `${s.whsCode}:${Number(s.available).toLocaleString('id-ID')}`).join(', ')
                : 'kosong';
            return `    • ${v.size || 'N/A'} — Stok: ${stockStr}`;
        });
        return `🎨 *${color}*\n${sizeLines.join('\n')}`;
    });

    const distinctColors = [...new Set(variants.map(v => v.color).filter(Boolean))];
    const distinctSizes = [...new Set(variants.map(v => v.size).filter(Boolean))];

    const summary =
        `\n📊 *Ringkasan*\n` +
        `Warna (${distinctColors.length}): ${distinctColors.join(', ')}\n` +
        `Ukuran (${distinctSizes.length}): ${distinctSizes.join(', ')}`;

    const result = header + '\n' + colorLines.join('\n\n') + summary;

    const MAX = 6000;
    return result.length > MAX
        ? result.slice(0, MAX) + '\n\n⚠️ _Data terpotong. Gunakan filter whsCode untuk hasil lebih spesifik._'
        : result;
}

module.exports = { definition, handler };