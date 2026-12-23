const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'DailyBakery API',
    version: '1.0.0',
    description:
      'REST API manajemen pre-order DailyBakery (Auth JWT/RBAC, Produk, Jadwal PO, Transaksi Pesanan, Ulasan, dan Chatbot Gemini).',
  },
  servers: [
    {
      url: 'http://localhost:3000',
      description: 'Local Development Server',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  tags: [
    { name: 'System', description: 'Status server' },
    { name: 'Auth', description: 'Registrasi, login, refresh token, logout, profil' },
    { name: 'Products', description: 'Manajemen katalog produk roti' },
    { name: 'PO Schedules', description: 'Manajemen jadwal & kuota pre-order' },
    { name: 'Orders', description: 'Transaksi pesanan, kuota otomatis, dan bukti bayar' },
    { name: 'Reviews', description: 'Ulasan & rating produk' },
    { name: 'Chat', description: 'Asisten chatbot DailyBakery berbasis Gemini API' },
  ],
  paths: {
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Cek status server',
        responses: { 200: { description: 'Server aktif' } },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Registrasi akun pembeli baru',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nama_lengkap', 'email', 'password', 'no_hp'],
                properties: {
                  nama_lengkap: { type: 'string', example: 'Rachel Nova Sari' },
                  email: { type: 'string', example: 'pembeli@dailybakery.com' },
                  password: { type: 'string', example: 'password123' },
                  no_hp: { type: 'string', example: '081234567890' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Registrasi berhasil' },
          400: { description: 'Validasi gagal' },
          409: { description: 'Email sudah terdaftar' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login dan dapatkan access_token & refresh_token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'admin@dailybakery.com' },
                  password: { type: 'string', example: 'admin123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Login berhasil' },
          401: { description: 'Email atau password salah' },
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Perbarui access_token menggunakan refresh_token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refresh_token'],
                properties: { refresh_token: { type: 'string' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Token berhasil diperbarui' } },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Logout dan hapus refresh_token',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Logout berhasil' } },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Ambil profil pengguna yang sedang login',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Profil berhasil diambil' } },
      },
    },
    '/api/products': {
      get: {
        tags: ['Products'],
        summary: 'Lihat daftar produk (mendukung ?search= & ?kategori=)',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'kategori', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Daftar produk berhasil diambil' } },
      },
      post: {
        tags: ['Products'],
        summary: 'Tambah produk baru (ADMIN)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['nama_produk', 'kategori', 'harga'],
                properties: {
                  nama_produk: { type: 'string', example: 'Roti Cokelat Lumer' },
                  kategori: { type: 'string', example: 'ROTI_MANIS' },
                  harga: { type: 'number', example: 18000 },
                  deskripsi: { type: 'string', example: 'Roti lembut isi cokelat' },
                  is_available: { type: 'boolean', example: true },
                  foto: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Produk berhasil ditambahkan' },
          403: { description: 'Hanya ADMIN' },
        },
      },
    },
    '/api/products/{id}': {
      get: {
        tags: ['Products'],
        summary: 'Detail produk berdasarkan ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Detail produk ditemukan' },
          404: { description: 'Produk tidak ditemukan' },
        },
      },
      put: {
        tags: ['Products'],
        summary: 'Update produk (ADMIN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Produk berhasil diperbarui' } },
      },
      delete: {
        tags: ['Products'],
        summary: 'Hapus produk (ADMIN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Produk berhasil dihapus' } },
      },
    },
    '/api/po-schedules': {
      get: {
        tags: ['PO Schedules'],
        summary: 'Lihat daftar jadwal PO (mendukung ?status_po= & ?active=true)',
        parameters: [
          { name: 'status_po', in: 'query', schema: { type: 'string', enum: ['OPEN', 'CLOSED', 'FULL'] } },
          { name: 'active', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: { 200: { description: 'Daftar jadwal PO berhasil diambil' } },
      },
      post: {
        tags: ['PO Schedules'],
        summary: 'Buat jadwal pre-order baru (ADMIN)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nama_batch', 'batas_pemesanan', 'tanggal_pengambilan', 'kuota_maksimal'],
                properties: {
                  nama_batch: { type: 'string', example: 'PO Batch Akhir Tahun' },
                  batas_pemesanan: { type: 'string', example: '2026-12-28T17:00:00+07:00' },
                  tanggal_pengambilan: { type: 'string', example: '2026-12-30' },
                  kuota_maksimal: { type: 'integer', example: 30 },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Jadwal PO berhasil ditambahkan' } },
      },
    },
    '/api/po-schedules/{id}': {
      get: {
        tags: ['PO Schedules'],
        summary: 'Detail jadwal PO',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detail jadwal berhasil diambil' } },
      },
      put: {
        tags: ['PO Schedules'],
        summary: 'Update jadwal atau kuota PO (ADMIN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Jadwal PO berhasil diperbarui' } },
      },
      delete: {
        tags: ['PO Schedules'],
        summary: 'Hapus jadwal PO (ADMIN, jika belum ada pesanan)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Jadwal berhasil dihapus' },
          409: { description: 'Sudah memiliki pesanan' },
        },
      },
    },
    '/api/orders': {
      post: {
        tags: ['Orders'],
        summary: 'Buat pesanan pre-order baru (PEMBELI)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id_schedule', 'items'],
                properties: {
                  id_schedule: { type: 'integer', example: 1 },
                  catatan: { type: 'string', example: 'Diambil sore jam 16.00' },
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['id_product', 'jumlah'],
                      properties: {
                        id_product: { type: 'integer', example: 5 },
                        jumlah: { type: 'integer', example: 2 },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Pesanan berhasil dibuat' } },
      },
      get: {
        tags: ['Orders'],
        summary: 'Lihat daftar pesanan (PEMBELI milik sendiri, ADMIN semua)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status_pembayaran', in: 'query', schema: { type: 'string' } },
          { name: 'status_pesanan', in: 'query', schema: { type: 'string' } },
          { name: 'id_schedule', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Daftar pesanan berhasil diambil' } },
      },
    },
    '/api/orders/{id}': {
      get: {
        tags: ['Orders'],
        summary: 'Detail pesanan',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detail pesanan berhasil diambil' } },
      },
    },
    '/api/orders/{id}/payment-proof': {
      post: {
        tags: ['Orders'],
        summary: 'Upload bukti pembayaran (PEMBELI)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['bukti_bayar'],
                properties: {
                  bukti_bayar: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Bukti pembayaran berhasil diunggah' } },
      },
    },
    '/api/orders/{id}/verify-payment': {
      patch: {
        tags: ['Orders'],
        summary: 'Verifikasi pembayaran LUNAS / DITOLAK (ADMIN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status_pembayaran'],
                properties: {
                  status_pembayaran: { type: 'string', enum: ['LUNAS', 'DITOLAK'] },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Pembayaran berhasil diverifikasi' } },
      },
    },
    '/api/orders/{id}/status': {
      patch: {
        tags: ['Orders'],
        summary: 'Update status produksi pesanan (ADMIN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status_pesanan'],
                properties: {
                  status_pesanan: {
                    type: 'string',
                    enum: ['DIPROSES', 'SIAP_DIAMBIL', 'SELESAI', 'DIBATALKAN'],
                  },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Status pesanan diperbarui' } },
      },
    },
    '/api/orders/{id}/cancel': {
      patch: {
        tags: ['Orders'],
        summary: 'Batalkan pesanan sendiri sebelum dibayar/diproses (PEMBELI)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Pesanan dibatalkan & kuota dikembalikan' } },
      },
    },
    '/api/reviews': {
      get: {
        tags: ['Reviews'],
        summary: 'Lihat daftar ulasan (mendukung filter id_product, id_order, id_user, rating)',
        parameters: [
          { name: 'id_product', in: 'query', schema: { type: 'integer' } },
          { name: 'id_order', in: 'query', schema: { type: 'integer' } },
          { name: 'id_user', in: 'query', schema: { type: 'integer' } },
          { name: 'rating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } },
        ],
        responses: { 200: { description: 'Daftar ulasan berhasil diambil' } },
      },
      post: {
        tags: ['Reviews'],
        summary: 'Tambah ulasan untuk pesanan SELESAI (PEMBELI)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id_order', 'id_product', 'rating'],
                properties: {
                  id_order: { type: 'integer', example: 1 },
                  id_product: { type: 'integer', example: 5 },
                  rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
                  komentar: { type: 'string', example: 'Rotinya lembut dan cokelatnya lumer' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Ulasan berhasil ditambahkan' },
          409: { description: 'Ulasan duplikat' },
        },
      },
    },
    '/api/reviews/product/{id_product}': {
      get: {
        tags: ['Reviews'],
        summary: 'Lihat ulasan & rata-rata rating per produk',
        parameters: [{ name: 'id_product', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Ringkasan ulasan produk berhasil diambil' } },
      },
    },
    '/api/reviews/{id}': {
      get: {
        tags: ['Reviews'],
        summary: 'Detail ulasan berdasarkan ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detail ulasan berhasil diambil' } },
      },
      put: {
        tags: ['Reviews'],
        summary: 'Edit ulasan milik sendiri (PEMBELI)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Ulasan berhasil diperbarui' } },
      },
      delete: {
        tags: ['Reviews'],
        summary: 'Hapus ulasan (pemilik atau ADMIN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Ulasan berhasil dihapus' } },
      },
    },
    '/api/chat': {
      post: {
        tags: ['Chat'],
        summary: 'Kirim pesan ke chatbot asisten DailyBakery (Gemini)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['message'],
                properties: {
                  message: { type: 'string', example: 'Menu apa saja yang tersedia?' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Balasan chatbot berhasil dibuat' } },
      },
    },
  },
};

module.exports = swaggerDocument;