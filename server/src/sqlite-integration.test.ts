import { describe, it, expect, vi } from 'vitest';

vi.hoisted(() => {
  process.env.DB_PROVIDER = 'sqlite';
});

import request from 'supertest';
import app from './index.js';
import db from './db.js';

describe('SQLite & System Endpoints Verification', () => {
  it('loads database with SQLite records', async () => {
    const productCount = await db.product.count();
    const userCount = await db.user.count();
    expect(productCount).toBeGreaterThan(0);
    expect(userCount).toBeGreaterThan(0);
  });

  it('serves header and location branding', async () => {
    const res = await request(app).get('/api/settings/login-page');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('copyrightText');
    expect(res.body).toHaveProperty('footerAddress');
  });

  it('authenticates admin and staff users', async () => {
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'admin', password: 'admin123' });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toHaveProperty('token');
    expect(adminRes.body.user.role).toBe('Admin');

    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'staff', password: 'staff123' });
    expect(staffRes.status).toBe(200);
    expect(staffRes.body).toHaveProperty('token');
    expect(staffRes.body.user.role).toBe('Staff');
  });

  it('handles forgot-password recovery endpoint', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'admin@llanoselecta.ph' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body).toHaveProperty('message');
  });

  it('handles stock adjustment requests flow with Admin permission', async () => {
    // 1. Staff logs in
    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'staff', password: 'staff123' });
    const staffToken = staffRes.body.token;

    // 2. Staff requests permission to adjust stock
    const products = await db.product.findMany({ take: 1 });
    expect(products.length).toBeGreaterThan(0);
    const testProduct = products[0];

    const reqRes = await request(app)
      .post('/api/inventory/adjustment-requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        productId: testProduct.id,
        requestedChange: 2,
        reason: 'Physical count check during testing',
        notes: 'Verified against freezer tray',
      });
    expect([200, 201]).toContain(reqRes.status);
    expect(reqRes.body.success).toBe(true);
    const requestId = reqRes.body.request?.id || reqRes.body.requestId;

    // 3. Admin logs in
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'admin', password: 'admin123' });
    const adminToken = adminRes.body.token;

    // 4. Admin lists requests
    const listRes = await request(app)
      .get('/api/inventory/adjustment-requests')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body)).toBe(true);

    // 5. Admin approves or denies request if ID is present
    if (requestId) {
      const approveRes = await request(app)
        .post(`/api/inventory/adjustment-requests/${requestId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ notes: 'Verified and approved by Admin' });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.success).toBe(true);
    }
  });

  it('allows zero-stock booking, blocks dispatch until stock is received, and supports multiple receipt photos', async () => {
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'admin', password: 'admin123' });
    const adminToken = adminRes.body.token;

    const testSku = `TEST-ZERO-${Date.now()}`;
    const testCat = 'TEST CATEGORY';
    let createdBookingId: string | null = null;
    let createdRunId: string | null = null;
    let createdReceivingId: string | null = null;
    let uploadedPhotoPaths: string[] = [];

    try {
      // 1. Admin adds a new product with a new category and no stock fields
      const prodRes = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          sku: testSku,
          name: 'Test Zero Stock Ice Cream',
          category: testCat,
          flavor: 'Test Flavor',
          dealerPrice: 100,
          sellingPrice: 120,
        });
      expect(prodRes.status).toBe(201);
      expect(prodRes.body.stock).toBe(0);
      expect(prodRes.body.category).toBe(testCat);

      // 2. Find an active customer
      const customer = await db.customer.findFirst({ where: { status: 'Active' } });
      expect(customer).toBeTruthy();
      const origCustomerBalance = Number(customer!.currentBalance);

      try {
        // 3. Create a booking even though stock is 0
        const bookingRes = await request(app)
          .post('/api/bookings')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            customerId: customer!.id,
            area: customer!.area,
            bookingDate: new Date().toISOString(),
            bookerName: 'Test Booker',
            items: [{ productId: testSku, quantity: 5 }],
          });
        expect(bookingRes.status).toBe(201);
        createdBookingId = bookingRes.body.id;

        // 4. Prepare delivery run
        const runRes = await request(app)
          .post('/api/delivery')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            area: customer!.area,
            route: customer!.area,
            deliveryDate: new Date().toISOString(),
            driver: 'Test Driver',
            loader1: 'Loader A',
            loader2: 'Loader B',
            bookingIds: [createdBookingId],
          });
        expect(runRes.status).toBe(201);
        createdRunId = runRes.body.id;
        const stopId = runRes.body.stops?.[0]?.id;
        const deliveryItemId = runRes.body.stops?.[0]?.items?.[0]?.id;
        expect(stopId).toBeTruthy();
        expect(deliveryItemId).toBeTruthy();

        // 5. Dispatch MUST be blocked because stock is 0
        const blockedDispatch = await request(app)
          .post(`/api/delivery/${createdRunId}/dispatch`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({});
        expect(blockedDispatch.status).toBe(400);
        expect(blockedDispatch.body.shortages?.length).toBe(1);
        expect(blockedDispatch.body.shortages[0].available).toBe(0);

        // 6. Receive stock with MULTIPLE receipt photos
        const fakePng = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex');
        const rcvRes = await request(app)
          .post('/api/receiving')
          .set('Authorization', `Bearer ${adminToken}`)
          .field('poNumber', `PO-${Date.now()}`)
          .field('truckPlate', 'VAN-101')
          .field('receiverName', 'Test Receiver')
          .field('checkerName', 'Test Checker')
          .field('arrivalDate', new Date().toISOString())
          .field('items', JSON.stringify([{ productId: testSku, expectedQty: 5, receivedGoodQty: 5, damagedMeltedQty: 0, missingQty: 0 }]))
          .attach('receiptPhotos', fakePng, 'receipt1.png')
          .attach('receiptPhotos', fakePng, 'receipt2.png');
        expect(rcvRes.status).toBe(201);
        createdReceivingId = rcvRes.body.id;
        expect(Array.isArray(rcvRes.body.receiptPhotoPaths)).toBe(true);
        expect(rcvRes.body.receiptPhotoPaths.length).toBe(2);
        uploadedPhotoPaths = rcvRes.body.receiptPhotoPaths;

        // 7. Now Dispatch MUST succeed and reserve stock cleanly
        const okDispatch = await request(app)
          .post(`/api/delivery/${createdRunId}/dispatch`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({});
        expect(okDispatch.status).toBe(200);
        expect(okDispatch.body.success).toBe(true);

        const updatedProd = await db.product.findUnique({ where: { id: testSku } });
        expect(updatedProd?.stock).toBe(5);
        expect(updatedProd?.reservedStock).toBe(5);

        // 8. Save Delivery Record on the stop (batch transaction) and verify run completes
        const recordRes = await request(app)
          .post(`/api/delivery/stops/${stopId}/record`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            recipientName: 'Store Receiver',
            boAmount: 0,
            items: [{ id: deliveryItemId, acceptedQty: 5 }],
          });
        expect(recordRes.status).toBe(200);
        expect(recordRes.body.success).toBe(true);
        expect(recordRes.body.stop?.status).toBe('Delivered');
        expect(recordRes.body.invoice?.id).toBeTruthy();

        const completedRun = await db.deliveryRun.findUnique({ where: { id: createdRunId } });
        expect(completedRun?.status).toBe('Delivered');

        // 9. Staff can record payment on the generated invoice in Receipts & Customer Bills
        const staffRes = await request(app)
          .post('/api/auth/login')
          .send({ usernameOrEmail: 'staff', password: 'staff123' });
        const staffToken = staffRes.body.token;
        const payRes = await request(app)
          .post(`/api/invoices/${recordRes.body.invoice.id}/payments`)
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ amount: 100, paymentMethod: 'Cash' });
        expect(payRes.status).toBe(201);
        expect(Number(payRes.body.payment?.amount)).toBe(100);
      } finally {
        await db.customer.update({ where: { id: customer!.id }, data: { currentBalance: origCustomerBalance } }).catch(() => {});
      }
    } finally {
      if (createdRunId) await db.deliveryRun.deleteMany({ where: { id: createdRunId } }).catch(() => {});
      if (createdBookingId) await db.booking.deleteMany({ where: { id: createdBookingId } }).catch(() => {});
      if (createdReceivingId) await db.stockReceiving.deleteMany({ where: { id: createdReceivingId } }).catch(() => {});
      await db.inventoryLedger.deleteMany({ where: { productId: testSku } }).catch(() => {});
      await db.product.deleteMany({ where: { id: testSku } }).catch(() => {});
      const fs = await import('node:fs');
      const path = await import('node:path');
      for (const rel of uploadedPhotoPaths) {
        if (rel.startsWith('/uploads/')) {
          const filename = rel.slice('/uploads/'.length);
          for (const dir of [path.resolve(process.cwd(), 'uploads'), path.resolve(process.cwd(), '../uploads')]) {
            const target = path.join(dir, filename);
            if (fs.existsSync(target)) fs.unlinkSync(target);
          }
        }
      }
    }
  }, 20000);
});
