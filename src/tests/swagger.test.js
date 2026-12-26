const request = require('supertest');
const app = require('../app');
const swaggerDocument = require('../docs/swagger');

describe('Swagger Documentation Tests', () => {
  it('spesifikasi OpenAPI 3.0 harus memiliki info, paths, dan bearerAuth', () => {
    expect(swaggerDocument.openapi).toBe('3.0.3');
    expect(swaggerDocument.info).toHaveProperty('title');
    expect(swaggerDocument.components.securitySchemes).toHaveProperty('bearerAuth');
    expect(Object.keys(swaggerDocument.paths).length).toBeGreaterThan(0);
  });

  it('GET /api-docs harus dapat diakses (200 atau redirect 301)', async () => {
    const res = await request(app).get('/api-docs');
    expect([200, 301]).toContain(res.statusCode);
  });
});