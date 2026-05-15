'use strict';
const { getStockByBrand, getStockByBrandPerStore, getStockByProductType, getStockByStore, getStockByItem } = require('../repository/stockSummaryRepository');

const definition = {
    name: 'check_stock_summary',
    description: `Cek ringkasan/summary stok produk fashion dari SAP B1.
Bisa agregasi stok berdasarkan: brand, tipe produk, toko, atau item terbanyak.
Gunakan function ini ketika user bertanya:
- "total stok per brand di toko X"
- "stok Osella Men di CM555 berapa?"
- "summary stok toko CM287"
- "tipe produk apa yang stoknya paling banyak?"
- "top item stok terbanyak di toko X"`,
    parameters: {
        type: 'object',
        properties: {
            groupBy: {
                type: 'string',
                enum: ['brand', 'productType', 'store', 'item'],
                description: [
                    '"brand"       → total stok per brand per toko',
                    '"productType" → total stok per tipe produk (Polo Shirt, T-Shirt, dll)',
                    '"store"       → total stok per toko/gudang',
                    '"item"        → top item dengan stok terbanyak',
                ].join('\n'),
            },
            whsCode: {
                type: 'string',
                description: 'Filter kode toko/gudang. Contoh: "CM555", "CM287"',
            },
            brand: {
                type: 'string',
                description: 'Filter brand dari U_STEM_Level5Desc. Contoh: "Osella Men", "Osella Kids", "Arnett"',
            },
            productType: {
                type: 'string',
                description: 'Filter tipe produk. Contoh: "Polo Shirt", "T-Shirt", "Bottom", "Dress"',
            },
            motif: {
                type: 'string',
                description: 'Filter motif produk. Contoh: "Stripe", "Plain"',
            },
            topN: {
                type: 'number',
                description: 'Jumlah baris maksimal untuk groupBy item. Default 20',
            },
        },
        required: ['groupBy'],
    },
};

const MAX_CHARS = 6000;
function truncate(text) {
    return text.length > MAX_CHARS
        ? text.slice(0, MAX_CHARS) + '\n\n⚠️ _Data terpotong. Gunakan filter lebih spesifik._'
        : text;
}

function fmtNum(n) {
    return Number(n || 0).toLocaleString('id-ID');
}

async function handler({ groupBy, whsCode, brand, productType, motif, topN = 20 }) {
    const filters = { whsCode, brand, productType, motif, topN };
    const storeLabel = whsCode ? ` di ${whsCode}` : '';
    const brandLabel = brand ? ` [${brand}]` : '';

    // Guard: groupBy store/brand tanpa whsCode bisa sangat lambat
    if (!whsCode && (groupBy === 'store' || groupBy === 'brand') && !brand) {
        return '⚠️ Mohon sertakan kode toko (contoh: CM555) agar hasil lebih cepat. Toko mana yang ingin dicek?';
    }

    switch (groupBy) {

        // ── PER BRAND ────────────────────────────────────────────
        case 'brand': {
            // Jika ada whsCode → pakai query per-store yang lebih ringan
            const rows = filters.whsCode
                ? await getStockByBrandPerStore(filters)
                : await getStockByBrand(filters);
            if (!rows.length) return `Tidak ada data stok${storeLabel}${brandLabel}.`;

            // Group by brand jika multi-toko
            const grouped = {};
            for (const r of rows) {
                if (!grouped[r.brand]) grouped[r.brand] = { stores: [], total: 0, totalAvail: 0, totalSKU: 0 };
                grouped[r.brand].stores.push(
                    `  • ${r.whsCode} - ${r.whsName}: ${fmtNum(r.totalAvailable)} avail / ${fmtNum(r.totalOnHand)} on hand (${fmtNum(r.totalSKU)} SKU)`
                );
                grouped[r.brand].total += Number(r.totalOnHand || 0);
                grouped[r.brand].totalAvail += Number(r.totalAvailable || 0);
                grouped[r.brand].totalSKU += Number(r.totalSKU || 0);
            }

            const lines = Object.entries(grouped).map(([b, d]) =>
                `🏷️ *${b}*\n` +
                `   Total: ${fmtNum(d.totalAvail)} avail / ${fmtNum(d.total)} on hand | ${fmtNum(d.totalSKU)} SKU\n` +
                d.stores.join('\n')
            );

            const grandTotal = rows.reduce((s, r) => s + Number(r.totalOnHand || 0), 0);
            const grandAvailable = rows.reduce((s, r) => s + Number(r.totalAvailable || 0), 0);

            return truncate(
                `📦 *Stok per Brand${storeLabel}*\n\n` +
                lines.join('\n\n') +
                `\n\n━━━━━━━━━━━━━━━━━━\n` +
                `*GRAND TOTAL*\n` +
                `On Hand: ${fmtNum(grandTotal)} | Available: ${fmtNum(grandAvailable)}`
            );
        }

        // ── PER TIPE PRODUK ──────────────────────────────────────
        case 'productType': {
            const rows = await getStockByProductType(filters);
            if (!rows.length) return `Tidak ada data stok tipe produk${storeLabel}${brandLabel}.`;

            // Group by productType
            const grouped = {};
            for (const r of rows) {
                const key = r.productType || 'N/A';
                if (!grouped[key]) grouped[key] = { brands: [], totalOnHand: 0, totalAvail: 0 };
                grouped[key].brands.push(`${r.brand}: ${fmtNum(r.totalAvailable)}`);
                grouped[key].totalOnHand += Number(r.totalOnHand || 0);
                grouped[key].totalAvail += Number(r.totalAvailable || 0);
            }

            const lines = Object.entries(grouped)
                .sort((a, b) => b[1].totalOnHand - a[1].totalOnHand)
                .map(([type, d]) =>
                    `👕 *${type}*\n` +
                    `   Total: ${fmtNum(d.totalAvail)} avail / ${fmtNum(d.totalOnHand)} on hand\n` +
                    `   ${d.brands.join(' | ')}`
                );

            return truncate(
                `📦 *Stok per Tipe Produk${storeLabel}${brandLabel}*\n\n` +
                lines.join('\n\n')
            );
        }

        // ── PER TOKO ─────────────────────────────────────────────
        case 'store': {
            const rows = await getStockByStore(filters);
            if (!rows.length) return `Tidak ada data stok toko${brandLabel}.`;

            const lines = rows.map((r, i) =>
                `${i + 1}. *${r.whsCode}* - ${r.whsName}\n` +
                `   On Hand: ${fmtNum(r.totalOnHand)} | Available: ${fmtNum(r.totalAvailable)}\n` +
                `   SKU: ${fmtNum(r.totalSKU)} | Brand: ${fmtNum(r.totalBrand)}`
            );

            const grandTotal = rows.reduce((s, r) => s + Number(r.totalOnHand || 0), 0);

            return truncate(
                `🏪 *Stok per Toko${brandLabel}*\n\n` +
                lines.join('\n\n') +
                `\n\n━━━━━━━━━━━━━━━━━━\n` +
                `*GRAND TOTAL: ${fmtNum(grandTotal)} pcs*`
            );
        }

        // ── TOP ITEM ─────────────────────────────────────────────
        case 'item': {
            const rows = await getStockByItem(filters);
            if (!rows.length) return `Tidak ada data item${storeLabel}${brandLabel}.`;

            const lines = rows.map((r, i) =>
                `${i + 1}. *[${r.itemCode}]* ${r.itemName}\n` +
                `   ${r.brand} | ${r.productType || '-'} | ${r.whsCode}\n` +
                `   On Hand: ${fmtNum(r.onHand)} | Available: ${fmtNum(r.available)}`
            );

            return truncate(
                `📦 *Top Item Stok Terbanyak${storeLabel}${brandLabel}*\n\n` +
                lines.join('\n\n')
            );
        }

        default:
            return 'groupBy tidak dikenali. Gunakan: brand, productType, store, atau item.';
    }
}

module.exports = { definition, handler };