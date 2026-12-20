const {
  sequelize,
  User,
  Product,
  Order,
  OrderItem,
  Review,
} = require('../models');

const REVIEW_INCLUDES = [
  {
    model: User,
    as: 'user',
    attributes: ['id_user', 'nama_lengkap'],
  },
  {
    model: Product,
    as: 'product',
    attributes: ['id_product', 'nama_produk', 'kategori', 'foto_url'],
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

const parseRating = (rawValue) => {
  if (rawValue === undefined || rawValue === null || typeof rawValue === 'boolean') {
    return null;
  }
  const str = String(rawValue).trim();
  if (!/^[1-5]$/.test(str)) {
    return null;
  }
  return Number(str);
};

const formatReview = (review) => ({
  id_review: review.id_review,
  id_order: review.id_order,
  id_product: review.id_product,
  id_user: review.id_user,
  rating: Number(review.rating),
  komentar: review.komentar,
  created_at: review.created_at,
  user: review.user
    ? {
        id_user: review.user.id_user,
        nama_lengkap: review.user.nama_lengkap,
      }
    : undefined,
  product: review.product
    ? {
        id_product: review.product.id_product,
        nama_produk: review.product.nama_produk,
        kategori: review.product.kategori,
        foto_url: review.product.foto_url,
      }
    : undefined,
});

// GET /api/reviews?id_product=...&id_order=...&id_user=...&rating=...
const getAllReviews = async (req, res, next) => {
  try {
    const { id_product, id_order, id_user, rating } = req.query;
    const where = {};

    if (id_product !== undefined && String(id_product).trim() !== '') {
      const parsed = parsePositiveInt(id_product);
      if (!parsed) {
        return res.status(400).json({
          success: false,
          message: 'Parameter id_product tidak valid',
        });
      }
      where.id_product = parsed;
    }

    if (id_order !== undefined && String(id_order).trim() !== '') {
      const parsed = parsePositiveInt(id_order);
      if (!parsed) {
        return res.status(400).json({
          success: false,
          message: 'Parameter id_order tidak valid',
        });
      }
      where.id_order = parsed;
    }

    if (id_user !== undefined && String(id_user).trim() !== '') {
      const parsed = parsePositiveInt(id_user);
      if (!parsed) {
        return res.status(400).json({
          success: false,
          message: 'Parameter id_user tidak valid',
        });
      }
      where.id_user = parsed;
    }

    if (rating !== undefined && String(rating).trim() !== '') {
      const parsedRating = parseRating(rating);
      if (!parsedRating) {
        return res.status(400).json({
          success: false,
          message: 'Parameter rating harus berupa bilangan bulat 1 sampai 5',
        });
      }
      where.rating = parsedRating;
    }

    const reviews = await Review.findAll({
      where,
      include: REVIEW_INCLUDES,
      order: [
        ['created_at', 'DESC'],
        ['id_review', 'DESC'],
      ],
    });

    return res.status(200).json({
      success: true,
      message: 'Daftar ulasan berhasil diambil',
      total: reviews.length,
      data: reviews.map(formatReview),
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reviews/product/:id_product
const getReviewsByProduct = async (req, res, next) => {
  try {
    const productId = parsePositiveInt(req.params.id_product);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid',
      });
    }

    const product = await Product.findByPk(productId, {
      attributes: ['id_product', 'nama_produk', 'kategori', 'foto_url'],
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan',
      });
    }

    const reviews = await Review.findAll({
      where: { id_product: productId },
      include: REVIEW_INCLUDES,
      order: [
        ['created_at', 'DESC'],
        ['id_review', 'DESC'],
      ],
    });

    const totalReviews = reviews.length;
    const ratingSum = reviews.reduce((sum, item) => sum + Number(item.rating), 0);
    const averageRating =
      totalReviews > 0 ? Number((ratingSum / totalReviews).toFixed(2)) : 0;

    return res.status(200).json({
      success: true,
      message: 'Ulasan produk berhasil diambil',
      data: {
        product,
        total_reviews: totalReviews,
        average_rating: averageRating,
        reviews: reviews.map(formatReview),
      },
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reviews/:id
const getReviewById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID ulasan tidak valid',
      });
    }

    const review = await Review.findByPk(id, { include: REVIEW_INCLUDES });
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Ulasan tidak ditemukan',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Detail ulasan berhasil diambil',
      data: formatReview(review),
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/reviews (Pembeli only)
const createReview = async (req, res, next) => {
  const { id_order, id_product, rating, komentar } = req.body || {};

  const orderId = parsePositiveInt(id_order);
  if (!orderId) {
    return res.status(400).json({
      success: false,
      message: 'id_order wajib berupa bilangan bulat positif',
    });
  }

  const productId = parsePositiveInt(id_product);
  if (!productId) {
    return res.status(400).json({
      success: false,
      message: 'id_product wajib berupa bilangan bulat positif',
    });
  }

  const parsedRating = parseRating(rating);
  if (!parsedRating) {
    return res.status(400).json({
      success: false,
      message: 'rating wajib berupa bilangan bulat 1 sampai 5',
    });
  }

  if (komentar !== undefined && komentar !== null && typeof komentar !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'komentar harus berupa teks',
    });
  }

  const cleanKomentar =
    typeof komentar === 'string' && komentar.trim() ? komentar.trim() : null;

  const t = await sequelize.transaction();
  try {
    const order = await Order.findByPk(orderId, {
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
        message: 'Akses ditolak: Anda hanya dapat mengulas produk dari pesanan milik sendiri',
      });
    }

    if (order.status_pesanan !== 'SELESAI') {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Ulasan hanya dapat diberikan untuk pesanan berstatus SELESAI (status saat ini: ${order.status_pesanan})`,
      });
    }

    const purchasedItem = await OrderItem.findOne({
      where: {
        id_order: orderId,
        id_product: productId,
      },
      attributes: ['id_order_item'],
      transaction: t,
    });

    if (!purchasedItem) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: 'Produk tersebut tidak terdapat dalam pesanan ini',
      });
    }

    const existingReview = await Review.findOne({
      where: {
        id_order: orderId,
        id_product: productId,
        id_user: req.user.id_user,
      },
      attributes: ['id_review'],
      transaction: t,
    });

    if (existingReview) {
      await t.rollback();
      return res.status(409).json({
        success: false,
        message: 'Anda sudah memberikan ulasan untuk produk ini pada pesanan tersebut',
      });
    }

    const newReview = await Review.create(
      {
        id_order: orderId,
        id_product: productId,
        id_user: req.user.id_user,
        rating: parsedRating,
        komentar: cleanKomentar,
      },
      { transaction: t }
    );

    const createdReview = await Review.findByPk(newReview.id_review, {
      include: REVIEW_INCLUDES,
      transaction: t,
    });

    await t.commit();

    return res.status(201).json({
      success: true,
      message: 'Ulasan berhasil ditambahkan',
      data: formatReview(createdReview),
    });
  } catch (error) {
    if (!t.finished) {
      await t.rollback();
    }
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        success: false,
        message: 'Anda sudah memberikan ulasan untuk produk ini pada pesanan tersebut',
      });
    }
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({
        success: false,
        message: error.errors?.[0]?.message || 'Data ulasan tidak valid',
      });
    }
    return next(error);
  }
};

// PUT /api/reviews/:id (Pembeli pemilik ulasan)
const updateReview = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID ulasan tidak valid',
      });
    }

    const review = await Review.findByPk(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Ulasan tidak ditemukan',
      });
    }

    if (review.id_user !== req.user.id_user) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda hanya dapat mengubah ulasan milik sendiri',
      });
    }

    const body = req.body || {};
    const updates = {};

    if (body.rating !== undefined) {
      const parsedRating = parseRating(body.rating);
      if (!parsedRating) {
        return res.status(400).json({
          success: false,
          message: 'rating wajib berupa bilangan bulat 1 sampai 5',
        });
      }
      updates.rating = parsedRating;
    }

    if (body.komentar !== undefined) {
      if (body.komentar === null) {
        updates.komentar = null;
      } else if (typeof body.komentar === 'string') {
        updates.komentar = body.komentar.trim() || null;
      } else {
        return res.status(400).json({
          success: false,
          message: 'komentar harus berupa teks atau null',
        });
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada data yang diperbarui',
      });
    }

    await review.update(updates);

    const updatedReview = await Review.findByPk(id, { include: REVIEW_INCLUDES });

    return res.status(200).json({
      success: true,
      message: 'Ulasan berhasil diperbarui',
      data: formatReview(updatedReview),
    });
  } catch (error) {
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({
        success: false,
        message: error.errors?.[0]?.message || 'Data ulasan tidak valid',
      });
    }
    return next(error);
  }
};

// DELETE /api/reviews/:id (Pemilik ulasan atau Admin)
const deleteReview = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID ulasan tidak valid',
      });
    }

    const review = await Review.findByPk(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Ulasan tidak ditemukan',
      });
    }

    if (req.user.role !== 'ADMIN' && review.id_user !== req.user.id_user) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda tidak memiliki izin menghapus ulasan ini',
      });
    }

    await review.destroy();

    return res.status(200).json({
      success: true,
      message: 'Ulasan berhasil dihapus',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getAllReviews,
  getReviewsByProduct,
  getReviewById,
  createReview,
  updateReview,
  deleteReview,
};