const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s]{8,20}$/;

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      id_user: user.id_user,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' }
  );
};

const generateRefreshToken = (user) => {
  return jwt.sign(
    {
      id_user: user.id_user,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d' }
  );
};

const sanitizeUser = (user) => ({
  id_user: user.id_user,
  nama_lengkap: user.nama_lengkap,
  email: user.email,
  no_hp: user.no_hp,
  role: user.role,
  created_at: user.created_at,
});

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { nama_lengkap, email, password, no_hp } = req.body || {};

    if (
      typeof nama_lengkap !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof no_hp !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Field nama_lengkap, email, password, dan no_hp wajib diisi',
      });
    }

    const cleanName = nama_lengkap.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = no_hp.trim();

    if (!cleanName || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'nama_lengkap wajib diisi (maksimal 100 karakter)',
      });
    }

    if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Format email tidak valid (maksimal 100 karakter)',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password minimal 8 karakter',
      });
    }

    if (!PHONE_REGEX.test(cleanPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Format no_hp tidak valid (8-20 karakter angka)',
      });
    }

    const existingUser = await User.findOne({ where: { email: cleanEmail } });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar',
      });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const newUser = await User.create({
      nama_lengkap: cleanName,
      email: cleanEmail,
      password_hash,
      no_hp: cleanPhone,
      role: 'PEMBELI', // Dipaksa PEMBELI untuk registrasi mandiri
    });

    return res.status(201).json({
      success: true,
      message: 'Registrasi akun berhasil',
      data: sanitizeUser(newUser),
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar',
      });
    }
    return next(error);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email dan password wajib diisi',
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ where: { email: cleanEmail } });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah',
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah',
      });
    }

    const access_token = generateAccessToken(user);
    const refresh_token = generateRefreshToken(user);

    await user.update({ refresh_token });

    return res.status(200).json({
      success: true,
      message: 'Login berhasil',
      data: {
        access_token,
        refresh_token,
        role: user.role,
        user: sanitizeUser(user),
      },
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/auth/refresh
const refreshToken = async (req, res, next) => {
  try {
    const { refresh_token } = req.body || {};

    if (!refresh_token || typeof refresh_token !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Refresh token wajib dikirimkan',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(refresh_token, process.env.JWT_REFRESH_SECRET);
    } catch (error) {
      const message =
        error.name === 'TokenExpiredError'
          ? 'Refresh token sudah kedaluwarsa, silakan login ulang'
          : 'Refresh token tidak valid';

      return res.status(401).json({
        success: false,
        message,
      });
    }

    const user = await User.findByPk(decoded.id_user);
    if (!user || !user.refresh_token || user.refresh_token !== refresh_token) {
      return res.status(403).json({
        success: false,
        message: 'Refresh token tidak cocok atau sudah dicabut',
      });
    }

    const newAccessToken = generateAccessToken(user);

    return res.status(200).json({
      success: true,
      message: 'Access token berhasil diperbarui',
      data: {
        access_token: newAccessToken,
        role: user.role,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/auth/logout
const logout = async (req, res, next) => {
  try {
    await User.update(
      { refresh_token: null },
      { where: { id_user: req.user.id_user } }
    );

    return res.status(200).json({
      success: true,
      message: 'Logout berhasil',
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/auth/me
const getMe = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id_user, {
      attributes: [
        'id_user',
        'nama_lengkap',
        'email',
        'no_hp',
        'role',
        'created_at',
      ],
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Profil pengguna berhasil diambil',
      data: user,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  getMe,
};