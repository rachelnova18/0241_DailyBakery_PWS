const express = require('express');
const router = express.Router();

const {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const { authenticateToken } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/roleMiddleware');
const { uploadSingleImage } = require('../middlewares/uploadMiddleware');

// Read & Search (dapat diakses tanpa login / Pembeli / Admin)
router.get('/', getAllProducts);
router.get('/:id', getProductById);

// Create, Update, Delete (khusus ADMIN)
router.post(
  '/',
  authenticateToken,
  authorizeRoles('ADMIN'),
  uploadSingleImage('foto'),
  createProduct
);
router.put(
  '/:id',
  authenticateToken,
  authorizeRoles('ADMIN'),
  uploadSingleImage('foto'),
  updateProduct
);
router.delete(
  '/:id',
  authenticateToken,
  authorizeRoles('ADMIN'),
  deleteProduct
);

module.exports = router;