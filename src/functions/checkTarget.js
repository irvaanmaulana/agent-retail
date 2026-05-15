'use strict';
const { getTargetData } = require('../repository/targetSheetRepository');

const definition = {
    name: 'check_target_vs_actual',
    description: 'Cek pencapaian target penjualan aktual vs target berdasarkan SPV atau Toko dari Google Sheets.',
    parameters: {
        type: 'object',
        properties: { 
            entity: { 
                type: 'string', 
                description: 'Nama SPV atau Toko (opsional). Jika tidak diisi, akan menampilkan semua.' 
            } 
        },
    },
};

async function handler({ entity }) {
    try {
        const rows = await getTargetData(entity);
        if (!rows || rows.length === 0) {
            return entity 
                ? `Tidak ada data target untuk SPV/Toko "${entity}".` 
                : 'Data target belum tersedia di Google Sheet.';
        }

        let result = entity ? `Target Penjualan untuk: ${entity}\n` : `Target Penjualan Seluruh Cabang:\n`;
        result += rows.map(r => 
            `👤 SPV: ${r.spv || '-'} | 🏬 Toko: ${r.toko || '-'}\n🎯 Target: ${r.target || '0'} | 📈 Actual: ${r.actual || '0'} (${r.pencapaian || '0%'})`
        ).join('\n\n');

        return result;
    } catch (e) {
        if (e.message.includes('not configured')) {
            return 'Mohon maaf, sistem belum dikonfigurasi untuk membaca Google Sheet (Kredensial belum lengkap).';
        }
        return 'Terjadi kesalahan saat mengambil data target penjualan dari sistem.';
    }
}

module.exports = { definition, handler };
