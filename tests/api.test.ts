import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server.ts';

type AppContext = Awaited<ReturnType<typeof createApp>>;

describe('Belika Store API security, checkout, payment verification, and stock lifecycle', () => {
  let ctx: AppContext;
  let tempDir: string;
  let originalPasscode: string | undefined;
  let originalChapaKey: string | undefined;

  beforeEach(async () => {
    originalPasscode = process.env.BELIKA_ADMIN_PASSCODE;
    originalChapaKey = process.env.CHAPA_SECRET_KEY;
    delete process.env.CHAPA_SECRET_KEY;
    process.env.BELIKA_ADMIN_PASSCODE = 'belika-test-pass-2026';

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-api-test-'));
    ctx = await createApp({
      dbPath: path.join(tempDir, 'test.sqlite'),
      attachVite: false,
    });
  });

  afterEach(() => {
    ctx.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (originalPasscode === undefined) {
      delete process.env.BELIKA_ADMIN_PASSCODE;
    } else {
      process.env.BELIKA_ADMIN_PASSCODE = originalPasscode;
    }
    if (originalChapaKey === undefined) {
      delete process.env.CHAPA_SECRET_KEY;
    } else {
      process.env.CHAPA_SECRET_KEY = originalChapaKey;
    }
  });

  async function claimOwner(agent = request(ctx.app)) {
    const res = await agent
      .post('/api/auth/claim-owner')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Belika Owner',
        identifier: 'owner@belika.et',
        password: 'owner-password-123',
        passcode: 'belika-test-pass-2026',
      });
    expect(res.status).toBe(201);
    return res.body.token as string;
  }

  async function registerCustomer(identifier: string, name = 'Test Customer') {
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name,
        identifier,
        password: 'customer-password-123',
      });
    expect(res.status).toBe(201);
    return {
      token: res.body.token as string,
      user: res.body.user as { id: string; role: string },
    };
  }

  it('enforces owner activation passcode and blocks duplicate owner claim', async () => {
    const statusRes = await request(ctx.app).get('/api/auth/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.hasOwner).toBe(false);
    expect(statusRes.body.passcodeRequired).toBe(true);

    const wrongPass = await request(ctx.app)
      .post('/api/auth/claim-owner')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Attacker',
        identifier: 'attacker@belika.et',
        password: 'password-1234',
        passcode: 'wrong-passcode',
      });
    expect(wrongPass.status).toBe(403);

    const missingPass = await request(ctx.app)
      .post('/api/auth/claim-owner')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Attacker',
        identifier: 'attacker@belika.et',
        password: 'password-1234',
      });
    expect(missingPass.status).toBe(403);

    const ownerToken = await claimOwner();
    expect(ownerToken).toBeTruthy();

    const afterStatus = await request(ctx.app).get('/api/auth/status');
    expect(afterStatus.status).toBe(200);
    expect(afterStatus.body.hasOwner).toBe(true);

    const secondClaim = await request(ctx.app)
      .post('/api/auth/claim-owner')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Second Owner',
        identifier: 'second@belika.et',
        password: 'password-1234',
        passcode: 'belika-test-pass-2026',
      });
    expect(secondClaim.status).toBe(409);
  });

  it('protects admin, waitlist, support, AI catalog, and order cancellation with RBAC & ownership', async () => {
    await claimOwner();
    const custA = await registerCustomer('0911111111', 'Customer A');
    const custB = await registerCustomer('0922222222', 'Customer B');

    expect((await request(ctx.app).get('/api/export-project.zip')).status).toBe(403);
    expect((await request(ctx.app).get('/api/waitlist')).status).toBe(403);
    expect(
      (
        await request(ctx.app)
          .post('/api/waitlist/notify-batch')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ ids: ['wl-1'] })
      ).status,
    ).toBe(403);
    expect((await request(ctx.app).get('/api/support')).status).toBe(401);
    expect(
      (
        await request(ctx.app)
          .post('/api/ai/analyze-garment')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ imageBase64: 'data:image/png;base64,iVBORw0KGgo=' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(ctx.app)
          .post('/api/orders/BL-FAKE/cancel')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({})
      ).status,
    ).toBe(401);

    // Customer A cannot access staff endpoints
    expect(
      (
        await request(ctx.app)
          .get('/api/waitlist')
          .set('Authorization', `Bearer ${custA.token}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(ctx.app)
          .get('/api/export-project.zip')
          .set('Authorization', `Bearer ${custA.token}`)
      ).status,
    ).toBe(403);

    // Support messages are scoped to the authenticated customer contact
    const supA = await request(ctx.app)
      .post('/api/support')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Customer A',
        contact: '0911111111',
        topic: 'Size check',
        message: 'Does M fit regular?',
      });
    expect(supA.status).toBe(201);

    const readByB = await request(ctx.app)
      .get('/api/support')
      .set('Authorization', `Bearer ${custB.token}`);
    expect(readByB.status).toBe(200);
    expect(readByB.body.messages).toHaveLength(0);

    // Customer A places an order; Customer B cannot cancel it
    const orderRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Customer A',
        customerPhone: '0911111111',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [
          {
            productId: 'cargo',
            variantId: 'cargo-v0-0',
            quantity: 1,
          },
        ],
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id as string;

    const cancelByB = await request(ctx.app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${custB.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ reason: 'Not my order' });
    expect(cancelByB.status).toBe(403);
  });

  it('recomputes authoritative prices, promos, delivery fees, and enforces checkout idempotency', async () => {
    const cust = await registerCustomer('0933333333', 'Pricing Tester');
    const idemKey = 'checkout-idem-key-1';

    const forgedPayload = {
      customerName: 'Pricing Tester',
      customerPhone: '0933333333',
      fulfillment: 'delivery',
      deliveryCity: 'Addis Ababa',
      paymentMethod: 'cod',
      promoCode: 'BELIKA10',
      // Forged client totals that the server must ignore
      subtotal: 1,
      discountAmount: 9999,
      estimatedDeliveryFee: 0,
      total: 1,
      items: [
        {
          productId: 'cargo',
          variantId: 'cargo-v0-0',
          quantity: 1,
          unitPrice: 1,
        },
      ],
    };

    const first = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Idempotency-Key', idemKey)
      .send(forgedPayload);

    expect(first.status).toBe(201);
    // cargo = 4500 ETB; BELIKA10 = 10% (450 ETB) -> 4050 ETB; default Addis delivery under 5000 = 220 ETB -> total 4270 ETB
    expect(first.body.order.subtotal).toBe(4500);
    expect(first.body.order.discountAmount).toBe(450);
    expect(first.body.order.estimatedDeliveryFee).toBe(220);
    expect(first.body.order.total).toBe(4270);

    const replay = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Idempotency-Key', idemKey)
      .send(forgedPayload);

    expect(replay.status).toBe(200);
    expect(replay.body.deduplicated).toBe(true);
    expect(replay.body.order.id).toBe(first.body.order.id);
  });

  it('queues manual bank/Telebirr references for merchant review, prevents replay, and records merchant decisions', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0944444444', 'Payment Tester');

    const preCheck = await request(ctx.app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        paymentMethod: 'telebirr',
        paymentReference: 'FT261129ABCD',
        expectedAmount: 4350,
      });

    expect(preCheck.status).toBe(200);
    expect(preCheck.body.verified).toBe(false);
    expect(preCheck.body.queuedForMerchantReview).toBe(true);
    expect(preCheck.body.status).toBe('PendingReview');

    const orderRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Payment Tester',
        customerPhone: '0944444444',
        fulfillment: 'pickup',
        paymentMethod: 'telebirr',
        paymentReference: 'FT261129ABCD',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });

    expect(orderRes.status).toBe(201);
    expect(orderRes.body.order.paymentStatus).toBe('pending_merchant_review');

    // Duplicate reference check via /api/payments/verify must fail with 409
    const duplicateVerify = await request(ctx.app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        paymentMethod: 'telebirr',
        paymentReference: 'ft261129abcd',
        expectedAmount: 4500,
      });
    expect(duplicateVerify.status).toBe(409);

    // Duplicate reference order submission must fail with 409
    const duplicateOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Payment Tester 2',
        customerPhone: '0944444444',
        fulfillment: 'pickup',
        paymentMethod: 'telebirr',
        paymentReference: 'FT261129ABCD',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(duplicateOrder.status).toBe(409);

    // Merchant confirms payment receipt
    const decisionRes = await request(ctx.app)
      .post(`/api/orders/${orderRes.body.order.id}/payment-decision`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ decision: 'verified' });
    expect(decisionRes.status).toBe(200);
    expect(decisionRes.body.order.paymentStatus).toBe('merchant_verified');
  });

  it('enforces order state machine transitions and atomic stock deduction and restoration', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0955555555', 'Stock Tester');

    // Seed variant cargo-v0-0 starts at stock 4; order 3 units then another 2 units
    const orderOne = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Stock Tester',
        customerPhone: '0955555555',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 3 }],
      });
    expect(orderOne.status).toBe(201);

    const orderTwo = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Stock Tester',
        customerPhone: '0955555555',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 2 }],
      });
    expect(orderTwo.status).toBe(201);

    // Confirming orderOne deducts stock 4 -> 1
    const confirmOne = await request(ctx.app)
      .patch(`/api/orders/${orderOne.body.order.id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'confirmed' });
    expect(confirmOne.status).toBe(200);
    const cargoAfterConfirm = (confirmOne.body.products as Array<{ id: string; variants: Array<{ id: string; stock: number }> }>)
      .find((p) => p.id === 'cargo')
      ?.variants.find((v) => v.id === 'cargo-v0-0')?.stock;
    expect(cargoAfterConfirm).toBe(1);

    // Confirming orderTwo (qty 2 > remaining 1) must reject with 409
    const confirmTwo = await request(ctx.app)
      .patch(`/api/orders/${orderTwo.body.order.id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'confirmed' });
    expect(confirmTwo.status).toBe(409);

    // Customer cancels confirmed orderOne -> restores stock 1 -> 4
    const cancelOne = await request(ctx.app)
      .post(`/api/orders/${orderOne.body.order.id}/cancel`)
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ reason: 'Changed mind' });
    expect(cancelOne.status).toBe(200);
    const cargoAfterCancel = (cancelOne.body.products as Array<{ id: string; variants: Array<{ id: string; stock: number }> }>)
      .find((p) => p.id === 'cargo')
      ?.variants.find((v) => v.id === 'cargo-v0-0')?.stock;
    expect(cargoAfterCancel).toBe(4);

    // Now confirm and complete orderTwo, then verify completed -> cancelled returns 409
    const confirmTwoOk = await request(ctx.app)
      .patch(`/api/orders/${orderTwo.body.order.id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'confirmed' });
    expect(confirmTwoOk.status).toBe(200);

    const completeTwo = await request(ctx.app)
      .patch(`/api/orders/${orderTwo.body.order.id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed' });
    expect(completeTwo.status).toBe(200);

    const invalidCancelAfterComplete = await request(ctx.app)
      .patch(`/api/orders/${orderTwo.body.order.id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'cancelled' });
    expect(invalidCancelAfterComplete.status).toBe(409);
  });

  it('persists categories, staff stock adjustments with waitlist notifications, and verified product reviews in SQLite', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0966666666', 'Reviewer Tester');

    // 1. Categories CRUD
    const createCat = await request(ctx.app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Evening Linen',
        nameAm: 'የምሽት ሊነን',
        department: 'Women',
        subcategories: ['Kaftans'],
      });
    expect(createCat.status).toBe(201);
    const createdCatId = createCat.body.category.id as string;

    const listCats = await request(ctx.app).get('/api/categories');
    expect(listCats.status).toBe(200);
    expect((listCats.body.categories as Array<{ id: string }>).some((c) => c.id === createdCatId)).toBe(true);

    // 2. Stock adjustment 0 -> +2 notifies matching waitlist subscriber
    const adjustDown = await request(ctx.app)
      .post('/api/admin/stock-adjustments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', difference: -4, kind: 'sale' });
    expect(adjustDown.status).toBe(200);
    expect(adjustDown.body.newStock).toBe(0);

    const waitRes = await request(ctx.app)
      .post('/api/waitlist')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        productId: 'cargo',
        productName: 'Utility Ripstop Cargo Trousers',
        variantId: 'cargo-v0-0',
        size: 'M',
        color: 'Olive Green',
        email: 'waiter@belika.et',
        phone: '0966666666',
      });
    expect(waitRes.status).toBe(201);

    const restock = await request(ctx.app)
      .post('/api/admin/stock-adjustments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', difference: 2, kind: 'restock' });
    expect(restock.status).toBe(200);
    expect(restock.body.newStock).toBe(2);

    const waitlistList = await request(ctx.app)
      .get('/api/waitlist')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(waitlistList.status).toBe(200);
    const updatedWait = (waitlistList.body.waitlist as Array<{ id: string; status: string }>).find(
      (w) => w.id === waitRes.body.entry.id,
    );
    expect(updatedWait?.status).toBe('notified');

    // 3. Product review creation requires auth and checks completed order for verifiedPurchase
    const reviewRes = await request(ctx.app)
      .post('/api/products/cargo/reviews')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        rating: 5,
        fit: 'true-to-size',
        comment: 'Great fabric weight and clean tailoring.',
      });
    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.review.verifiedPurchase).toBe(false);
    expect(reviewRes.body.reviewCount).toBeGreaterThanOrEqual(1);
  });
});
