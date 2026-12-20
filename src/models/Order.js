const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Order = sequelize.define(
  'Order',
  {
    id_order: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    kode_invoice: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
    },
    id_user: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    id_schedule: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    total_harga: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    catatan: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    bukti_bayar_url: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    status_pembayaran: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'BELUM_BAYAR',
    },
    status_pesanan: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'MENUNGGU_BAYAR', // Mengikuti default tabel DB aktual di pgAdmin
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    },
  },
  {
    tableName: 'orders',
    freezeTableName: true,
    timestamps: false,
  }
);

module.exports = Order;