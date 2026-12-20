const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Product = sequelize.define(
  'Product',
  {
    id_product: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    nama_produk: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    kategori: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    deskripsi: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    harga: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    foto_url: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    is_available: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    },
  },
  {
    tableName: 'products',
    freezeTableName: true,
    timestamps: false,
  }
);

module.exports = Product;