'use strict';
const { getSalesData, getSalesSummary } = require('../repository/salesRepository');

const definition = {
    name: 'check_sales',
    description: `Cek data penjualan retail fashion dari AR Invoice SAP B1.
Bisa filter berdasarkan: tanggal, toko, customer, brand, kategori, warna, ukuran, season, status promo.
Bisa tampilkan detail transaksi atau ringkasan (summary) per berbagai dimensi.`,
    parameters: {
        type: 'object',
        properties: {
            mode: {
                type: 'string',
                enum: ['detail', 'summary'],
                description: '"detail" untuk transaksi per baris. "summary" untuk total/agregasi.',
            },
            dateFrom: {
                type: 'string',
                description: 'Tanggal mulai format YYYY-MM-DD, contoh: "2024-11-01"',
            },
            dateTo: {
                type: 'string',
                description: 'Tanggal akhir format YYYY-MM-DD, contoh: "2024-11-30"',
            },
            store: {
                type: 'string',
                description: 'Kode atau nama toko/gudang, contoh: "CM287", "CM523"',
            },
            customer: {
                type: 'string',
                description: 'Kode atau nama customer, contoh: "CK0001"',
            },
            distribusi: {
                type: 'string',
                description: 'Tipe distribusi dari U_STEM_Level1Desc. Gunakan ini HANYA jika user menyebut "Direct", "Non MD", atau "Consignment". JANGAN gunakan untuk nama brand produk.',
            },
            category: {
                type: 'string',
                description: 'Filter brand/line produk dari U_STEM_Level5Desc. Gunakan ketika user menyebut nama brand. Contoh: "Osella Men", "Osella Ladies", "Osella Kids", "Arnett". Untuk semua Osella gunakan "Osella".',
            },
            color: {
                type: 'string',
                description: 'Nama warna produk, contoh: "Green", "Navy", "Black", "Red"',
            },
            size: {
                type: 'string',
                description: 'Kode ukuran: SS=S, MM=M, LL=L, XL=XL, 2L=XXL, FS=Free Size',
            },
            season: {
                type: 'string',
                description: 'Season produk: "NORMAL 1", "CHRISTMAS", "FESTIVE", "ALL SEASON"',
            },
            status: {
                type: 'string',
                description: 'Status harga: "Normal", "Special Price", "Discount"',
            },
            groupBy: {
                type: 'string',
                enum: ['store', 'customer', 'brand', 'category', 'color', 'size', 'date', 'item'],
                description: `Kelompokkan berdasarkan dimensi (mode summary):
                            - "brand"    → per Brand/Line produk (U_STEM_Level5Desc). GUNAKAN INI jika user minta "per brand", "per line produk".
                            - "category" → per Tipe Produk/Category (U_STEM_Level4Desc): Polo Shirt, T-Shirt, Dress, dll. GUNAKAN INI jika user minta "per kategori" atau "per tipe produk".
                            - "store"    → per Toko/Gudang
                            - "customer" → per Customer
                            - "color"    → per Warna produk
                            - "size"     → per Ukuran produk
                            - "date"     → per Tanggal (harian)
                            - "item"     → per Item/Artikel (untuk top item terlaris)`,
            },
            topN: {
                type: 'number',
                description: 'Jumlah maksimal baris, default 20, maksimal 50',
            },
        },
        required: ['mode'],
    },
};

/** Potong teks jika terlalu panjang untuk dikirim ke model */
const MAX_CHARS = 8000;
function truncate(text) {
    if (text.length <= MAX_CHARS) return text;
    return text.slice(0, MAX_CHARS) + `\n\n⚠️ _Data terlalu banyak, hanya menampilkan sebagian. Gunakan filter lebih spesifik untuk hasil lengkap._`;
}

async function handler({ mode, dateFrom, dateTo, store, customer, distribusi, category, color, size, season, status, groupBy, topN = 20 }) {
    // Guard: wajib ada filter tanggal untuk check_sales
    // Tanpa filter tanggal query OINV bisa timeout
    if (!dateFrom) {
        const now = new Date();
        const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
        dateFrom = firstDay.toISOString().split('T')[0];
    }
    if (!dateTo) {
        dateTo = new Date().toISOString().split('T')[0];
    }

    const limitedTopN = Math.min(parseInt(topN) || 20, 50);
    const filters = { dateFrom, dateTo, store, customer, distribusi, category, color, size, season, status, groupBy, topN: limitedTopN };

    console.log('[check_sales] handler called — mode:', mode, '| groupBy:', groupBy);
    console.log('[check_sales] filters:', JSON.stringify(filters));

    // ── SUMMARY MODE ──────────────────────────────────────────
    if (mode === 'summary') {
        const rows = await getSalesSummary(filters);

        console.log('[check_sales] summary rows count:', rows.length);
        console.log('[check_sales] summary rows sample:', JSON.stringify(rows.slice(0, 3), null, 2));

        if (!rows.length) return 'Tidak ada data penjualan untuk filter tersebut.';

        const period = dateFrom && dateTo ? `${dateFrom} s/d ${dateTo}` : 'semua periode';
        const dimLabel = {
            store: 'Toko',
            customer: 'Customer',
            brand: 'Brand (Lvl 5)',
            category: 'Tipe Produk (Lvl 4)',
            color: 'Warna',
            size: 'Ukuran',
            date: 'Tanggal',
            item: 'Item',
        }[groupBy || 'store'];

        console.log('[check_sales] dimLabel:', dimLabel);

        const grandNett = rows.reduce((s, r) => s + (r.totalNettSales || 0), 0);
        const grandQty = rows.reduce((s, r) => s + (r.totalQty || 0), 0);
        const grandInv = rows.reduce((s, r) => s + (r.totalInvoice || 0), 0);

        const lines = rows.map((r, i) => {
            const label = r.storeName ? `${r.storeCode} - ${r.storeName}`
                : r.customerName ? `${r.customerCode} - ${r.customerName}`
                    : r.brand ? r.brand
                        : r.category ? r.category
                            : r.color ? r.color
                                : r.size ? r.size
                                    : r.itemName ? `${r.itemCode} - ${r.itemName}`
                                        : r.salesDate ? r.salesDate
                                            : '-';

            console.log(`[check_sales] row[${i}] raw:`, JSON.stringify(r));
            console.log(`[check_sales] row[${i}] label resolved:`, label);

            return (
                `${i + 1}. *${label}*\n` +
                `   Qty: ${Number(r.totalQty).toLocaleString('id-ID')} | Invoice: ${r.totalInvoice}\n` +
                `   Nett Sales: Rp ${Number(r.totalNettSales).toLocaleString('id-ID')}`
            );
        });

        const result =
            `📊 *Ringkasan Penjualan per ${dimLabel}* (${period})\n\n` +
            lines.join('\n\n') +
            `\n\n━━━━━━━━━━━━━━━━━━\n` +
            `*GRAND TOTAL*\n` +
            `Qty: ${Number(grandQty).toLocaleString('id-ID')} | Invoice: ${grandInv}\n` +
            `Nett Sales: Rp ${Number(grandNett).toLocaleString('id-ID')}`;

        console.log('[check_sales] result preview:', result.slice(0, 300));

        return truncate(result);
    }

    // ── DETAIL MODE ───────────────────────────────────────────
    const rows = await getSalesData(filters);

    console.log('[check_sales] detail rows count:', rows.length);
    console.log('[check_sales] detail rows sample:', JSON.stringify(rows.slice(0, 2), null, 2));

    if (!rows.length) return 'Tidak ada data penjualan untuk filter tersebut.';

    const lines = rows.map((r, i) =>
        `${i + 1}. *#${r.docNum}* | ${r.docDate ? new Date(r.docDate).toLocaleDateString('id-ID') : '-'}\n` +
        `   Toko: ${r.storeCode} - ${r.storeName}\n` +
        `   Item: ${r.itemCode} | ${r.itemName}\n` +
        `   Warna: ${r.color || '-'} | Size: ${r.size || '-'}\n` +
        `   Qty: ${r.qty} | Nett: Rp ${Number(r.nettSales || 0).toLocaleString('id-ID')}`
    );

    const totalNett = rows.reduce((s, r) => s + (r.nettSales || 0), 0);

    const result =
        `🧾 *Detail Penjualan* (${rows.length} transaksi)\n\n` +
        lines.join('\n\n') +
        `\n\n━━━━━━━━━━━━━━━━━━\n` +
        `Total Nett Sales: Rp ${Number(totalNett).toLocaleString('id-ID')}`;

    return truncate(result);
}

// ── DATA TERAKHIR TERJUAL (LAST SOLD) ──────────────────────

const lastSoldDefinition = {
    name: 'check_last_sold',
    description: 'Cek kapan terakhir kali suatu SKU/Item terjual secara detail (Last Sold).',
    parameters: {
        type: 'object',
        properties: {
            itemCode: {
                type: 'string',
                description: 'Kode item/SKU produk, contoh: "OBM12345"',
            },
            store: {
                type: 'string',
                description: 'Opsional: Kode atau nama toko untuk cek spesifik di satu lokasi.',
            },
        },
        required: ['itemCode'],
    },
};

async function lastSoldHandler({ itemCode, store }) {
    console.log('[check_last_sold] checking last sold for:', itemCode, 'at store:', store);

    // Gunakan getSalesData tapi batasi hanya 1 baris terbaru
    const filters = {
        itemCode,
        store,
        topN: 1,
        // Cari dari awal sejarah transaksi untuk memastikan ketemu kapan terakhir lakunya
        dateFrom: '2000-01-01',
        sortOrder: 'DESC'
    };

    const rows = await getSalesData(filters);

    if (!rows.length) {
        return `Belum ada data penjualan untuk item *${itemCode}* ${store ? `di toko ${store}` : ''}.`;
    }

    const r = rows[0];
    const result =
        `🕒 *Penjualan Terakhir (Last Sold)*\n\n` +
        `Item: *${r.itemCode} - ${r.itemName}*\n` +
        `Tanggal: ${r.docDate ? new Date(r.docDate).toLocaleDateString('id-ID') : '-'}\n` +
        `Toko: ${r.storeCode} - ${r.storeName}\n` +
        `No. Invoice: #${r.docNum}\n` +
        `Pelanggan: ${r.customerName || '-'}\n` +
        `Qty: ${r.qty} | Nett: Rp ${Number(r.nettSales || 0).toLocaleString('id-ID')}\n\n` +
        `_Barang ini terakhir kali keluar ${store ? 'di toko tersebut' : 'secara global'} pada tanggal di atas._`;

    return result;
}

module.exports = {
    definition,
    handler,
    lastSoldDefinition,
    lastSoldHandler
};