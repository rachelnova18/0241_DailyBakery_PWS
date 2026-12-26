const request = require('supertest');
const app = require('../app');

describe('DailyBakery API Basic & Security Tests', () => {
  it('GET /api/health harus mengembalikan status 200', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('success', true);
  });

  it('GET /api/auth/me tanpa token harus ditolak (401)', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.statusCode).toBe(401);
  });

  it('POST /api/auth/login dengan body kosong harus ditolak (400/422)', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect([400, 422]).toContain(res.statusCode);
  });

  it('GET /api/endpoint-tidak-ada harus mengembalikan 404', async () => {
    const res = await request(app).get('/api/endpoint-tidak-ada');
    expect(res.statusCode).toBe(404);
  });
});