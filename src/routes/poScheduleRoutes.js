const express = require('express');
const router = express.Router();

const {
  getAllSchedules,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
} = require('../controllers/poScheduleController');
const { authenticateToken } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/roleMiddleware');

// Read jadwal PO (umum / Pembeli / Admin)
router.get('/', getAllSchedules);
router.get('/:id', getScheduleById);

// Kelola jadwal PO (khusus ADMIN)
router.post(
  '/',
  authenticateToken,
  authorizeRoles('ADMIN'),
  createSchedule
);
router.put(
  '/:id',
  authenticateToken,
  authorizeRoles('ADMIN'),
  updateSchedule
);
router.delete(
  '/:id',
  authenticateToken,
  authorizeRoles('ADMIN'),
  deleteSchedule
);

module.exports = router;