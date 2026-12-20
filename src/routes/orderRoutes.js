const express = require('express');
const router = express.Router();

const {
  createOrder,
  getAllOrders,
  getOrderById,
  uploadPaymentProof,
  verifyPayment,
  updateOrderStatus,
  cancelMyOrder,
} = require('../controllers/orderController');
const { authenticateToken } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/roleMiddleware');
const { uploadSingleImage } = require('../middlewares/uploadMiddleware');

router.post('/', authenticateToken, authorizeRoles('PEMBELI'), createOrder);
router.get('/', authenticateToken, getAllOrders);
router.get('/:id', authenticateToken, getOrderById);

router.post(
  '/:id/payment-proof',
  authenticateToken,
  authorizeRoles('PEMBELI'),
  uploadSingleImage('bukti_bayar'),
  uploadPaymentProof
);

router.patch(
  '/:id/verify-payment',
  authenticateToken,
  authorizeRoles('ADMIN'),
  verifyPayment
);

router.patch(
  '/:id/status',
  authenticateToken,
  authorizeRoles('ADMIN'),
  updateOrderStatus
);

router.patch(
  '/:id/cancel',
  authenticateToken,
  authorizeRoles('PEMBELI'),
  cancelMyOrder
);

module.exports = router;