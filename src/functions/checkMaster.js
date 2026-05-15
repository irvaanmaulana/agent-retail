'use strict';
const { getCategories, getProductTypes, getMotifs, getColors, getSizes, getProductList } = require('../repository/masterRepository');

const definition = {
    name: 'check_master',
    description: `Ambil informasi master data produk fashion dari SAP B1.
Gunakan function ini ketika user bertanya tentang:
- Brand/line produk apa saja yang ada
- Channel toko (Anchor, Hero, Halo)
- Tipe produk (Polo Shirt, T-Shirt, Dress, dll)
- Motif/pattern produk (Stripe, Plain, dll)
- Warna yang tersedia
- Ukuran yang tersedia
- Daftar produk/item`,
    parameters: {
        type: 'object',
        properties: {
            type: {
                type: 'string',
                enum: ['brand', 'productType', 'motif', 'color', 'size', 'product'],
                description: [
                    '"brand"       → daftar brand/line & channel toko',
                    '"productType" → daftar tipe produk (Polo Shirt, T-Shirt, Dress)',
                    '"motif"       → daftar motif/pattern (Stripe, Plain, Print)',
                    '"color"       → daftar warna yang tersedia',
                    '"size"        → daftar ukuran yang tersedia',
                    '"product"     → daftar item/produk detail',
                ].join('\n'),
            },
            brand: {
                type: 'string',
                description: 'Filter brand dari U_STEM_Level5Desc. Contoh: "Osella Men", "Osella Ladies", "Osella Kids", "Arnett"',
            },
            channel: {
                type: 'string',
                description: 'Filter channel toko dari U_STEM_Level6Desc. Contoh: "Anchor", "Hero", "Halo", "Export"',
            },
            productType: {
                type: 'string',
                description: 'Filter tipe produk dari U_STEM_Level4Desc. Contoh: "Polo Shirt", "T-Shirt", "Dress"',
            },
            motif: {
                type: 'string',
                description: 'Filter motif dari U_STEM_Level3Desc. Contoh: "Stripe", "Plain", "Print"',
            },
        },
        required: ['type'],
    },
};

const MAX_CHARS = 6000;
function truncate(text) {
    if (text.length <= MAX_CHARS) return text;
    return text.slice(0, MAX_CHARS) + '\n\n⚠️ _Data terlalu banyak, gunakan filter lebih spesifik._';
}

async function handler({ type, brand, channel, productType, motif }) {
    const filters = { brand, channel, productType, motif };

    switch (type) {

        // ── BRAND & CHANNEL ──────────────────────────────────────
        case 'brand': {
            const rows = await getCategories(filters);
            if (!rows.length) return 'Tidak ada data brand ditemukan.';

            const grouped = {};
            for (const r of rows) {
                if (!grouped[r.brand]) grouped[r.brand] = { channels: [], totalItem: 0 };
                grouped[r.brand].channels.push(`${r.channel} (${Number(r.totalItem).toLocaleString('id-ID')})`);
                grouped[r.brand].totalItem += Number(r.totalItem);
            }

            const lines = Object.entries(grouped).map(([b, d]) =>
                `• *${b}* — Total: ${Number(d.totalItem).toLocaleString('id-ID')} item\n` +
                `  Channel: ${d.channels.join(' | ')}`
            );

            return truncate(`🏷️ *Daftar Brand & Channel*\n\n${lines.join('\n\n')}`);
        }

        // ── TIPE PRODUK ──────────────────────────────────────────
        case 'productType': {
            const rows = await getProductTypes(filters);
            if (!rows.length) return 'Tidak ada data tipe produk ditemukan.';

            const grouped = {};
            for (const r of rows) {
                if (!grouped[r.brand]) grouped[r.brand] = [];
                grouped[r.brand].push(`${r.productType} (${Number(r.totalItem).toLocaleString('id-ID')})`);
            }

            const lines = Object.entries(grouped).map(([b, types]) =>
                `*${b}:*\n${types.join(', ')}`
            );

            const header = brand ? `*Tipe Produk "${brand}"*` : '*Semua Tipe Produk*';
            return truncate(`👕 ${header}\n\n${lines.join('\n\n')}`);
        }

        // ── MOTIF ────────────────────────────────────────────────
        case 'motif': {
            const rows = await getMotifs(filters);
            if (!rows.length) return 'Tidak ada data motif ditemukan.';

            const grouped = {};
            for (const r of rows) {
                if (!grouped[r.brand]) grouped[r.brand] = [];
                grouped[r.brand].push(`${r.motif} (${Number(r.totalItem).toLocaleString('id-ID')})`);
            }

            const lines = Object.entries(grouped).map(([b, motifs]) =>
                `*${b}:*\n${motifs.join(', ')}`
            );

            const header = brand ? `*Motif "${brand}"*` : '*Semua Motif/Pattern*';
            return truncate(`🎨 ${header}\n\n${lines.join('\n\n')}`);
        }

        // ── WARNA ────────────────────────────────────────────────
        case 'color': {
            const rows = await getColors(filters);
            if (!rows.length) return 'Tidak ada data warna ditemukan.';

            const header = brand ? `*Warna "${brand}"*` : '*Semua Warna Tersedia*';
            const colorList = rows.map(r => r.colorName).join(', ');
            return truncate(`🎨 ${header} (${rows.length} warna):\n\n${colorList}`);
        }

        // ── UKURAN ───────────────────────────────────────────────
        case 'size': {
            const rows = await getSizes(filters);
            if (!rows.length) return 'Tidak ada data ukuran ditemukan.';

            const header = brand ? `*Ukuran "${brand}"*` : '*Semua Ukuran Tersedia*';
            const sizeList = rows.map(r => `*${r.sizeCode}* = ${r.sizeName}`).join(', ');
            return truncate(`📏 ${header} (${rows.length} ukuran):\n\n${sizeList}`);
        }

        // ── PRODUK ───────────────────────────────────────────────
        case 'product': {
            const rows = await getProductList(filters);
            if (!rows.length) return 'Tidak ada produk ditemukan.';

            const header = [brand, productType, motif, channel].filter(Boolean).join(' · ') || 'Semua Produk';
            const lines = rows.map((r, i) =>
                `${i + 1}. [${r.itemCode}] ${r.itemName}\n` +
                `   ${r.brand} | ${r.productType || '-'} | ${r.motif || '-'} | Channel: ${r.channel}\n` +
                `   Stok: ${Number(r.available).toLocaleString('id-ID')} avail / ${Number(r.onHand).toLocaleString('id-ID')} on hand`
            );

            return truncate(`🛍️ *Produk: ${header}* (${rows.length} item)\n\n${lines.join('\n\n')}`);
        }

        default:
            return 'Tipe tidak dikenali. Gunakan: brand, productType, motif, color, size, atau product.';
    }
}

module.exports = { definition, handler };