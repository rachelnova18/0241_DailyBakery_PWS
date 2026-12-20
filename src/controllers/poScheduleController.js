const { Op } = require('sequelize');
const { sequelize, PoSchedule, Order } = require('../models');

const VALID_STATUS_PO = ['OPEN', 'CLOSED', 'FULL'];
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

const parseDateOnly = (rawValue) => {
  if (typeof rawValue !== 'string') {
    return null;
  }
  const clean = rawValue.trim();
  if (!DATE_ONLY_REGEX.test(clean)) {
    return null;
  }

  const [year, month, day] = clean.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return clean;
};

const parseDateTime = (rawValue) => {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return null;
  }
  const normalized = rawValue.trim().replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const toJakartaDateString = (dateObj) => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(dateObj);
};

const formatSchedule = (schedule) => {
  const kuotaMaksimal = Number(schedule.kuota_maksimal);
  const kuotaTerisi = Number(schedule.kuota_terisi);

  return {
    id_schedule: schedule.id_schedule,
    nama_batch: schedule.nama_batch,
    batas_pemesanan: schedule.batas_pemesanan,
    tanggal_pengambilan: schedule.tanggal_pengambilan,
    kuota_maksimal: kuotaMaksimal,
    kuota_terisi: kuotaTerisi,
    sisa_kuota: Math.max(0, kuotaMaksimal - kuotaTerisi),
    status_po: schedule.status_po,
    created_at: schedule.created_at,
  };
};

// GET /api/po-schedules?status_po=OPEN&active=true
const getAllSchedules = async (req, res, next) => {
  try {
    const { status_po, active } = req.query;
    const where = {};

    let cleanStatus = null;
    if (typeof status_po === 'string' && status_po.trim()) {
      cleanStatus = status_po.trim().toUpperCase();
      if (!VALID_STATUS_PO.includes(cleanStatus)) {
        return res.status(400).json({
          success: false,
          message: `status_po tidak valid. Pilihan: ${VALID_STATUS_PO.join(', ')}`,
        });
      }
      where.status_po = cleanStatus;
    }

    if (active === 'true') {
      if (cleanStatus && cleanStatus !== 'OPEN') {
        return res.status(200).json({
          success: true,
          message: 'Daftar jadwal pre-order berhasil diambil',
          total: 0,
          data: [],
        });
      }
      where.status_po = 'OPEN';
      where.batas_pemesanan = { [Op.gt]: new Date() };
      where.kuota_terisi = { [Op.lt]: sequelize.col('kuota_maksimal') };
    }

    const schedules = await PoSchedule.findAll({
      where,
      order: [
        ['tanggal_pengambilan', 'ASC'],
        ['id_schedule', 'ASC'],
      ],
    });

    return res.status(200).json({
      success: true,
      message: 'Daftar jadwal pre-order berhasil diambil',
      total: schedules.length,
      data: schedules.map(formatSchedule),
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/po-schedules/:id
const getScheduleById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID jadwal tidak valid',
      });
    }

    const schedule = await PoSchedule.findByPk(id);
    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: 'Jadwal pre-order tidak ditemukan',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Detail jadwal pre-order berhasil diambil',
      data: formatSchedule(schedule),
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/po-schedules (Admin only)
const createSchedule = async (req, res, next) => {
  try {
    const {
      nama_batch,
      batas_pemesanan,
      tanggal_pengambilan,
      kuota_maksimal,
      status_po,
    } = req.body || {};

    if (typeof nama_batch !== 'string' || !nama_batch.trim()) {
      return res.status(400).json({
        success: false,
        message: 'nama_batch wajib diisi',
      });
    }

    const cleanBatch = nama_batch.trim();
    if (cleanBatch.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'nama_batch maksimal 100 karakter',
      });
    }

    const parsedBatas = parseDateTime(batas_pemesanan);
    if (!parsedBatas) {
      return res.status(400).json({
        success: false,
        message: 'batas_pemesanan wajib berupa tanggal/waktu yang valid (contoh: 2026-12-25T17:00:00+07:00)',
      });
    }

    if (parsedBatas <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'batas_pemesanan harus lebih besar dari waktu saat ini',
      });
    }

    const parsedPickup = parseDateOnly(tanggal_pengambilan);
    if (!parsedPickup) {
      return res.status(400).json({
        success: false,
        message: 'tanggal_pengambilan wajib berformat YYYY-MM-DD (contoh: 2026-12-27)',
      });
    }

    if (parsedPickup < toJakartaDateString(parsedBatas)) {
      return res.status(400).json({
        success: false,
        message: 'tanggal_pengambilan tidak boleh lebih awal dari tanggal batas_pemesanan',
      });
    }

    const parsedKuota = parsePositiveInt(kuota_maksimal);
    if (!parsedKuota) {
      return res.status(400).json({
        success: false,
        message: 'kuota_maksimal wajib berupa bilangan bulat lebih dari 0',
      });
    }

    let cleanStatus = 'OPEN';
    if (status_po !== undefined && status_po !== null && String(status_po).trim() !== '') {
      if (typeof status_po !== 'string') {
        return res.status(400).json({
          success: false,
          message: `status_po tidak valid. Pilihan: ${VALID_STATUS_PO.join(', ')}`,
        });
      }
      cleanStatus = status_po.trim().toUpperCase();
      if (!VALID_STATUS_PO.includes(cleanStatus)) {
        return res.status(400).json({
          success: false,
          message: `status_po tidak valid. Pilihan: ${VALID_STATUS_PO.join(', ')}`,
        });
      }
    }

    const newSchedule = await PoSchedule.create({
      nama_batch: cleanBatch,
      batas_pemesanan: parsedBatas,
      tanggal_pengambilan: parsedPickup,
      kuota_maksimal: parsedKuota,
      kuota_terisi: 0,
      status_po: cleanStatus,
    });

    return res.status(201).json({
      success: true,
      message: 'Jadwal pre-order berhasil ditambahkan',
      data: formatSchedule(newSchedule),
    });
  } catch (error) {
    return next(error);
  }
};

// PUT /api/po-schedules/:id (Admin only)
const updateSchedule = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID jadwal tidak valid',
      });
    }

    const schedule = await PoSchedule.findByPk(id);
    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: 'Jadwal pre-order tidak ditemukan',
      });
    }

    const body = req.body || {};
    const updates = {};

    if (body.nama_batch !== undefined) {
      if (typeof body.nama_batch !== 'string' || !body.nama_batch.trim()) {
        return res.status(400).json({
          success: false,
          message: 'nama_batch tidak boleh kosong',
        });
      }
      const cleanBatch = body.nama_batch.trim();
      if (cleanBatch.length > 100) {
        return res.status(400).json({
          success: false,
          message: 'nama_batch maksimal 100 karakter',
        });
      }
      updates.nama_batch = cleanBatch;
    }

    let nextBatas = new Date(schedule.batas_pemesanan);
    if (body.batas_pemesanan !== undefined) {
      const parsedBatas = parseDateTime(body.batas_pemesanan);
      if (!parsedBatas) {
        return res.status(400).json({
          success: false,
          message: 'batas_pemesanan harus berupa tanggal/waktu yang valid',
        });
      }
      updates.batas_pemesanan = parsedBatas;
      nextBatas = parsedBatas;
    }

    let nextPickup = schedule.tanggal_pengambilan;
    if (body.tanggal_pengambilan !== undefined) {
      const parsedPickup = parseDateOnly(body.tanggal_pengambilan);
      if (!parsedPickup) {
        return res.status(400).json({
          success: false,
          message: 'tanggal_pengambilan wajib berformat YYYY-MM-DD',
        });
      }
      updates.tanggal_pengambilan = parsedPickup;
      nextPickup = parsedPickup;
    }

    if (
      (body.batas_pemesanan !== undefined || body.tanggal_pengambilan !== undefined) &&
      nextPickup < toJakartaDateString(nextBatas)
    ) {
      return res.status(400).json({
        success: false,
        message: 'tanggal_pengambilan tidak boleh lebih awal dari tanggal batas_pemesanan',
      });
    }

    let nextKuotaMaksimal = Number(schedule.kuota_maksimal);
    const kuotaTerisi = Number(schedule.kuota_terisi);

    if (body.kuota_maksimal !== undefined) {
      const parsedKuota = parsePositiveInt(body.kuota_maksimal);
      if (!parsedKuota) {
        return res.status(400).json({
          success: false,
          message: 'kuota_maksimal wajib berupa bilangan bulat lebih dari 0',
        });
      }
      if (parsedKuota < kuotaTerisi) {
        return res.status(400).json({
          success: false,
          message: `kuota_maksimal tidak boleh lebih kecil dari kuota_terisi (${kuotaTerisi})`,
        });
      }
      updates.kuota_maksimal = parsedKuota;
      nextKuotaMaksimal = parsedKuota;
    }

    if (body.status_po !== undefined) {
      if (typeof body.status_po !== 'string' || !body.status_po.trim()) {
        return res.status(400).json({
          success: false,
          message: `status_po tidak boleh kosong. Pilihan: ${VALID_STATUS_PO.join(', ')}`,
        });
      }
      const cleanStatus = body.status_po.trim().toUpperCase();
      if (!VALID_STATUS_PO.includes(cleanStatus)) {
        return res.status(400).json({
          success: false,
          message: `status_po tidak valid. Pilihan: ${VALID_STATUS_PO.join(', ')}`,
        });
      }
      if (cleanStatus === 'OPEN' && kuotaTerisi >= nextKuotaMaksimal) {
        return res.status(400).json({
          success: false,
          message: 'Tidak dapat membuka kembali jadwal karena kuota sudah penuh',
        });
      }
      updates.status_po = cleanStatus;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada data yang diperbarui',
      });
    }

    await schedule.update(updates);

    return res.status(200).json({
      success: true,
      message: 'Jadwal pre-order berhasil diperbarui',
      data: formatSchedule(schedule),
    });
  } catch (error) {
    return next(error);
  }
};

// DELETE /api/po-schedules/:id (Admin only)
const deleteSchedule = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID jadwal tidak valid',
      });
    }

    const schedule = await PoSchedule.findByPk(id);
    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: 'Jadwal pre-order tidak ditemukan',
      });
    }

    const usedInOrder = await Order.findOne({
      where: { id_schedule: id },
      attributes: ['id_order'],
    });

    if (usedInOrder) {
      return res.status(409).json({
        success: false,
        message: 'Jadwal pre-order tidak dapat dihapus karena sudah memiliki pesanan',
      });
    }

    await schedule.destroy();

    return res.status(200).json({
      success: true,
      message: 'Jadwal pre-order berhasil dihapus',
    });
  } catch (error) {
    if (error.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(409).json({
        success: false,
        message: 'Jadwal pre-order tidak dapat dihapus karena masih memiliki data terkait',
      });
    }
    return next(error);
  }
};

module.exports = {
  getAllSchedules,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
};