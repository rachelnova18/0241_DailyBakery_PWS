const { Op } = require('sequelize');
const { Product, OrderItem } = require('../models');
const { saveLocalImage, deleteLocalImage } = require('../utils/fileStorage');

const VALID_CATEGORIES = [
  'ROTI_MANIS',
  'PASTRY',
  'SOURDOUGH',
  'CAKE',
  'LAINNYA',
];
const MAX_PRICE = 9999999999.99; // Batas DECIMAL(12,2)

const parsePositiveId = (rawId) => {
  if (typeof rawId !== 'string' || !/^\d+$/.test(rawId.trim())) {
    return null;
  }
  const num = Number(rawId.trim());
  return Number.isSafeInteger(num) && num > 0 ? num : null;
};

const parsePrice = (rawPrice) => {
  if (rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === '') {
    return NaN;
  }
  const num = Number(String(rawPrice).trim());
  return Number.isFinite(num) ? num : NaN;
};

const parseBoolean = (value) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
    return null;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return null;
};

const formatProduct = (product) => ({
  id_product: product.id_product,
  nama_produk: product.nama_produk,
  kategori: product.kategori,
  deskripsi: product.deskripsi,
  harga: Number(product.harga),
  foto_url: product.foto_url,
  is_available: product.is_available,
  created_at: product.created_at,
});

// GET /api/products?search=...&kategori=...
const getAllProducts = async (req, res, next) => {
  try {
    const { search, kategori } = req.query;
    const where = {};

    if (typeof search === 'string' && search.trim()) {
      const keyword = `%${search.trim()}%`;
      where[Op.or] = [
        { nama_produk: { [Op.iLike]: keyword } },
        { deskripsi: { [Op.iLike]: keyword } },
      ];
    }

    if (typeof kategori === 'string' && kategori.trim()) {
      const cleanKategori = kategori.trim().toUpperCase();
      if (!VALID_CATEGORIES.includes(cleanKategori)) {
        return res.status(400).json({
          success: false,
          message: `Kategori tidak valid. Pilihan: ${VALID_CATEGORIES.join(', ')}`,
        });
      }
      where.kategori = cleanKategori;
    }

    const products = await Product.findAll({
      where,
      order: [
        ['created_at', 'DESC'],
        ['id_product', 'DESC'],
      ],
    });

    return res.status(200).json({
      success: true,
      message: 'Daftar produk berhasil diambil',
      total: products.length,
      data: products.map(formatProduct),
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/products/:id
const getProductById = async (req, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid',
      });
    }

    const product = await Product.findByPk(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Detail produk berhasil diambil',
      data: formatProduct(product),
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/products (Admin only, multipart/form-data atau JSON)
const createProduct = async (req, res, next) => {
  let uploadedFotoUrl = null;

  try {
    const body = req.body || {};
    const { nama_produk, kategori, deskripsi, harga, is_available } = body;

    if (typeof nama_produk !== 'string' || !nama_produk.trim()) {
      return res.status(400).json({
        success: false,
        message: 'nama_produk wajib diisi',
      });
    }

    const cleanName = nama_produk.trim();
    if (cleanName.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'nama_produk maksimal 120 karakter',
      });
    }

    if (typeof kategori !== 'string' || !kategori.trim()) {
      return res.status(400).json({
        success: false,
        message: `kategori wajib diisi. Pilihan: ${VALID_CATEGORIES.join(', ')}`,
      });
    }

    const cleanKategori = kategori.trim().toUpperCase();
    if (!VALID_CATEGORIES.includes(cleanKategori)) {
      return res.status(400).json({
        success: false,
        message: `Kategori tidak valid. Pilihan: ${VALID_CATEGORIES.join(', ')}`,
      });
    }

    const parsedHarga = parsePrice(harga);
    if (!Number.isFinite(parsedHarga) || parsedHarga <= 0 || parsedHarga > MAX_PRICE) {
      return res.status(400).json({
        success: false,
        message: 'harga wajib berupa angka lebih dari 0',
      });
    }

    const parsedAvailable = parseBoolean(is_available);
    if (parsedAvailable === null) {
      return res.status(400).json({
        success: false,
        message: 'is_available harus bernilai true atau false',
      });
    }

    const cleanDeskripsi =
      typeof deskripsi === 'string' && deskripsi.trim() ? deskripsi.trim() : null;

    if (req.file) {
      uploadedFotoUrl = await saveLocalImage(req.file, 'products');
    }

    const newProduct = await Product.create({
      nama_produk: cleanName,
      kategori: cleanKategori,
      deskripsi: cleanDeskripsi,
      harga: parsedHarga,
      foto_url: uploadedFotoUrl,
      is_available: parsedAvailable === undefined ? true : parsedAvailable,
    });

    return res.status(201).json({
      success: true,
      message: 'Produk berhasil ditambahkan',
      data: formatProduct(newProduct),
    });
  } catch (error) {
    if (uploadedFotoUrl) {
      await deleteLocalImage(uploadedFotoUrl);
    }
    return next(error);
  }
};

// PUT /api/products/:id (Admin only, multipart/form-data atau JSON)
const updateProduct = async (req, res, next) => {
  let uploadedFotoUrl = null;

  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid',
      });
    }

    const product = await Product.findByPk(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan',
      });
    }

    const body = req.body || {};
    const updates = {};

    if (body.nama_produk !== undefined) {
      if (typeof body.nama_produk !== 'string' || !body.nama_produk.trim()) {
        return res.status(400).json({
          success: false,
          message: 'nama_produk tidak boleh kosong',
        });
      }
      const cleanName = body.nama_produk.trim();
      if (cleanName.length > 120) {
        return res.status(400).json({
          success: false,
          message: 'nama_produk maksimal 120 karakter',
        });
      }
      updates.nama_produk = cleanName;
    }

    if (body.kategori !== undefined) {
      if (typeof body.kategori !== 'string' || !body.kategori.trim()) {
        return res.status(400).json({
          success: false,
          message: `kategori tidak boleh kosong. Pilihan: ${VALID_CATEGORIES.join(', ')}`,
        });
      }
      const cleanKategori = body.kategori.trim().toUpperCase();
      if (!VALID_CATEGORIES.includes(cleanKategori)) {
        return res.status(400).json({
          success: false,
          message: `Kategori tidak valid. Pilihan: ${VALID_CATEGORIES.join(', ')}`,
        });
      }
      updates.kategori = cleanKategori;
    }

    if (body.deskripsi !== undefined) {
      updates.deskripsi =
        typeof body.deskripsi === 'string' && body.deskripsi.trim()
          ? body.deskripsi.trim()
          : null;
    }

    if (body.harga !== undefined) {
      const parsedHarga = parsePrice(body.harga);
      if (!Number.isFinite(parsedHarga) || parsedHarga <= 0 || parsedHarga > MAX_PRICE) {
        return res.status(400).json({
          success: false,
          message: 'harga wajib berupa angka lebih dari 0',
        });
      }
      updates.harga = parsedHarga;
    }

    if (body.is_available !== undefined) {
      const parsedAvailable = parseBoolean(body.is_available);
      if (parsedAvailable === null) {
        return res.status(400).json({
          success: false,
          message: 'is_available harus bernilai true atau false',
        });
      }
      updates.is_available = parsedAvailable;
    }

    const oldFotoUrl = product.foto_url;
    if (req.file) {
      uploadedFotoUrl = await saveLocalImage(req.file, 'products');
      updates.foto_url = uploadedFotoUrl;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada data yang diperbarui',
      });
    }

    await product.update(updates);

    if (uploadedFotoUrl && oldFotoUrl) {
      await deleteLocalImage(oldFotoUrl);
    }

    return res.status(200).json({
      success: true,
      message: 'Produk berhasil diperbarui',
      data: formatProduct(product),
    });
  } catch (error) {
    if (uploadedFotoUrl) {
      await deleteLocalImage(uploadedFotoUrl);
    }
    return next(error);
  }
};

// DELETE /api/products/:id (Admin only)
const deleteProduct = async (req, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid',
      });
    }

    const product = await Product.findByPk(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan',
      });
    }

    const usedInOrder = await OrderItem.findOne({
      where: { id_product: id },
      attributes: ['id_order_item'],
    });

    if (usedInOrder) {
      return res.status(409).json({
        success: false,
        message: 'Produk tidak dapat dihapus karena sudah pernah dipesan',
      });
    }

    const oldFotoUrl = product.foto_url;
    await product.destroy();

    if (oldFotoUrl) {
      await deleteLocalImage(oldFotoUrl);
    }

    return res.status(200).json({
      success: true,
      message: 'Produk berhasil dihapus',
    });
  } catch (error) {
    if (error.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(409).json({
        success: false,
        message: 'Produk tidak dapat dihapus karena masih memiliki data terkait',
      });
    }
    return next(error);
  }
};

module.exports = {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};