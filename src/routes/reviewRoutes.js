const express = require('express');
const router = express.Router();

const {
  getAllReviews,
  getReviewsByProduct,
  getReviewById,
  createReview,
  updateReview,
  deleteReview,
} = require('../controllers/reviewController');
const { authenticateToken } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/roleMiddleware');

// Read ulasan (publik) — route /product/:id_product wajib di atas /:id
router.get('/', getAllReviews);
router.get('/product/:id_product', getReviewsByProduct);
router.get('/:id', getReviewById);

// Tambah & ubah ulasan (khusus pembeli pemilik pesanan/ulasan)
router.post('/', authenticateToken, authorizeRoles('PEMBELI'), createReview);
router.put('/:id', authenticateToken, authorizeRoles('PEMBELI'), updateReview);

// Hapus ulasan (pemilik ulasan atau ADMIN)
router.delete(
  '/:id',
  authenticateToken,
  authorizeRoles('ADMIN', 'PEMBELI'),
  deleteReview
);

module.exports = router;