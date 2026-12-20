const crypto = require('crypto');
const {
  sequelize,
  User,
  Product,
  PoSchedule,
  Order,
  OrderItem,
} = require('../models');
const { saveLocalImage, deleteLocalImage } = require('../utils/fileStorage');

const VALID_PAYMENT_STATUS = [
  'BELUM_BAYAR',
  'MENUNGGU_VERIFIKASI',
  'LUNAS',
  'DITOLAK',
];
const VALID_ORDER_STATUS = [
  'MENUNGGU_BAYAR',
  'DIPROSES',
  'SIAP_DIAMBIL',
  'SELESAI',
  'DIBATALKAN',
];
const VERIFY_PAYMENT_STATUS = ['LUNAS', 'DITOLAK'];
const ADMIN_SETTABLE_ORDER_STATUS = [
  'DIPROSES',
  'SIAP_DIAMBIL',
  'SELESAI',
  'DIBATALKAN',
];

const ORDER_INCLUDES = [
  {
    model: User,
    as: 'user',
    attributes: ['id_user', 'nama_lengkap', 'email', 'no_hp'],
  },
  {
    model: PoSchedule,
    as: 'schedule',
    attributes: [
      'id_schedule',
      'nama_batch',
      'batas_pemesanan',
      'tanggal_pengambilan',
      'status_po',
    ],
  },
  {
    model: OrderItem,
    as: 'items',
    include: [
      {
        model: Product,
        as: 'product',
        attributes: ['id_product', 'nama_produk', 'kategori', 'foto_url'],
      },
    ],
  },
];

const parsePositiveInt = (rawValue) => {
  if (rawValue === undefined || rawValue === null || typeof rawValue === 'boolean') {
    return null;
  }
  const str = String(rawValue).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const num = Number(str);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
};

const generateInvoiceCode = () => {
  const datePart = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  })
    .format(new Date())
    .replace(/-/g, '');
  const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `DB-${datePart}-${randomPart}`; // 20 karakter (muat di VARCHAR(30))
};

const formatOrder = (order) => ({
  id_order: order.id_order,
  kode_invoice: order.kode_invoice,
  id_user: order.id_user,
  id_schedule: order.id_schedule,
  total_harga: Number(order.total_harga),
  catatan: order.catatan,
  bukti_bayar_url: order.bukti_bayar_url,
  status_pembayaran: order.status_pembayaran,
  status_pesanan: order.status_pesanan,
  created_at: order.created_at,
  user: order.user
    ? {
        id_user: order.user.id_user,
        nama_lengkap: order.user.nama_lengkap,
        email: order.user.email,
        no_hp: order.user.no_hp,
      }
    : undefined,
  schedule: order.schedule
    ? {
        id_schedule: order.schedule.id_schedule,
        nama_batch: order.schedule.nama_batch,
        batas_pemesanan: order.schedule.batas_pemesanan,
        tanggal_pengambilan: order.schedule.tanggal_pengambilan,
        status_po: order.schedule.status_po,
      }
    : undefined,
  items: order.items
    ? order.items.map((item) => ({
        id_order_item: item.id_order_item,
        id_product: item.id_product,
        jumlah: Number(item.jumlah),
        harga_satuan: Number(item.harga_satuan),
        subtotal: Number(item.subtotal),
        product: item.product
          ? {
              id_product: item.product.id_product,
              nama_produk: item.product.nama_produk,
              kategori: item.product.kategori,
              foto_url: item.product.foto_url,
            }
          : undefined,
      }))
    : undefined,
});

const releaseScheduleQuota = async (order, transaction) => {
  const items = await OrderItem.findAll({
    where: { id_order: order.id_order },
    attributes: ['jumlah'],
    transaction,
  });

  const totalQty = items.reduce((sum, item) => sum + Number(item.jumlah), 0);
  if (totalQty <= 0) {
    return;
  }

  const schedule = await PoSchedule.findByPk(order.id_schedule, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!schedule) {
    return;
  }

  const currentTerisi = Number(schedule.kuota_terisi);
  const kuotaMaksimal = Number(schedule.kuota_maksimal);
  const nextTerisi = Math.max(0, currentTerisi - totalQty);

  const scheduleUpdates = { kuota_terisi: nextTerisi };
  if (
    schedule.status_po === 'FULL' &&
    nextTerisi < kuotaMaksimal &&
    new Date(schedule.batas_pemesanan) > new Date()
  ) {
    scheduleUpdates.status_po = 'OPEN';
  }

  await schedule.update(scheduleUpdates, { transaction });
};

// POST /api/orders (Pembeli only)
const createOrder = async (req, res, next) => {
  const { id_schedule, catatan, items } = req.body || {};

  const scheduleId = parsePositiveInt(id_schedule);
  if (!scheduleId) {
    return res.status(400).json({
      success: false,
      message: 'id_schedule wajib berupa bilangan bulat positif',
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'items wajib berupa array dan minimal berisi 1 produk',
    });
  }

  // Gabungkan id_product duplikat
  const mergedItems = new Map();
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      return res.status(400).json({
        success: false,
        message: 'Setiap elemen items harus berupa objek { id_product, jumlah }',
      });
    }

    const productId = parsePositiveInt(item.id_product);
    const qty = parsePositiveInt(item.jumlah);

    if (!productId || !qty) {
      return res.status(400).json({
        success: false,
        message: 'Setiap item wajib memiliki id_product dan jumlah berupa bilangan bulat positif',
      });
    }

    mergedItems.set(productId, (mergedItems.get(productId) || 0) + qty);
  }

  const productIds = Array.from(mergedItems.keys());
  const totalQty = Array.from(mergedItems.values()).reduce((sum, qty) => sum + qty, 0);
  const cleanCatatan =
    typeof catatan === 'string' && catatan.trim() ? catatan.trim() : null;

  const t = await sequelize.transaction();
  try {
    const schedule = await PoSchedule.findByPk(scheduleId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!schedule) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: 'Jadwal pre-order tidak ditemukan',
      });
    }

    if (schedule.status_po !== 'OPEN') {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Jadwal pre-order tidak sedang dibuka (status: ${schedule.status_po})`,
      });
    }

    if (new Date(schedule.batas_pemesanan) <= new Date()) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: 'Batas pemesanan untuk jadwal pre-order ini sudah berakhir',
      });
    }

    const kuotaMaksimal = Number(schedule.kuota_maksimal);
    const kuotaTerisi = Number(schedule.kuota_terisi);
    const sisaKuota = Math.max(0, kuotaMaksimal - kuotaTerisi);

    if (kuotaTerisi + totalQty > kuotaMaksimal) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Kuota pre-order tidak mencukupi. Sisa kuota: ${sisaKuota}`,
      });
    }

    const products = await Product.findAll({
      where: { id_product: productIds },
      transaction: t,
    });

    if (products.length !== productIds.length) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: 'Satu atau lebih produk yang dipilih tidak ditemukan',
      });
    }

    const productMap = new Map(products.map((p) => [p.id_product, p]));
    const orderItemsPayload = [];
    let totalHargaCents = 0;

    for (const [productId, qty] of mergedItems.entries()) {
      const product = productMap.get(productId);
      if (!product.is_available) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: `Produk "${product.nama_produk}" sedang tidak tersedia`,
        });
      }

      const hargaCents = Math.round(Number(product.harga) * 100);
      const subtotalCents = hargaCents * qty;
      totalHargaCents += subtotalCents;

      orderItemsPayload.push({
        id_product: productId,
        jumlah: qty,
        harga_satuan: hargaCents / 100,
        subtotal: subtotalCents / 100,
      });
    }

    const newOrder = await Order.create(
      {
        kode_invoice: generateInvoiceCode(),
        id_user: req.user.id_user,
        id_schedule: scheduleId,
        total_harga: totalHargaCents / 100,
        catatan: cleanCatatan,
        status_pembayaran: 'BELUM_BAYAR',
        status_pesanan: 'MENUNGGU_BAYAR',
      },
      { transaction: t }
    );

    await OrderItem.bulkCreate(
      orderItemsPayload.map((item) => ({
        ...item,
        id_order: newOrder.id_order,
      })),
      { transaction: t }
    );

    const nextKuotaTerisi = kuotaTerisi + totalQty;
    await schedule.update(
      {
        kuota_terisi: nextKuotaTerisi,
        status_po: nextKuotaTerisi >= kuotaMaksimal ? 'FULL' : 'OPEN',
      },
      { transaction: t }
    );

    const createdOrder = await Order.findByPk(newOrder.id_order, {
      include: ORDER_INCLUDES,
      transaction: t,
    });

    await t.commit();

    return res.status(201).json({
      success: true,
      message: 'Pesanan pre-order berhasil dibuat',
      data: formatOrder(createdOrder),
    });
  } catch (error) {
    if (!t.finished) {
      await t.rollback();
    }
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        success: false,
        message: 'Terjadi bentrok kode invoice, silakan ulangi pesanan',
      });
    }
    return next(error);
  }
};

// GET /api/orders?status_pembayaran=...&status_pesanan=...&id_schedule=...
const getAllOrders = async (req, res, next) => {
  try {
    const { status_pembayaran, status_pesanan, id_schedule } = req.query;
    const where = {};

    if (req.user.role !== 'ADMIN') {
      where.id_user = req.user.id_user;
    }

    if (typeof status_pembayaran === 'string' && status_pembayaran.trim()) {
      const cleanPay = status_pembayaran.trim().toUpperCase();
      if (!VALID_PAYMENT_STATUS.includes(cleanPay)) {
        return res.status(400).json({
          success: false,
          message: `status_pembayaran tidak valid. Pilihan: ${VALID_PAYMENT_STATUS.join(', ')}`,
        });
      }
      where.status_pembayaran = cleanPay;
    }

    if (typeof status_pesanan === 'string' && status_pesanan.trim()) {
      const cleanOrder = status_pesanan.trim().toUpperCase();
      if (!VALID_ORDER_STATUS.includes(cleanOrder)) {
        return res.status(400).json({
          success: false,
          message: `status_pesanan tidak valid. Pilihan: ${VALID_ORDER_STATUS.join(', ')}`,
        });
      }
      where.status_pesanan = cleanOrder;
    }

    if (id_schedule !== undefined && String(id_schedule).trim() !== '') {
      const scheduleId = parsePositiveInt(id_schedule);
      if (!scheduleId) {
        return res.status(400).json({
          success: false,
          message: 'id_schedule pada filter tidak valid',
        });
      }
      where.id_schedule = scheduleId;
    }

    const orders = await Order.findAll({
      where,
      include: ORDER_INCLUDES,
      order: [
        ['created_at', 'DESC'],
        ['id_order', 'DESC'],
      ],
    });

    return res.status(200).json({
      success: true,
      message: 'Daftar pesanan berhasil diambil',
      total: orders.length,
      data: orders.map(formatOrder),
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/orders/:id
const getOrderById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan tidak valid',
      });
    }

    const order = await Order.findByPk(id, { include: ORDER_INCLUDES });
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    if (req.user.role !== 'ADMIN' && order.id_user !== req.user.id_user) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda tidak dapat melihat pesanan milik pengguna lain',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Detail pesanan berhasil diambil',
      data: formatOrder(order),
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/orders/:id/payment-proof (Pembeli only, form-data key: bukti_bayar)
const uploadPaymentProof = async (req, res, next) => {
  let uploadedUrl = null;

  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan tidak valid',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'File bukti pembayaran (field: bukti_bayar) wajib diunggah',
      });
    }

    const order = await Order.findByPk(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    if (order.id_user !== req.user.id_user) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda hanya dapat mengunggah bukti untuk pesanan sendiri',
      });
    }

    if (['DIBATALKAN', 'SELESAI'].includes(order.status_pesanan)) {
      return res.status(400).json({
        success: false,
        message: `Tidak dapat mengunggah bukti bayar karena status pesanan: ${order.status_pesanan}`,
      });
    }

    if (order.status_pembayaran === 'LUNAS') {
      return res.status(400).json({
        success: false,
        message: 'Pembayaran pesanan ini sudah berstatus LUNAS',
      });
    }

    const oldUrl = order.bukti_bayar_url;
    uploadedUrl = await saveLocalImage(req.file, 'payments');

    await order.update({
      bukti_bayar_url: uploadedUrl,
      status_pembayaran: 'MENUNGGU_VERIFIKASI',
    });

    if (oldUrl) {
      await deleteLocalImage(oldUrl);
    }

    const updatedOrder = await Order.findByPk(id, { include: ORDER_INCLUDES });

    return res.status(200).json({
      success: true,
      message: 'Bukti pembayaran berhasil diunggah, menunggu verifikasi admin',
      data: formatOrder(updatedOrder),
    });
  } catch (error) {
    if (uploadedUrl) {
      await deleteLocalImage(uploadedUrl);
    }
    return next(error);
  }
};

// PATCH /api/orders/:id/verify-payment (Admin only)
const verifyPayment = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan tidak valid',
      });
    }

    const { status_pembayaran } = req.body || {};
    if (typeof status_pembayaran !== 'string' || !status_pembayaran.trim()) {
      return res.status(400).json({
        success: false,
        message: `status_pembayaran wajib diisi. Pilihan: ${VERIFY_PAYMENT_STATUS.join(', ')}`,
      });
    }

    const nextStatus = status_pembayaran.trim().toUpperCase();
    if (!VERIFY_PAYMENT_STATUS.includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: `status_pembayaran tidak valid. Pilihan: ${VERIFY_PAYMENT_STATUS.join(', ')}`,
      });
    }

    const order = await Order.findByPk(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    if (['DIBATALKAN', 'SELESAI'].includes(order.status_pesanan)) {
      return res.status(400).json({
        success: false,
        message: `Tidak dapat memverifikasi pembayaran untuk pesanan berstatus ${order.status_pesanan}`,
      });
    }

    if (order.status_pembayaran === 'LUNAS') {
      return res.status(400).json({
        success: false,
        message: 'Pembayaran pesanan ini sudah diverifikasi LUNAS',
      });
    }

    if (!order.bukti_bayar_url) {
      return res.status(400).json({
        success: false,
        message: 'Pembeli belum mengunggah bukti pembayaran',
      });
    }

    const updates = { status_pembayaran: nextStatus };
    if (nextStatus === 'LUNAS' && order.status_pesanan === 'MENUNGGU_BAYAR') {
      updates.status_pesanan = 'DIPROSES';
    }

    await order.update(updates);

    const updatedOrder = await Order.findByPk(id, { include: ORDER_INCLUDES });

    return res.status(200).json({
      success: true,
      message:
        nextStatus === 'LUNAS'
          ? 'Pembayaran diverifikasi LUNAS dan pesanan mulai diproses'
          : 'Bukti pembayaran ditolak, pembeli dapat mengunggah ulang bukti baru',
      data: formatOrder(updatedOrder),
    });
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/orders/:id/status (Admin only)
const updateOrderStatus = async (req, res, next) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'ID pesanan tidak valid',
    });
  }

  const { status_pesanan } = req.body || {};
  if (typeof status_pesanan !== 'string' || !status_pesanan.trim()) {
    return res.status(400).json({
      success: false,
      message: `status_pesanan wajib diisi. Pilihan: ${ADMIN_SETTABLE_ORDER_STATUS.join(', ')}`,
    });
  }

  const nextStatus = status_pesanan.trim().toUpperCase();
  if (!ADMIN_SETTABLE_ORDER_STATUS.includes(nextStatus)) {
    return res.status(400).json({
      success: false,
      message: `status_pesanan tidak valid. Pilihan: ${ADMIN_SETTABLE_ORDER_STATUS.join(', ')}`,
    });
  }

  const t = await sequelize.transaction();
  try {
    const order = await Order.findByPk(id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!order) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    if (['SELESAI', 'DIBATALKAN'].includes(order.status_pesanan)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Status pesanan yang sudah ${order.status_pesanan} tidak dapat diubah lagi`,
      });
    }

    if (order.status_pesanan === nextStatus) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Status pesanan sudah bernilai ${nextStatus}`,
      });
    }

    if (nextStatus !== 'DIBATALKAN' && order.status_pembayaran !== 'LUNAS') {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: 'Status produksi hanya dapat diperbarui jika pembayaran sudah LUNAS',
      });
    }

    if (nextStatus === 'DIBATALKAN') {
      await releaseScheduleQuota(order, t);
    }

    await order.update({ status_pesanan: nextStatus }, { transaction: t });

    const updatedOrder = await Order.findByPk(id, {
      include: ORDER_INCLUDES,
      transaction: t,
    });

    await t.commit();

    return res.status(200).json({
      success: true,
      message:
        nextStatus === 'DIBATALKAN'
          ? 'Pesanan dibatalkan dan kuota pre-order telah dikembalikan'
          : `Status pesanan berhasil diperbarui menjadi ${nextStatus}`,
      data: formatOrder(updatedOrder),
    });
  } catch (error) {
    if (!t.finished) {
      await t.rollback();
    }
    return next(error);
  }
};

// PATCH /api/orders/:id/cancel (Pembeli only, sebelum LUNAS/DIPROSES)
const cancelMyOrder = async (req, res, next) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'ID pesanan tidak valid',
    });
  }

  const t = await sequelize.transaction();
  try {
    const order = await Order.findByPk(id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!order) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    if (order.id_user !== req.user.id_user) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda hanya dapat membatalkan pesanan sendiri',
      });
    }

    if (order.status_pesanan !== 'MENUNGGU_BAYAR' || order.status_pembayaran === 'LUNAS') {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: 'Pesanan yang sudah dibayar atau sedang diproses tidak dapat dibatalkan sendiri',
      });
    }

    await releaseScheduleQuota(order, t);
    await order.update({ status_pesanan: 'DIBATALKAN' }, { transaction: t });

    const updatedOrder = await Order.findByPk(id, {
      include: ORDER_INCLUDES,
      transaction: t,
    });

    await t.commit();

    return res.status(200).json({
      success: true,
      message: 'Pesanan berhasil dibatalkan dan kuota pre-order dikembalikan',
      data: formatOrder(updatedOrder),
    });
  } catch (error) {
    if (!t.finished) {
      await t.rollback();
    }
    return next(error);
  }
};

module.exports = {
  createOrder,
  getAllOrders,
  getOrderById,
  uploadPaymentProof,
  verifyPayment,
  updateOrderStatus,
  cancelMyOrder,
};