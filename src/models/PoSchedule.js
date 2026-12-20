const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PoSchedule = sequelize.define(
  'PoSchedule',
  {
    id_schedule: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    nama_batch: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    batas_pemesanan: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    tanggal_pengambilan: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    kuota_maksimal: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    kuota_terisi: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    status_po: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'OPEN',
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    },
  },
  {
    tableName: 'po_schedules',
    freezeTableName: true,
    timestamps: false,
  }
);

module.exports = PoSchedule;