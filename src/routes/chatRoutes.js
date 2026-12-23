const express = require('express');
const router = express.Router();

const { chatWithBot } = require('../controllers/chatController');

// Endpoint publik chatbot asisten DailyBakery
router.post('/', chatWithBot);

module.exports = router;