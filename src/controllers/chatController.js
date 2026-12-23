const { Op } = require('sequelize');
const { Product, PoSchedule } = require('../models');

const getGeminiClient = async () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada file .env');
  }

  const { GoogleGenAI } = await import('@google/genai');
  return new GoogleGenAI({ apiKey });
};

const buildStoreContext = async () => {
  const [products, schedules] = await Promise.all([
    Product.findAll({
      where: { is_available: true },
      attributes: ['nama_produk', 'kategori', 'harga', 'deskripsi'],
      order: [['kategori', 'ASC'], ['nama_produk', 'ASC']],
    }),
    PoSchedule.findAll({
      where: {
        status_po: 'OPEN',
        batas_pemesanan: { [Op.gt]: new Date() },
      },
      attributes: [
        'nama_batch',
        'batas_pemesanan',
        'tanggal_pengambilan',
        'kuota_maksimal',
        'kuota_terisi',
      ],
      order: [['tanggal_pengambilan', 'ASC']],
    }),
  ]);

  const productList = products.length
    ? products
        .map(
          (p) =>
            `- ${p.nama_produk} (${p.kategori}) — Rp${Number(p.harga).toLocaleString('id-ID')}${p.deskripsi ? `: ${p.deskripsi}` : ''}`
        )
        .join('\n')
    : 'Belum ada produk tersedia saat ini.';

  const scheduleList = schedules.length
    ? schedules
        .map((s) => {
          const sisa = Math.max(0, Number(s.kuota_maksimal) - Number(s.kuota_terisi));
          return `- ${s.nama_batch} | Batas PO: ${new Date(s.batas_pemesanan).toLocaleString('id-ID')} | Ambil: ${s.tanggal_pengambilan} | Sisa kuota: ${sisa}`;
        })
        .join('\n')
    : 'Belum ada jadwal pre-order yang sedang buka.';

  return `Kamu adalah asisten virtual ramah untuk DailyBakery (toko roti pre-order).
Jawab pertanyaan pelanggan dalam Bahasa Indonesia yang singkat, jelas, dan sopan berdasarkan data toko di bawah ini.
Jangan mengarang harga, menu, atau jadwal di luar data yang diberikan.

Daftar Produk Tersedia:
${productList}

Jadwal Pre-Order Aktif:
${scheduleList}`;
};

// POST /api/chat
const chatWithBot = async (req, res, next) => {
  try {
    const { message } = req.body || {};

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Field message wajib diisi dan tidak boleh kosong',
      });
    }

    const cleanMessage = message.trim();
    if (cleanMessage.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Pesan maksimal 500 karakter',
      });
    }

    const systemInstruction = await buildStoreContext();
    const ai = await getGeminiClient();
    const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

    const interaction = await ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input: cleanMessage,
      generation_config: {
        max_output_tokens: 512,
      },
    });

    const reply = (interaction.output_text || '').trim();

    return res.status(200).json({
      success: true,
      message: 'Balasan chatbot berhasil dibuat',
      data: {
        reply: reply || 'Maaf, saya belum bisa menjawab pertanyaan itu. Silakan coba lagi.',
        model,
      },
    });
  } catch (error) {
    if (error.message && error.message.includes('GEMINI_API_KEY')) {
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
};

module.exports = {
  chatWithBot,
};