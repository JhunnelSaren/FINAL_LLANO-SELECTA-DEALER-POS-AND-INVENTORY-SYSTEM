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

        const deliveredBooking = await db.booking.findUnique({ where: { id: createdBookingId! } });
        expect(deliveredBooking?.status).toBe('Delivered');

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

        // 10. Submit reconciliation with cash variance -> Pending Approval, then Admin Approve & finalize
        const submitRecRes = await request(app)
          .post(`/api/reconciliation/${createdRunId}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            actualCashCounted: 50,
            discrepancyReason: 'Test cash variance before approval',
            approveException: false,
          });
        expect(submitRecRes.status).toBe(200);
        expect(submitRecRes.body.status).toBe('Pending Approval');
        const recId = submitRecRes.body.reconciliation?.id;
        expect(recId).toBeTruthy();

        const approveRecRes = await request(app)
          .post(`/api/reconciliation/${recId}/approve`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({});
        expect(approveRecRes.status).toBe(200);
        expect(approveRecRes.body.success).toBe(true);
        expect(approveRecRes.body.reconciliation?.status).toBe('Approved');

        const reconciledRun = await db.deliveryRun.findUnique({ where: { id: createdRunId } });
        expect(reconciledRun?.status).toBe('Reconciled');
        const closedProduct = await db.product.findUnique({ where: { id: testSku } });
        expect(closedProduct?.stock).toBe(0);
        expect(closedProduct?.reservedStock).toBe(0);
        const closeoutLedger = await db.inventoryLedger.findFirst({
          where: { productId: testSku, movementType: 'Delivery Closeout' },
        });
        expect(closeoutLedger).toBeTruthy();

        // 11. Staff Performance report counts bookings made by bookerName
        const staffPerfRes = await request(app)
          .get('/api/reports/staff-performance')
          .set('Authorization', `Bearer ${adminToken}`);
        expect(staffPerfRes.status).toBe(200);
        const bookerStat = (staffPerfRes.body.staff || []).find((s: any) => s.name === 'Test Booker');
        expect(bookerStat).toBeTruthy();
        expect(bookerStat.bookings).toBeGreaterThanOrEqual(1);

        // 12. Monthly Sales Quota and Dashboard reflect delivered booking sales (5 x ₱120 = ₱600)
        const quotaRes = await request(app)
          .get('/api/quota')
          .set('Authorization', `Bearer ${adminToken}`);
        expect(quotaRes.status).toBe(200);
        expect(quotaRes.body.deliveredSales).toBeGreaterThanOrEqual(600);
        expect(quotaRes.body.achieved).toBeGreaterThanOrEqual(600);

        const dashRes = await request(app)
          .get('/api/dashboard')
          .set('Authorization', `Bearer ${adminToken}`);
        expect(dashRes.status).toBe(200);
        expect(dashRes.body.metrics?.quota?.achieved).toBe(quotaRes.body.achieved);
        expect(dashRes.body.metrics?.quota?.percentage).toBe(quotaRes.body.percentage);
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

  it('allows Admin to grant or stop Staff module access dynamically', async () => {
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'admin', password: 'admin123' });
    const adminToken = adminLogin.body.token;

    const staffLogin = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'staff', password: 'staff123' });
    const staffToken = staffLogin.body.token;
    const staffId = staffLogin.body.user.id;
    const originalUser = await db.user.findUnique({ where: { id: staffId }, select: { permissions: true } });

    try {
      // Grant stores-freezers and stop orders-delivery for staff
      const grantRes = await request(app)
        .put(`/api/users/${staffId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ permissions: ['dashboard', 'stores-freezers'] });
      expect(grantRes.status).toBe(200);
      expect(grantRes.body.permissions).toEqual(['dashboard', 'stores-freezers']);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.permissions).toEqual(['dashboard', 'stores-freezers']);

      // Stopped module returns 403
      const blockedBookings = await request(app)
        .get('/api/bookings')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(blockedBookings.status).toBe(403);

      // Granted module returns 200
      const allowedFreezers = await request(app)
        .get('/api/freezers')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(allowedFreezers.status).toBe(200);
      expect(Array.isArray(allowedFreezers.body)).toBe(true);
    } finally {
      await db.user.update({
        where: { id: staffId },
        data: { permissions: originalUser?.permissions ?? null },
      }).catch(() => {});
    }
  }, 15000);

  it('supports Dealer Bodega Freezers and returns pulled-out freezers with deployment history', async () => {
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'admin', password: 'admin123' });
    const adminToken = adminLogin.body.token;

    const customer = await db.customer.findFirst({ where: { status: 'Active' } });
    expect(customer).toBeTruthy();
    const origSerial = customer!.freezerSerial;
    const stamp = Date.now();
    let personalFreezerId: string | null = null;
    let storeFreezerId: string | null = null;

    try {
      // 1. Register a freezer for Dealer Personal Use (goes to Dealer Bodega Freezers)
      const personalRes = await request(app)
        .post('/api/freezers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          serialNumber: `PERS-${stamp}`,
          barcode: `BC-PERS-${stamp}`,
          model: 'Selecta Bodega 300L',
          area: 'Valencia',
          status: 'Dealer Personal Use',
        });
      expect(personalRes.status).toBe(201);
      personalFreezerId = personalRes.body.id;
      expect(personalRes.body.assignedStoreId).toBeNull();
      expect(personalRes.body.status).toBe('Dealer Personal Use');

      // 2. Register a store-assigned freezer, then Pull Out back to Dealer Bodega Freezers
      const assignedRes = await request(app)
        .post('/api/freezers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          serialNumber: `STR-${stamp}`,
          barcode: `BC-STR-${stamp}`,
          model: 'Selecta Store 200L',
          area: customer!.area,
          assignedStoreId: customer!.id,
        });
      expect(assignedRes.status).toBe(201);
      storeFreezerId = assignedRes.body.id;
      expect(assignedRes.body.assignedStoreId).toBe(customer!.id);
      expect(assignedRes.body.status).toBe('Active');

      const pullOutRes = await request(app)
        .post(`/api/freezers/${storeFreezerId}/pull-out`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Store relocated; returned to Dealer Bodega' });
      expect(pullOutRes.status).toBe(200);
      expect(pullOutRes.body.assignedStoreId).toBeNull();
      expect(pullOutRes.body.status).toBe('Returned');

      // 3. Verify GET /api/freezers returns deployment + pull-out history intact
      const listRes = await request(app)
        .get('/api/freezers')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(listRes.status).toBe(200);
      const pulledFreezer = listRes.body.find((f: any) => f.id === storeFreezerId);
      expect(pulledFreezer).toBeTruthy();
      expect(pulledFreezer.assignedStoreId).toBeNull();
      expect(pulledFreezer.transactions.some((t: any) => t.action === 'Assigned')).toBe(true);
      expect(pulledFreezer.transactions.some((t: any) => t.action === 'Pull Out' && t.fromStoreName === customer!.storeName && t.toStoreName === 'Dealer Bodega Freezers')).toBe(true);
    } finally {
      if (personalFreezerId) {
        await db.freezerTransaction.deleteMany({ where: { freezerId: personalFreezerId } }).catch(() => {});
        await db.freezer.deleteMany({ where: { id: personalFreezerId } }).catch(() => {});
      }
      if (storeFreezerId) {
        await db.freezerTransaction.deleteMany({ where: { freezerId: storeFreezerId } }).catch(() => {});
        await db.freezer.deleteMany({ where: { id: storeFreezerId } }).catch(() => {});
      }
      await db.customer.update({ where: { id: customer!.id }, data: { freezerSerial: origSerial } }).catch(() => {});
    }
  }, 15000);

  it('supports Selecta POS Quota updates, entries, and all Reports endpoints including Excel exports', async () => {
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'admin', password: 'admin123' });
    const adminToken = adminLogin.body.token;
    const testMonth = '2099-12';

    try {
      const getQuotaRes = await request(app)
        .get(`/api/quota?month=${testMonth}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(getQuotaRes.status).toBe(200);
      expect(getQuotaRes.body.monthYear).toBe(testMonth);

      const targetRes = await request(app)
        .post('/api/quota/target')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ monthYear: testMonth, targetAmount: 500000 });
      expect(targetRes.status).toBe(200);
      expect(Number(targetRes.body.targetAmount)).toBe(500000);

      const entryRes = await request(app)
        .post('/api/quota/entry')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          monthYear: testMonth,
          selectaPosRef: 'POS-ZREAD-TEST-001',
          amount: 125000,
          entryDate: '2099-12-06',
          remarks: 'Integration test POS entry',
        });
      expect(entryRes.status).toBe(201);
      expect(Number(entryRes.body.quota?.recordedSales)).toBe(125000);
      expect(entryRes.body.percentage).toBe(25);
      expect(entryRes.body.remaining).toBe(375000);

      const endpoints = [
        '/api/reports/sales',
        '/api/reports/fulfillment',
        '/api/reports/receivables',
        '/api/reports/cash-discrepancies',
        '/api/reports/freezer-compliance',
        '/api/reports/staff-performance',
      ];
      for (const endpoint of endpoints) {
        const jsonRes = await request(app).get(endpoint).set('Authorization', `Bearer ${adminToken}`);
        expect(jsonRes.status).toBe(200);

        const xlsxRes = await request(app)
          .get(`${endpoint}?exportExcel=true`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(xlsxRes.status).toBe(200);
        expect(xlsxRes.headers['content-type']).toContain('spreadsheetml.sheet');
      }
    } finally {
      await db.selectaPosQuota.deleteMany({ where: { monthYear: testMonth } }).catch(() => {});
    }
  }, 15000);
});
