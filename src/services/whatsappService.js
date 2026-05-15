'use strict';
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const logger = require('../utils/logger');
const { processMessage } = require('./geminiService');

const sessionStore = new Map();
const SESSION_TTL = 30 * 60 * 1000; // 30 menit idle → reset

function getSession(id) {
    const s = sessionStore.get(id);
    if (!s || Date.now() - s.lastActive > SESSION_TTL) {
        sessionStore.delete(id);
        return { context: '' };
    }
    return s;
}

/**
 * Simpan ringkasan konteks percakapan sebagai teks biasa.
 * TIDAK menyimpan Gemini history object — ini yang menyebabkan
 * "First content should be with role 'user'" error.
 */
function saveSession(id, userText, replyText) {
    const s = getSession(id);

    // Simpan max 5 pasang tanya-jawab terakhir sebagai plain text
    const MAX_PAIRS = 5;
    const existing = s.context || '';
    const newPair = `User: ${userText}\nBot: ${replyText}`;

    const pairs = existing
        ? existing.split('\n---\n').concat(newPair)
        : [newPair];

    const trimmed = pairs.length > MAX_PAIRS
        ? pairs.slice(pairs.length - MAX_PAIRS)
        : pairs;

    sessionStore.set(id, {
        context: trimmed.join('\n---\n'),
        lastActive: Date.now(),
    });
}

function createWhatsAppClient() {
    const client = new Client({
        authStrategy: new LocalAuth({ dataPath: '.wwebjs_auth' }),
        puppeteer: { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] },
    });

    client.on('qr', qr => { logger.info('[WA] Scan QR:'); qrcode.generate(qr, { small: true }); });
    client.on('ready', () => logger.info('[WA] Bot aktif ✓'));
    client.on('disconnected', reason => logger.warn({ reason }, '[WA] Disconnected'));

    client.on('message', async msg => {
        if (msg.isGroupMsg || msg.broadcast || msg.type !== 'chat') return;
        const text = msg.body.trim();
        if (!text) return;

        const id = msg.from;
        logger.info({ id, text }, '[WA] Pesan masuk');

        try {
            const { context } = getSession(id);

            const messageWithContext = context
                ? `[Konteks percakapan sebelumnya]\n${context}\n\n[Pertanyaan sekarang]\n${text}`
                : text;

            // Kirim "sedang memproses" jika query > 5 detik
            let typingNotifSent = false;
            const typingTimer = setTimeout(async () => {
                try {
                    await msg.reply('⏳ _Sedang mengambil data dari SAP, mohon tunggu sebentar..._');
                    typingNotifSent = true;
                } catch (_) { }
            }, 5000);

            const { reply } = await processMessage(messageWithContext, []);
            clearTimeout(typingTimer);

            saveSession(id, text, reply);
            await msg.reply(reply);
            logger.info({ id, slow: typingNotifSent }, '[WA] Balasan terkirim');

        } catch (err) {
            logger.error({ err, id }, '[WA] Error');
            await msg.reply('Maaf, terjadi gangguan teknis. Silakan coba lagi.');
        }
    });

    return client;
}

module.exports = { createWhatsAppClient };