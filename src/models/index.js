const sequelize = require('../config/database');
const User = require('./User');
const Product = require('./Product');
const PoSchedule = require('./PoSchedule');
const Order = require('./Order');
const OrderItem = require('./OrderItem');
const Review = require('./Review');

// Relasi User - Order (1:N)
User.hasMany(Order, { foreignKey: 'id_user', as: 'orders' });
Order.belongsTo(User, { foreignKey: 'id_user', as: 'user' });

// Relasi PoSchedule - Order (1:N)
PoSchedule.hasMany(Order, { foreignKey: 'id_schedule', as: 'orders' });
Order.belongsTo(PoSchedule, { foreignKey: 'id_schedule', as: 'schedule' });

// Relasi Order - OrderItem - Product (1:N dan M:N)
Order.hasMany(OrderItem, { foreignKey: 'id_order', as: 'items' });
OrderItem.belongsTo(Order, { foreignKey: 'id_order', as: 'order' });

Product.hasMany(OrderItem, { foreignKey: 'id_product', as: 'orderItems' });
OrderItem.belongsTo(Product, { foreignKey: 'id_product', as: 'product' });

Order.belongsToMany(Product, {
  through: OrderItem,
  foreignKey: 'id_order',
  otherKey: 'id_product',
  as: 'products',
});
Product.belongsToMany(Order, {
  through: OrderItem,
  foreignKey: 'id_product',
  otherKey: 'id_order',
  as: 'orders',
});

// Relasi Review dengan Order, Product, dan User (1:N)
Order.hasMany(Review, { foreignKey: 'id_order', as: 'reviews' });
Review.belongsTo(Order, { foreignKey: 'id_order', as: 'order' });

Product.hasMany(Review, { foreignKey: 'id_product', as: 'reviews' });
Review.belongsTo(Product, { foreignKey: 'id_product', as: 'product' });

User.hasMany(Review, { foreignKey: 'id_user', as: 'reviews' });
Review.belongsTo(User, { foreignKey: 'id_user', as: 'user' });

module.exports = {
  sequelize,
  User,
  Product,
  PoSchedule,
  Order,
  OrderItem,
  Review,
};