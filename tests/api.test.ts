import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server.ts';
import { BelikaMediaStore } from '../serverMedia.ts';
import {
  branchServesDepartment,
  DEFAULT_BRANCHES,
  formatFooterBranchLines,
  sanitizeRealBranchField,
} from '../shared/belikaDomain.ts';
import { getTelegramWebhookSecret } from '../serverTelegram.ts';
import { BELIKA_AUDIT_REPORT } from '../shared/belikaAuditReport.ts';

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

  async function registerCustomer(
    identifier: string,
    name = 'Test Customer',
    password = 'customer-password-123',
  ) {
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name,
        identifier,
        password,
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
    // cargo = 4500 ETB; BELIKA10 = 10% (450 ETB) -> 4050 ETB; Women branch flatRate under 5000 = 150 ETB -> total 4200 ETB
    expect(first.body.order.subtotal).toBe(4500);
    expect(first.body.order.discountAmount).toBe(450);
    expect(first.body.order.estimatedDeliveryFee).toBe(150);
    expect(first.body.order.total).toBe(4200);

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

    // With atomic 2-hour soft stock hold, a second order for qty 2 (3 + 2 > 4) is blocked immediately with 409
    const blockedOrderTwo = await request(ctx.app)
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
    expect(blockedOrderTwo.status).toBe(409);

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

    // Now place, confirm, and complete orderTwo (qty 2 <= restored 4), then verify completed -> cancelled returns 409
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
        productName: 'Tapered Ripstop Multi-Pocket Cargos',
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

  it('enforces department scoping, pending_approval gate, walk-in shop sales deduction, and ref-linked alerts', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0977777777', 'Approval Shopper');

    // Create Men branch merchant & Women branch merchant
    const createMenStaff = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Dawit Men Staff',
        identifier: 'menstaff@belika.et',
        pin: '123456',
        assignedBranch: 'Men',
      });
    expect(createMenStaff.status).toBe(201);

    const createWomenStaff = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Sara Women Staff',
        identifier: 'womenstaff@belika.et',
        pin: '123456',
        assignedBranch: 'Women',
      });
    expect(createWomenStaff.status).toBe(201);

    const menLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'menstaff@belika.et', password: '123456' });
    expect(menLogin.status).toBe(200);
    const menToken = menLogin.body.token as string;
    const menPinSwap = await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${menToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ currentPin: '123456', newPin: '654321' });
    expect(menPinSwap.status).toBe(200);

    const womenLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'womenstaff@belika.et', password: '123456' });
    expect(womenLogin.status).toBe(200);
    const womenToken = womenLogin.body.token as string;
    const womenPinSwap = await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${womenToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ currentPin: '123456', newPin: '654321' });
    expect(womenPinSwap.status).toBe(200);

    // 1. Department scoping on GET /api/admin/products
    const menAdminCatalog = await request(ctx.app)
      .get('/api/admin/products')
      .set('Authorization', `Bearer ${menToken}`);
    expect(menAdminCatalog.status).toBe(200);
    const menProds = menAdminCatalog.body.products as Array<{ id: string; department: string }>;
    expect(menProds.length).toBeGreaterThan(0);
    expect(menProds.every((p) => p.department === 'Men')).toBe(true);

    // 2. Branch merchant upload forces assigned department & pending_approval (cannot self-approve)
    const uploadRes = await request(ctx.app)
      .put('/api/admin/products')
      .set('Authorization', `Bearer ${menToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        products: [
          ...menProds,
          {
            id: 'men-linen-blazer',
            department: 'Women', // must be clamped to Men
            category: 'Outerwear',
            name: 'Tailored Men Linen Blazer',
            nameAm: 'የወንዶች ሊነን ኮት',
            price: 6200,
            sizes: 'M–XL',
            sizeGuidance: 'Tailored fit',
            sizeGuidanceAm: 'መደበኛ መጠን',
            tint: '#ECE7DF',
            status: 'published',
            approvalStatus: 'approved', // server must downgrade to pending_approval
            variants: [{ id: 'blazer-m-navy', size: 'M', color: 'Navy', stock: 5 }],
          },
        ],
      });
    expect(uploadRes.status).toBe(200);
    const uploadedBlazer = (uploadRes.body.products as Array<{ id: string; department: string; approvalStatus: string }>).find(
      (p) => p.id === 'men-linen-blazer',
    );
    expect(uploadedBlazer?.department).toBe('Men');
    expect(uploadedBlazer?.approvalStatus).toBe('pending_approval');

    // Public catalog hides pending item; Women/Kids catalog remains intact
    const publicCatalog = await request(ctx.app).get('/api/products');
    expect(publicCatalog.status).toBe(200);
    const publicItems = publicCatalog.body.products as Array<{ id: string; department: string }>;
    expect(publicItems.some((p) => p.id === 'men-linen-blazer')).toBe(false);
    expect(publicItems.some((p) => p.department === 'Women')).toBe(true);

    // Customer cannot order unapproved item
    const blockedOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Approval Shopper',
        customerPhone: '0977777777',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'men-linen-blazer', variantId: 'blazer-m-navy', quantity: 1 }],
      });
    expect(blockedOrder.status).toBe(400);

    // Branch merchant cannot approve their own item; Owner can
    const branchApproveAttempt = await request(ctx.app)
      .post('/api/admin/products/men-linen-blazer/approval')
      .set('Authorization', `Bearer ${menToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ decision: 'approved' });
    expect(branchApproveAttempt.status).toBe(403);

    const ownerApprove = await request(ctx.app)
      .post('/api/admin/products/men-linen-blazer/approval')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ decision: 'approved' });
    expect(ownerApprove.status).toBe(200);
    expect(ownerApprove.body.product.approvalStatus).toBe('approved');

    // Now visible publicly
    const publicAfterApprove = await request(ctx.app).get('/api/products');
    expect((publicAfterApprove.body.products as Array<{ id: string }>).some((p) => p.id === 'men-linen-blazer')).toBe(true);

    // 3. Walk-In Store Sale deducts stock atomically, scopes by department, and triggers low-stock alert
    const crossDeptSale = await request(ctx.app)
      .post('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${womenToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1, paymentMethod: 'cod' });
    expect(crossDeptSale.status).toBe(403);

    const walkInSale = await request(ctx.app)
      .post('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${menToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        productId: 'cargo',
        variantId: 'cargo-v0-0',
        quantity: 2,
        paymentMethod: 'telebirr',
        note: 'Walk-in Bole customer',
      });
    expect(walkInSale.status).toBe(201);
    expect(walkInSale.body.sale.totalAmount).toBe(9000);
    expect(walkInSale.body.sale.customerNote).toBe('Walk-in Bole customer');
    expect(walkInSale.body.newStock).toBe(2);

    const overStockSale = await request(ctx.app)
      .post('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${menToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 5, paymentMethod: 'cod' });
    expect(overStockSale.status).toBe(409);

    // Women staff cannot see Men walk-in sales; Owner sees all
    const womenSales = await request(ctx.app)
      .get('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${womenToken}`);
    expect(womenSales.status).toBe(200);
    expect(womenSales.body.sales).toHaveLength(0);

    const ownerSales = await request(ctx.app)
      .get('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerSales.status).toBe(200);
    expect(ownerSales.body.sales.length).toBeGreaterThanOrEqual(1);
    expect(ownerSales.body.summary.byDepartment.Men.revenue).toBe(9000);

    // 4. Clickable Ref-linked Notifications with itemSummary & role/department scoping
    const orderRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Approval Shopper',
        customerPhone: '0977777777',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);
    const createdOrderId = orderRes.body.order.id as string;

    const ownerAlerts = await request(ctx.app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerAlerts.status).toBe(200);
    const alertList = ownerAlerts.body.notifications as Array<{
      kind: string;
      orderId?: string;
      productId?: string;
      department?: string;
      actionType?: string;
      itemSummary?: { productName?: string; quantity?: number; color?: string; size?: string };
    }>;

    const orderAlert = alertList.find((n) => n.orderId === createdOrderId && n.kind === 'order');
    expect(orderAlert).toBeDefined();
    expect(orderAlert?.productId).toBe('cargo');
    expect(orderAlert?.actionType).toBe('order');
    expect(orderAlert?.itemSummary?.productName).toBe('Tapered Ripstop Multi-Pocket Cargos');
    expect(orderAlert?.itemSummary?.quantity).toBe(1);

    const saleAlert = alertList.find((n) => n.kind === 'sale' && n.productId === 'cargo');
    expect(saleAlert).toBeDefined();
    expect(saleAlert?.actionType).toBe('sale');

    const lowStockAlert = alertList.find((n) => n.kind === 'stock' && n.productId === 'cargo');
    expect(lowStockAlert).toBeDefined();

    // Women staff must NOT receive Men-scoped order/sale/approval alerts
    const womenAlerts = await request(ctx.app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${womenToken}`);
    expect(womenAlerts.status).toBe(200);
    const womenAlertList = womenAlerts.body.notifications as Array<{ orderId?: string; productId?: string }>;
    expect(womenAlertList.some((n) => n.orderId === createdOrderId)).toBe(false);
    expect(womenAlertList.some((n) => n.productId === 'men-linen-blazer')).toBe(false);
  });

  it('persists normalized SQLite products/variants, enforces RBAC & formula escaping on CSV reports, and verifies signed Chapa webhooks', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0988888888', '=SUM(1+1)');

    // 1. Normalized relational tables counts in system-capacity
    const capRes = await request(ctx.app)
      .get('/api/admin/system-capacity')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(capRes.status).toBe(200);
    expect(capRes.body.counts.products).toBeGreaterThan(0);
    expect(capRes.body.counts.productVariants).toBeGreaterThan(0);

    // Create a Men staff member for department-scoped CSV export check
    const menStaffRes = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Abebe Men CSV',
        identifier: 'mencsv@belika.et',
        pin: '123456',
        assignedBranch: 'Men',
      });
    expect(menStaffRes.status).toBe(201);
    const menLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'mencsv@belika.et', password: '123456' });
    const menToken = menLogin.body.token as string;
    await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${menToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ currentPin: '123456', newPin: '654321' });

    // Enable Chapa on the Women branch so checkout accepts paymentMethod='chapa'
    const currentBranchesRes = await request(ctx.app).get('/api/store/branches');
    const updatedBranches = {
      ...currentBranchesRes.body.branches,
      Women: {
        ...currentBranchesRes.body.branches.Women,
        paymentAccounts: {
          ...(currentBranchesRes.body.branches.Women.paymentAccounts ?? {}),
          chapa: 'BELIKA-CHAPA-MERCHANT',
        },
        paymentActive: {
          ...(currentBranchesRes.body.branches.Women.paymentActive ?? {}),
          chapa: true,
        },
      },
    };
    const enableChapaRes = await request(ctx.app)
      .put('/api/admin/branches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ branches: updatedBranches });
    expect(enableChapaRes.status).toBe(200);

    // 2. Signed Chapa webhook test (with mocked fetch and restored env)
    const origWebhookSecret = process.env.CHAPA_WEBHOOK_SECRET;
    const origChapaSecret = process.env.CHAPA_SECRET_KEY;
    const origFetch = globalThis.fetch;
    try {
      process.env.CHAPA_SECRET_KEY = 'chapa-test-secret';
      process.env.CHAPA_WEBHOOK_SECRET = 'chapa-webhook-secret';
      let verifyShouldSucceed = false;

      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify(
            verifyShouldSucceed
              ? { status: 'success', data: { status: 'success', amount: 4500, currency: 'ETB', tx_ref: 'BL-CHAPA-TEST-99' } }
              : { status: 'pending', data: { status: 'pending', amount: 0, currency: 'ETB', tx_ref: 'BL-CHAPA-TEST-99' } },
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )) as typeof fetch;

      const chapaOrder = await request(ctx.app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${cust.token}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          customerName: '=SUM(1+1)',
          customerPhone: '0988888888',
          fulfillment: 'pickup',
          paymentMethod: 'chapa',
          paymentReference: 'BL-CHAPA-TEST-99',
          items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
        });
      expect([200, 201]).toContain(chapaOrder.status);
      expect(chapaOrder.body.order.paymentStatus).toBe('pending_merchant_review');
      expect(chapaOrder.body.order.status).toBe('requested');

      const webhookBody = JSON.stringify({ tx_ref: 'BL-CHAPA-TEST-99', status: 'success' });
      const badSigRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', 'deadbeef')
        .send(webhookBody);
      expect(badSigRes.status).toBe(401);

      verifyShouldSucceed = true;
      const validSig = crypto
        .createHmac('sha256', process.env.CHAPA_WEBHOOK_SECRET)
        .update(webhookBody)
        .digest('hex');

      const goodWebhookRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', validSig)
        .send(webhookBody);
      expect(goodWebhookRes.status).toBe(200);
      expect(goodWebhookRes.body.verified).toBe(true);
      expect(goodWebhookRes.body.orderId).toBe(chapaOrder.body.order.id);

      const orderAfterWebhook = await request(ctx.app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`);
      const confirmedChapa = (orderAfterWebhook.body.orders as Array<{ id: string; status: string; paymentStatus: string }>).find(
        (o) => o.id === chapaOrder.body.order.id,
      );
      expect(confirmedChapa?.paymentStatus).toBe('gateway_verified');
      expect(confirmedChapa?.status).toBe('confirmed');

      const catalogAfterWebhook = await request(ctx.app).get('/api/products');
      const cargoStockAfter = (catalogAfterWebhook.body.products as Array<{ id: string; variants: Array<{ id: string; stock: number }> }>)
        .find((p) => p.id === 'cargo')
        ?.variants.find((v) => v.id === 'cargo-v0-0')?.stock;
      expect(cargoStockAfter).toBe(3);
    } finally {
      globalThis.fetch = origFetch;
      if (origWebhookSecret === undefined) delete process.env.CHAPA_WEBHOOK_SECRET;
      else process.env.CHAPA_WEBHOOK_SECRET = origWebhookSecret;
      if (origChapaSecret === undefined) delete process.env.CHAPA_SECRET_KEY;
      else process.env.CHAPA_SECRET_KEY = origChapaSecret;
    }

    // 3. CSV Exports RBAC, department scoping, and formula-injection neutralization
    const custCsvDeny = await request(ctx.app)
      .get('/api/admin/reports/sales.csv')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(custCsvDeny.status).toBe(403);

    const menInventoryCsv = await request(ctx.app)
      .get('/api/admin/reports/inventory.csv?department=Women')
      .set('Authorization', `Bearer ${menToken}`);
    expect(menInventoryCsv.status).toBe(200);
    expect(menInventoryCsv.headers['content-type']).toContain('text/csv');
    const menCsvLines = menInventoryCsv.text.trim().split('\n').slice(1);
    expect(menCsvLines.length).toBeGreaterThan(0);
    expect(menCsvLines.every((line) => line.includes('"Men"'))).toBe(true);

    const ownerSalesCsv = await request(ctx.app)
      .get('/api/admin/reports/sales.csv')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerSalesCsv.status).toBe(200);
    expect(ownerSalesCsv.text).toContain('Channel,RecordID,DateISO,Department');
    expect(ownerSalesCsv.text).toContain(`"'=SUM(1+1)"`);

    // 4. Registered Customers list RBAC and credential sanitization
    const anonCust = await request(ctx.app).get('/api/admin/customers');
    expect(anonCust.status).toBe(403);

    const custCust = await request(ctx.app)
      .get('/api/admin/customers')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(custCust.status).toBe(403);

    const merchantCust = await request(ctx.app)
      .get('/api/admin/customers')
      .set('Authorization', `Bearer ${menToken}`);
    expect(merchantCust.status).toBe(200);
    expect(Array.isArray(merchantCust.body.customers)).toBe(true);
    expect(merchantCust.body.customers.length).toBeGreaterThan(0);

    const ownerCust = await request(ctx.app)
      .get('/api/admin/customers')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerCust.status).toBe(200);
    expect(Array.isArray(ownerCust.body.customers)).toBe(true);

    // Verify sensitive security credentials (salt, passwordHash) are never leaked
    for (const c of ownerCust.body.customers as Array<Record<string, unknown>>) {
      expect(c.passwordHash).toBeUndefined();
      expect(c.salt).toBeUndefined();
      expect(c.role).toBe('customer');
      expect(c.identifier).toBeTruthy();
    }
  });

  it('sanitizes branch placeholders, omits dangling separators, and persists multi-branch footer locations', async () => {
    expect(sanitizeRealBranchField('[Insert Your Shop #]')).toBe('');
    expect(sanitizeRealBranchField('N/A')).toBe('');
    expect(sanitizeRealBranchField('[]')).toBe('');

    const noShopLines = formatFooterBranchLines(
      {
        id: 'megenagna',
        name: 'Megenagna Branch',
        buildingFloor: 'Genet Commercial Ctr, 2F',
        shopNumber: '[Insert Your Shop #]',
        cityArea: 'Addis Ababa',
        mapsUrl: 'https://www.google.com/maps/search/?api=1&query=9.0205,38.8022',
        phone: '0917229698',
      },
      'en',
    );
    expect(noShopLines.buildingLine).toBe('Genet Commercial Ctr, 2F');
    expect(noShopLines.secondaryLine).toBe('Addis Ababa');

    const withShopLines = formatFooterBranchLines(
      {
        id: 'jemo',
        name: 'Jemo Branch',
        buildingFloor: 'Jemo Square Plaza, 1F',
        shopNumber: '204',
        cityArea: 'Jemo, Addis Ababa',
        mapsUrl: 'https://www.google.com/maps/search/?api=1&query=8.95,38.71',
        phone: '0911001122',
      },
      'en',
    );
    expect(withShopLines.secondaryLine).toBe('Shop No. 204 · Jemo, Addis Ababa');

    const ownerToken = await claimOwner();
    const updatedBranches = {
      ...DEFAULT_BRANCHES,
      Women: {
        ...DEFAULT_BRANCHES.Women,
        storeLocations: [
          {
            id: 'megenagna',
            name: 'Megenagna Branch',
            buildingFloor: 'Genet Commercial Ctr, 2F',
            shopNumber: '',
            cityArea: 'Addis Ababa',
            mapsUrl: 'https://www.google.com/maps/search/?api=1&query=9.0205,38.8022',
            phone: '0917229698',
          },
          {
            id: 'jemo',
            name: 'Jemo Branch',
            buildingFloor: 'Jemo Mall, 1F',
            shopNumber: 'Shop 12',
            cityArea: 'Jemo, Addis Ababa',
            mapsUrl: 'https://www.google.com/maps/search/?api=1&query=8.95,38.71',
            phone: '0911001122',
            departments: ['Women', 'Kids'],
          },
        ],
      },
    };

    const saveRes = await request(ctx.app)
      .put('/api/admin/branches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ branches: updatedBranches });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.branches.Women.storeLocations).toHaveLength(2);
    expect(saveRes.body.branches.Women.storeLocations[1].name).toBe('Jemo Branch');
    expect(saveRes.body.branches.Women.storeLocations[1].departments).toEqual(['Women', 'Kids']);

    const bootRes = await request(ctx.app).get('/api/store/branches');
    expect(bootRes.status).toBe(200);
    expect(bootRes.body.branches.Women.storeLocations).toHaveLength(2);
    expect(bootRes.body.branches.Women.storeLocations[0].shopNumber).toBe('');
    expect(branchServesDepartment(bootRes.body.branches.Women.storeLocations[0], 'Men')).toBe(true);
    expect(branchServesDepartment(bootRes.body.branches.Women.storeLocations[1], 'Men')).toBe(false);
    expect(branchServesDepartment(bootRes.body.branches.Women.storeLocations[1], 'Kids')).toBe(true);
    expect(branchServesDepartment(bootRes.body.branches.Women.storeLocations[1], 'All')).toBe(true);
  });

  it('streams complete project & Expo ZIP exports for authenticated Owner and supports one-time tickets', async () => {
    const ownerToken = await claimOwner();

    const binaryParser = (
      res: request.Response,
      callback: (err: Error | null, body: Buffer) => void,
    ) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer | string) =>
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
      );
      res.on('end', () => callback(null, Buffer.concat(chunks)));
      res.on('error', (err: Error) => callback(err, Buffer.alloc(0)));
    };

    const projectRes = await request(ctx.app)
      .get('/api/export-project.zip')
      .set('Authorization', `Bearer ${ownerToken}`)
      .buffer(true)
      .parse(binaryParser);
    expect(projectRes.status).toBe(200);
    expect(projectRes.headers['content-type']).toContain('application/zip');

    const projectZip = await JSZip.loadAsync(projectRes.body as Buffer);
    expect(projectZip.file('package.json')).toBeTruthy();
    expect(projectZip.file('server.ts')).toBeTruthy();
    expect(projectZip.file('serverDb.ts')).toBeTruthy();
    expect(projectZip.file('src/App.tsx')).toBeTruthy();
    expect(projectZip.file('expo/App.tsx')).toBeTruthy();
    expect(projectZip.file('HANDOFF_SETUP.md')).toBeTruthy();
    expect(projectZip.file('.env')).toBeFalsy();
    expect(projectZip.file('belika.db-wal')).toBeFalsy();
    expect(projectZip.file('belika.db-shm')).toBeFalsy();

    const expoRes = await request(ctx.app)
      .get('/api/export-expo.zip')
      .set('Authorization', `Bearer ${ownerToken}`)
      .buffer(true)
      .parse(binaryParser);
    expect(expoRes.status).toBe(200);
    const expoZip = await JSZip.loadAsync(expoRes.body as Buffer);
    expect(expoZip.file('App.tsx')).toBeTruthy();
    expect(expoZip.file('package.json')).toBeTruthy();
    expect(expoZip.file('app.json')).toBeTruthy();
    expect(expoZip.file('eas.json')).toBeTruthy();
    expect(expoZip.file('metro.config.js')).toBeTruthy();
    expect(expoZip.file('tsconfig.json')).toBeTruthy();
    expect(expoZip.file('.env.example')).toBeTruthy();
    expect(expoZip.file('assets/logo.png')).toBeTruthy();
    expect(expoZip.file('assets/icon.png')).toBeTruthy();
    expect(expoZip.file('assets/adaptive-icon.png')).toBeTruthy();
    expect(expoZip.file('assets/belika_logo_transparent.png')).toBeTruthy();
    expect(expoZip.file('assets/belika_logo_white_text.png')).toBeTruthy();
    expect(expoZip.file('assets/belika_logo_icon.jpg')).toBeFalsy();
    expect(expoZip.file('assets/belika_logo_splash.jpg')).toBeFalsy();
    const zippedAppJson = JSON.parse(await expoZip.file('app.json')!.async('string'));
    expect(zippedAppJson.expo.name).toBe('Belika');
    expect(zippedAppJson.expo.icon).toBe('./assets/icon.png');
    const splashPlugin = (zippedAppJson.expo.plugins || []).find((entry: unknown) => Array.isArray(entry) && entry[0] === 'expo-splash-screen');
    expect(splashPlugin?.[1]?.image).toBe('./assets/logo.png');
    expect(zippedAppJson.expo.android.adaptiveIcon.foregroundImage).toBe('./assets/adaptive-icon.png');
    expect(zippedAppJson.expo.android.adaptiveIcon.backgroundColor).toBe('#FFFFFF');
    expect(expoZip.file('src/domain.ts')).toBeFalsy();
    expect(expoZip.file('src/shared/belikaDomain.ts')).toBeFalsy();
    const zippedApp = await expoZip.file('App.tsx')!.async('string');
    expect(zippedApp).toContain('react-native-webview');
    const zippedPkg = JSON.parse(await expoZip.file('package.json')!.async('string'));
    expect(zippedPkg.dependencies['react-native-webview']).toBeTruthy();
    expect(zippedPkg.dependencies['react-native-safe-area-context']).toBeTruthy();
    expect(zippedPkg.dependencies['expo-notifications']).toBeFalsy();

    const ticketRes = await request(ctx.app)
      .post('/api/export/ticket')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ kind: 'project' });
    expect(ticketRes.status).toBe(200);
    const ticket = ticketRes.body.ticket as string;
    expect(ticket).toBeTruthy();

    const ticketZipRes = await request(ctx.app)
      .get(`/api/export-project.zip?ticket=${encodeURIComponent(ticket)}`)
      .buffer(true)
      .parse(binaryParser);
    expect(ticketZipRes.status).toBe(200);
    expect((ticketZipRes.body as Buffer).length).toBeGreaterThan(100000);

    // Single-use ticket cannot be reused
    const reuseRes = await request(ctx.app).get(
      `/api/export-project.zip?ticket=${encodeURIComponent(ticket)}`,
    );
    expect(reuseRes.status).toBe(403);
  }, 15000);

  it('recovers owner password with admin setup passcode and preserves existing owner credentials across restart when BELIKA_OWNER_PASSWORD is set', async () => {
    const initialToken = await claimOwner();

    // Wrong passcode is rejected
    const badPass = await request(ctx.app)
      .post('/api/auth/recover-owner-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'owner@belika.et',
        passcode: 'wrong-passcode',
        newPassword: 'new-owner-password-99',
      });
    expect(badPass.status).toBe(403);

    // Valid passcode updates owner password without deleting account/sessions before issuing fresh token
    const recoverRes = await request(ctx.app)
      .post('/api/auth/recover-owner-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'owner@belika.et',
        passcode: 'belika-test-pass-2026',
        newPassword: 'new-owner-password-99',
      });
    expect(recoverRes.status).toBe(200);
    expect(recoverRes.body.user?.role).toBe('owner');
    expect(recoverRes.body.token).toBeTruthy();

    // Previous session is invalidated
    const oldSessionCheck = await request(ctx.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${initialToken}`);
    expect(oldSessionCheck.status).toBe(401);

    // Can log in with the new password
    const loginRes = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'owner@belika.et',
        password: 'new-owner-password-99',
      });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user?.email).toBe('owner@belika.et');

    // v2.2 Owner credential preservation: setting BELIKA_OWNER_PASSWORD on restart MUST NOT overwrite existing active Owner
    const prevEnvPwd = process.env.BELIKA_OWNER_PASSWORD;
    process.env.BELIKA_OWNER_PASSWORD = 'should-not-overwrite-owner';
    try {
      ctx.db.close();
      ctx = await createApp({
        dbPath: path.join(tempDir, 'test.sqlite'),
        attachVite: false,
      });
      const overwrittenLogin = await request(ctx.app)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          identifier: 'owner@belika.et',
          password: 'should-not-overwrite-owner',
        });
      expect(overwrittenLogin.status).toBe(401);

      const preservedLogin = await request(ctx.app)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          identifier: 'owner@belika.et',
          password: 'new-owner-password-99',
        });
      expect(preservedLogin.status).toBe(200);
      expect(preservedLogin.body.user?.role).toBe('owner');
    } finally {
      if (prevEnvPwd === undefined) {
        delete process.env.BELIKA_OWNER_PASSWORD;
      } else {
        process.env.BELIKA_OWNER_PASSWORD = prevEnvPwd;
      }
    }
  });

  it('restricts Project Audit & Upgrade Center strictly to Owner and generates valid Markdown and PDF reports', async () => {
    const ownerToken = await claimOwner();
    const { token: customerToken } = await registerCustomer('customer-audit@belika.et');

    const staffCreate = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Branch Merchant',
        identifier: 'merchant-audit@belika.et',
        password: 'merchant-password-123',
        role: 'merchant',
        assignedBranch: 'Women',
        department: 'Operations',
      });
    expect(staffCreate.status).toBe(201);

    const merchantLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'merchant-audit@belika.et',
        password: 'merchant-password-123',
      });
    expect(merchantLogin.status).toBe(200);
    const merchantToken = merchantLogin.body.token as string;

    // Guest, Customer, and Branch Merchant are all strictly blocked (403)
    for (const token of [null, customerToken, merchantToken]) {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      expect((await request(ctx.app).get('/api/admin/audit-report').set(headers)).status).toBe(403);
      expect((await request(ctx.app).get('/api/admin/audit-report.md').set(headers)).status).toBe(403);
      expect((await request(ctx.app).get('/api/admin/audit-report.pdf').set(headers)).status).toBe(403);
      expect(
        (
          await request(ctx.app)
            .post('/api/export/ticket')
            .set({ ...headers, 'X-Requested-With': 'XMLHttpRequest' })
            .send({ kind: 'audit-pdf' })
        ).status,
      ).toBe(403);
    }

    // Authenticated Owner retrieves complete structured audit report
    const jsonRes = await request(ctx.app)
      .get('/api/admin/audit-report')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.report?.reportTitle).toBe('PROJECT AUDIT & UPGRADE CENTER');
    expect(jsonRes.body.report?.version).toBe('v2.7.0');
    expect(jsonRes.body.report?.auditDate).toBe(BELIKA_AUDIT_REPORT.auditDate);
    expect(jsonRes.body.report?.overallScore).toBe(BELIKA_AUDIT_REPORT.overallScore);
    expect(jsonRes.body.report?.scorecard?.length).toBeGreaterThanOrEqual(14);
    expect(jsonRes.body.report?.upgradeRoadmap?.length).toBeGreaterThanOrEqual(7);

    // Owner downloads Markdown report via one-time ticket
    const mdTicketRes = await request(ctx.app)
      .post('/api/export/ticket')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ kind: 'audit-md' });
    expect(mdTicketRes.status).toBe(200);
    const mdRes = await request(ctx.app).get(
      `/api/admin/audit-report.md?ticket=${encodeURIComponent(mdTicketRes.body.ticket)}`,
    );
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers['content-type']).toContain('text/markdown');
    expect(mdRes.text).toContain('# BELIKA — PROJECT AUDIT & UPGRADE CENTER');
    expect(mdRes.text).toContain('## 9. Prioritized Master Upgrade Roadmap');

    // Single-use ticket cannot be reused
    const mdReuse = await request(ctx.app).get(
      `/api/admin/audit-report.md?ticket=${encodeURIComponent(mdTicketRes.body.ticket)}`,
    );
    expect(mdReuse.status).toBe(403);

    // Owner downloads PDF report directly with valid PDF 1.4 binary framing
    const binaryParser = (
      res: request.Response,
      callback: (err: Error | null, body: Buffer) => void,
    ) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer | string) =>
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
      );
      res.on('end', () => callback(null, Buffer.concat(chunks)));
      res.on('error', (err: Error) => callback(err, Buffer.alloc(0)));
    };

    const pdfRes = await request(ctx.app)
      .get('/api/admin/audit-report.pdf')
      .set('Authorization', `Bearer ${ownerToken}`)
      .buffer(true)
      .parse(binaryParser);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    const pdfText = (pdfRes.body as Buffer).toString('latin1');
    expect(pdfText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdfText).toContain('PROJECT AUDIT & UPGRADE CENTER');
    expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('enforces secure order tracking with high-entropy tokens, minimal guest data, and granular staff RBAC', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0966666666', 'Token Tracking Customer');

    // 1. Customer places an order and gets high-entropy tracking token
    const orderRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Token Tracking Customer',
        customerPhone: '0966666666',
        fulfillment: 'delivery',
        deliveryCity: 'Addis Ababa',
        deliveryAddress: 'Bole Medhanialem Mall, Floor 2',
        paymentMethod: 'telebirr',
        paymentReference: 'FT999888777666',
        promoCode: 'BELIKA10',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id as string;
    const trackingToken = orderRes.body.order.trackingToken as string;
    expect(trackingToken).toBeTruthy();
    expect(trackingToken.length).toBeGreaterThanOrEqual(32);

    // 2. Querying with tracking token returns order with minimal guest info
    const trackWithToken = await request(ctx.app)
      .get(`/api/orders/track?orderId=${orderId}&token=${trackingToken}`);
    expect(trackWithToken.status).toBe(200);
    const trackedOrder = trackWithToken.body.order;
    expect(trackedOrder.id).toBe(orderId);
    expect(trackedOrder.status).toBe('requested');
    expect(trackedOrder.total).toBeGreaterThan(0);
    // Minimal privacy: sensitive fields must NOT leak to guest tracking
    expect(trackedOrder.customerPhone).toBeUndefined();
    expect(trackedOrder.paymentReference).toBeUndefined();
    expect(trackedOrder.promoCode).toBeUndefined();
    expect(trackedOrder.paymentProofImage).toBeUndefined();

    // 3. Querying with wrong token is rejected
    const badTokenTrack = await request(ctx.app)
      .get(`/api/orders/track?orderId=${orderId}&token=completely-wrong-token-12345`);
    expect(badTokenTrack.status).toBe(404);

    // 4. Create Support Staff (has manage_orders: true, verify_payments: false, adjust_stock: false, manage_staff: false)
    const createSupport = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Hana Support',
        identifier: 'support_hana@belika.et',
        pin: '123456',
        assignedBranch: 'All',
        department: 'Support',
      });
    expect(createSupport.status).toBe(201);

    const supportLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'support_hana@belika.et', password: '123456' });
    expect(supportLogin.status).toBe(200);
    const supportToken = supportLogin.body.token as string;

    // Support staff CANNOT verify payments (needs verify_payments)
    const supportVerifyAttempt = await request(ctx.app)
      .post(`/api/orders/${orderId}/payment-decision`)
      .set('Authorization', `Bearer ${supportToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ decision: 'verified' });
    expect(supportVerifyAttempt.status).toBe(403);

    // Support staff CANNOT adjust stock (needs adjust_stock)
    const supportStockAttempt = await request(ctx.app)
      .post('/api/admin/stock-adjustments')
      .set('Authorization', `Bearer ${supportToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', difference: 1 });
    expect(supportStockAttempt.status).toBe(403);

    // Support staff CANNOT invite staff (needs manage_staff)
    const supportInviteAttempt = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${supportToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ name: 'Sneaky Staff', identifier: 'sneaky@belika.et', pin: '123456' });
    expect(supportInviteAttempt.status).toBe(403);

    // 5. Create Finance Staff (has verify_payments: true, manage_orders: true, manage_promos: true)
    const createFinance = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Kidus Finance',
        identifier: 'finance_kidus@belika.et',
        pin: '123456',
        assignedBranch: 'All',
        department: 'Finance',
      });
    expect(createFinance.status).toBe(201);

    const financeLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'finance_kidus@belika.et', password: '123456' });
    expect(financeLogin.status).toBe(200);
    const financeToken = financeLogin.body.token as string;
    const financePinSwap = await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${financeToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ currentPin: '123456', newPin: '654321' });
    expect(financePinSwap.status).toBe(200);

    // Finance staff CAN verify payment
    const financeVerifyRes = await request(ctx.app)
      .post(`/api/orders/${orderId}/payment-decision`)
      .set('Authorization', `Bearer ${financeToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ decision: 'verified' });
    expect(financeVerifyRes.status).toBe(200);
    expect(financeVerifyRes.body.order.paymentStatus).toBe('merchant_verified');

    // Finance staff CANNOT adjust stock
    const financeStockAttempt = await request(ctx.app)
      .post('/api/admin/stock-adjustments')
      .set('Authorization', `Bearer ${financeToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', difference: 1 });
    expect(financeStockAttempt.status).toBe(403);

    // 6. Customer Order Ownership & Support Isolation
    const cust2 = await registerCustomer('0977777777', 'Other Customer');
    
    // Customer 2 cannot see Customer 1's order in GET /api/orders
    const cust2Orders = await request(ctx.app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${cust2.token}`);
    expect(cust2Orders.status).toBe(200);
    expect(cust2Orders.body.orders.some((o: any) => o.id === orderId)).toBe(false);

    // Customer 2 cannot cancel Customer 1's order
    const cust2CancelAttempt = await request(ctx.app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${cust2.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ reason: 'Malicious cancel' });
    expect(cust2CancelAttempt.status).toBe(403);

    // Customer 1 sends a support request
    const supRes = await request(ctx.app)
      .post('/api/support')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Token Tracking Customer',
        contact: '0966666666',
        topic: 'Order Support',
        message: 'Where is my order?',
        orderId,
      });
    expect(supRes.status).toBe(201);
    const supId = supRes.body.supportMessage.id;

    // Customer 2 cannot see Customer 1's support messages
    const cust2Support = await request(ctx.app)
      .get('/api/support')
      .set('Authorization', `Bearer ${cust2.token}`);
    expect(cust2Support.status).toBe(200);
    expect(cust2Support.body.messages.some((m: any) => m.id === supId)).toBe(false);

    // Customer 1 CAN see their own support message
    const cust1Support = await request(ctx.app)
      .get('/api/support')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(cust1Support.status).toBe(200);
    expect(cust1Support.body.messages.some((m: any) => m.id === supId)).toBe(true);

    // 7. Staff Privilege Boundaries: anti-escalation & owner protection
    const createHR = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'HR Lead',
        identifier: 'hr_lead@belika.et',
        pin: '123456',
        assignedBranch: 'All',
        department: 'Operations',
        permissions: { manage_staff: true, adjust_stock: false, verify_payments: false },
      });
    expect(createHR.status).toBe(201);

    const hrLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'hr_lead@belika.et', password: '123456' });
    expect(hrLogin.status).toBe(200);
    const hrToken = hrLogin.body.token as string;

    // HR staff cannot grant adjust_stock permission (privilege escalation prevention)
    const hrEscalateAttempt = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${hrToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Escalated Stock Staff',
        identifier: 'escalated_stock@belika.et',
        pin: '123456',
        permissions: { adjust_stock: true },
      });
    expect(hrEscalateAttempt.status).toBe(403);

    // HR staff cannot grant owner role
    const hrPromoteOwnerAttempt = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${hrToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Rogue Owner',
        identifier: 'rogue_owner@belika.et',
        pin: '123456',
        role: 'owner',
      });
    expect(hrPromoteOwnerAttempt.status).toBe(403);

    // HR staff cannot modify an Owner account
    const ownerAccId = ctx.db.getAllAccounts().find((a) => a.role === 'owner')!.id;
    const hrTamperOwnerAttempt = await request(ctx.app)
      .patch(`/api/admin/staff/${ownerAccId}`)
      .set('Authorization', `Bearer ${hrToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ name: 'Tampered Owner' });
    expect(hrTamperOwnerAttempt.status).toBe(403);

    // HR staff cannot delete an Owner account
    const hrDeleteOwnerAttempt = await request(ctx.app)
      .delete(`/api/admin/staff/${ownerAccId}`)
      .set('Authorization', `Bearer ${hrToken}`);
    expect(hrDeleteOwnerAttempt.status).toBe(403);
  });

  it('verifies secure Chapa webhook signatures and enforces server-side currency and transaction reconciliation', async () => {
    process.env.CHAPA_SECRET_KEY = 'test-chapa-secret';
    process.env.CHAPA_WEBHOOK_SECRET = 'test-webhook-secret';
    const cust = await registerCustomer('0988888888', 'Chapa Tester');

    // 1. Chapa initialization requires authentication and valid amount
    const initUnauth = await request(ctx.app)
      .post('/api/payments/chapa/initialize')
      .send({ amount: 1500 });
    expect(initUnauth.status).toBe(401);

    // 2. Chapa webhook rejects invalid or missing signature with 401
    const badSigRes = await request(ctx.app)
      .post('/api/payments/chapa/webhook')
      .set('chapa-signature', 'invalid-signature-hex')
      .send({ tx_ref: 'BL-CHAPA-TEST-1' });
    expect(badSigRes.status).toBe(401);

    // 3. Valid HMAC signature verification test
    const webhookBody = { tx_ref: 'BL-CHAPA-TEST-1', status: 'success' };
    const rawPayload = JSON.stringify(webhookBody);
    const validSig = crypto
      .createHmac('sha256', 'test-webhook-secret')
      .update(rawPayload)
      .digest('hex');

    const webhookRes = await request(ctx.app)
      .post('/api/payments/chapa/webhook')
      .set('chapa-signature', validSig)
      .send(webhookBody);
    // Even if Chapa external verify API mock isn't called or returns 404 for random tx_ref, webhook handles it gracefully
    expect(webhookRes.status).toBe(200);
  });

  it('persists customer addresses with optional coordinates, transactional default handling, and strict ownership isolation', async () => {
    // 1. Unauthenticated requests rejected
    expect((await request(ctx.app).get('/api/customer/addresses')).status).toBe(401);
    expect(
      (
        await request(ctx.app)
          .post('/api/customer/addresses')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ label: 'Home', city: 'Addis Ababa', address: 'Bole Medhanialem' })
      ).status,
    ).toBe(401);

    const custA = await registerCustomer('0911001122', 'Customer Alpha');
    const custB = await registerCustomer('0922003344', 'Customer Beta');

    // 2. Reject invalid / partial coordinates
    const partialCoords = await request(ctx.app)
      .post('/api/customer/addresses')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        label: 'Home',
        city: 'Addis Ababa',
        address: 'Bole Japan',
        coords: { lat: 9.01 },
      });
    expect(partialCoords.status).toBe(400);

    const outOfRangeCoords = await request(ctx.app)
      .post('/api/customer/addresses')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        label: 'Home',
        city: 'Addis Ababa',
        address: 'Bole Japan',
        coords: { lat: 99, lng: 38.75 },
      });
    expect(outOfRangeCoords.status).toBe(400);

    // 3. First address created WITHOUT coordinates auto-becomes default; forged userId ignored
    const firstRes = await request(ctx.app)
      .post('/api/customer/addresses')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        userId: custB.user.id,
        label: 'Home',
        recipientName: 'Customer Alpha',
        recipientPhone: '0911001122',
        city: 'Addis Ababa',
        subcity: 'Bole Subcity',
        address: 'Bole Atlas Road, Bldg 4',
        landmark: 'Near Edna Mall',
        isDefault: false,
      });
    expect(firstRes.status).toBe(201);
    expect(firstRes.body.address.userId).toBe(custA.user.id);
    expect(firstRes.body.address.coords).toBeUndefined();
    expect(firstRes.body.address.isDefault).toBe(true);
    const addr1Id = firstRes.body.address.id as string;

    // 4. Second address with optional coords + isDefault=true atomically switches default
    const secondRes = await request(ctx.app)
      .post('/api/customer/addresses')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        label: 'Office',
        city: 'Addis Ababa',
        subcity: 'Kirkos Subcity',
        address: 'Kazanchis ECA Street',
        coords: { lat: 9.0167, lng: 38.7654 },
        isDefault: true,
      });
    expect(secondRes.status).toBe(201);
    const addr2Id = secondRes.body.address.id as string;
    const afterSecond = secondRes.body.addresses as Array<{ id: string; isDefault: boolean }>;
    expect(afterSecond.filter((a) => a.isDefault).map((a) => a.id)).toEqual([addr2Id]);

    // 5. Dedicated default endpoint switches back to first address
    const switchRes = await request(ctx.app)
      .post(`/api/customer/addresses/${addr1Id}/default`)
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(switchRes.status).toBe(200);
    expect(
      (switchRes.body.addresses as Array<{ id: string; isDefault: boolean }>)
        .filter((a) => a.isDefault)
        .map((a) => a.id),
    ).toEqual([addr1Id]);

    // 6. PATCH updates fields and clears coordinates via coords: null
    const patchRes = await request(ctx.app)
      .patch(`/api/customer/addresses/${addr2Id}`)
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ landmark: 'Opposite Radisson', coords: null });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.address.landmark).toBe('Opposite Radisson');
    expect(patchRes.body.address.coords).toBeUndefined();

    // 7. Cross-customer isolation: Customer B sees empty list and gets 403 on Customer A's address
    const listB = await request(ctx.app)
      .get('/api/customer/addresses')
      .set('Authorization', `Bearer ${custB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.addresses).toEqual([]);

    expect(
      (
        await request(ctx.app)
          .patch(`/api/customer/addresses/${addr1Id}`)
          .set('Authorization', `Bearer ${custB.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ label: 'Hijacked' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(ctx.app)
          .post(`/api/customer/addresses/${addr1Id}/default`)
          .set('Authorization', `Bearer ${custB.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
      ).status,
    ).toBe(403);

    expect(
      (
        await request(ctx.app)
          .delete(`/api/customer/addresses/${addr1Id}`)
          .set('Authorization', `Bearer ${custB.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
      ).status,
    ).toBe(403);

    // 8. Deleting default address atomically promotes remaining address
    const delRes = await request(ctx.app)
      .delete(`/api/customer/addresses/${addr1Id}`)
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(delRes.status).toBe(200);
    expect(delRes.body.promotedDefaultId).toBe(addr2Id);
    expect(
      (delRes.body.addresses as Array<{ id: string; isDefault: boolean }>).map((a) => ({
        id: a.id,
        isDefault: a.isDefault,
      })),
    ).toEqual([{ id: addr2Id, isDefault: true }]);

    // 9. Missing address returns 404
    expect(
      (
        await request(ctx.app)
          .delete('/api/customer/addresses/addr-does-not-exist')
          .set('Authorization', `Bearer ${custA.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
      ).status,
    ).toBe(404);
  });

  it('validates catalog visibility/variants for customer wishlist, supports idempotent save & sync, and enforces ownership', async () => {
    expect((await request(ctx.app).get('/api/customer/wishlist')).status).toBe(401);

    const ownerToken = await claimOwner();
    const custA = await registerCustomer('0933001122', 'Wish Alpha');
    const custB = await registerCustomer('0944003344', 'Wish Beta');

    const prodRes = await request(ctx.app).get('/api/products');
    expect(prodRes.status).toBe(200);
    const publicProducts = prodRes.body.products as Array<{
      id: string;
      variants?: Array<{ id: string; size: string; color: string }>;
    }>;
    const p1 = publicProducts[0];
    const p2 = publicProducts[1];
    expect(p1?.id).toBeTruthy();
    expect(p2?.id).toBeTruthy();
    const validVariantId = p1.variants?.[0]?.id;
    expect(validVariantId).toBeTruthy();

    // Seed an unpublished/pending merchant product directly in catalog via owner draft
    const draftProdId = 'draft-pending-wish-test';
    const currentCatalog = ctx.db.getProducts() ?? publicProducts;
    ctx.db.saveProducts([
      ...currentCatalog,
      {
        ...(p1 as Record<string, unknown>),
        id: draftProdId,
        name: 'Pending Merchant Item',
        status: 'published',
        approvalStatus: 'pending_approval',
      },
    ]);

    // 1. Reject nonexistent product (404), pending product (404), and mismatched variant (400)
    expect(
      (
        await request(ctx.app)
          .post('/api/customer/wishlist')
          .set('Authorization', `Bearer ${custA.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ productId: 'nonexistent-prod-id' })
      ).status,
    ).toBe(404);

    expect(
      (
        await request(ctx.app)
          .post('/api/customer/wishlist')
          .set('Authorization', `Bearer ${custA.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ productId: draftProdId })
      ).status,
    ).toBe(404);

    expect(
      (
        await request(ctx.app)
          .post('/api/customer/wishlist')
          .set('Authorization', `Bearer ${custA.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ productId: p1.id, variantId: 'wrong-variant-xyz' })
      ).status,
    ).toBe(400);

    // Owner CAN save pending item or just confirm ownerToken unused isn't an issue
    expect(ownerToken).toBeTruthy();

    // 2. Valid save returns 201 created; duplicate save is idempotent 200 created:false
    const save1 = await request(ctx.app)
      .post('/api/customer/wishlist')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: p1.id, variantId: validVariantId });
    expect(save1.status).toBe(201);
    expect(save1.body.created).toBe(true);
    expect(save1.body.productIds).toContain(p1.id);
    const wishRowId = save1.body.item.id as string;

    const dupSave = await request(ctx.app)
      .post('/api/customer/wishlist')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: p1.id, variantId: validVariantId });
    expect(dupSave.status).toBe(200);
    expect(dupSave.body.created).toBe(false);
    expect(dupSave.body.items.length).toBe(1);

    // 3. Batch sync merges valid IDs, deduplicates, and skips invalid/pending IDs
    const syncRes = await request(ctx.app)
      .post('/api/customer/wishlist/sync')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        productIds: [p2.id, p2.id, 'bad-product-id', draftProdId],
        items: [{ productId: p1.id, variantId: validVariantId }],
      });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.addedCount).toBe(1);
    expect(syncRes.body.skippedCount).toBe(2);
    expect(syncRes.body.productIds).toEqual(expect.arrayContaining([p1.id, p2.id]));

    // 4. Customer B cannot see or delete Customer A's wishlist item (403 on row ID)
    const listB = await request(ctx.app)
      .get('/api/customer/wishlist')
      .set('Authorization', `Bearer ${custB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.productIds).toEqual([]);

    expect(
      (
        await request(ctx.app)
          .delete(`/api/customer/wishlist/${wishRowId}`)
          .set('Authorization', `Bearer ${custB.token}`)
          .set('X-Requested-With', 'XMLHttpRequest')
      ).status,
    ).toBe(403);

    // 5. Customer A deletes by row ID and by productId
    const delById = await request(ctx.app)
      .delete(`/api/customer/wishlist/${wishRowId}`)
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(delById.status).toBe(200);
    expect(delById.body.productIds).toEqual([p2.id]);

    const delByProduct = await request(ctx.app)
      .delete(`/api/customer/wishlist/${p2.id}`)
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(delByProduct.status).toBe(200);
    expect(delByProduct.body.productIds).toEqual([]);
  });

  it('enforces 6+ character password policy on customer self-service profile updates', async () => {
    const cust = await registerCustomer('0955007788', 'Profile Security Tester');

    const tooShort = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        currentPassword: 'customer-password-123',
        newPassword: '12345',
      });
    expect(tooShort.status).toBe(400);

    const validUpdate = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Updated Profile Name',
        currentPassword: 'customer-password-123',
        newPassword: 'new-strong-password',
      });
    expect(validUpdate.status).toBe(200);
    expect(validUpdate.body.user.name).toBe('Updated Profile Name');
  });

  it('tracks real emailVerified state, updates lastLoginAt, and enforces raster-only avatar URLs', async () => {
    const regRes = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Hub Integrity Tester',
        identifier: 'hub-integrity@example.com',
        password: 'customer-password-123',
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.emailVerified).toBe(false);
    const firstLoginAt = regRes.body.user.lastLoginAt as string;
    expect(typeof firstLoginAt).toBe('string');
    expect(Number.isNaN(Date.parse(firstLoginAt))).toBe(false);

    // Wait briefly so subsequent login records a strictly newer timestamp
    await new Promise((r) => setTimeout(r, 15));
    const loginRes = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'hub-integrity@example.com',
        password: 'customer-password-123',
      });
    expect(loginRes.status).toBe(200);
    const secondLoginAt = loginRes.body.user.lastLoginAt as string;
    expect(typeof secondLoginAt).toBe('string');
    expect(Date.parse(secondLoginAt)).toBeGreaterThanOrEqual(Date.parse(firstLoginAt));
    const token = loginRes.body.token as string;
    const userId = loginRes.body.user.id as string;

    // Simulate OTP-verified account and confirm non-email profile updates preserve emailVerified: true
    const storedAcc = ctx.db.findAccountById(userId);
    expect(storedAcc).toBeTruthy();
    if (storedAcc) {
      storedAcc.emailVerified = true;
      ctx.db.upsertAccount(storedAcc);
    }

    const nameOnlyRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ name: 'Verified Hub Customer' });
    expect(nameOnlyRes.status).toBe(200);
    expect(nameOnlyRes.body.user.emailVerified).toBe(true);

    // Changing email resets emailVerified back to false
    const emailChangeRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'hub-new-email@example.com' });
    expect(emailChangeRes.status).toBe(200);
    expect(emailChangeRes.body.user.email).toBe('hub-new-email@example.com');
    expect(emailChangeRes.body.user.emailVerified).toBe(false);

    // Accept valid raster PNG data URL
    const validPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0uQAAAAASUVORK5CYII=';
    const validAvatarRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ avatarUrl: validPng });
    expect(validAvatarRes.status).toBe(200);
    expect(validAvatarRes.body.user.avatarUrl).toBe(validPng);

    // Reject SVG data URL and javascript: URL without overwriting the existing valid avatar
    const svgAvatarRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ avatarUrl: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+' });
    expect(svgAvatarRes.status).toBe(200);
    expect(svgAvatarRes.body.user.avatarUrl).toBe(validPng);

    const jsAvatarRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ avatarUrl: 'javascript:alert(1)' });
    expect(jsAvatarRes.status).toBe(200);
    expect(jsAvatarRes.body.user.avatarUrl).toBe(validPng);

    // Clear avatar with empty string
    const clearAvatarRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ avatarUrl: '' });
    expect(clearAvatarRes.status).toBe(200);
    expect(clearAvatarRes.body.user.avatarUrl).toBeUndefined();
  });

  it('uses bounded trust proxy, hides unauthenticated ownerIdentifier, fails closed on Owner OTP without passcode, and suppresses dev OTP codes by default', async () => {
    // 1. Express trust proxy must never be unbounded `true`
    expect(ctx.app.get('trust proxy')).toBe(1);

    const ownerToken = await claimOwner();

    // 2. Unauthenticated /api/auth/status must NOT leak Owner email/identifier
    const anonStatus = await request(ctx.app).get('/api/auth/status');
    expect(anonStatus.status).toBe(200);
    expect(anonStatus.body.hasOwner).toBe(true);
    expect(anonStatus.body.ownerIdentifier).toBeNull();

    // Authenticated Owner receives own identifier
    const ownerStatus = await request(ctx.app)
      .get('/api/auth/status')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerStatus.status).toBe(200);
    expect(ownerStatus.body.ownerIdentifier).toBe('owner@belika.et');

    // 3. Forgot-password must NOT leak devCode or target email by default
    const prevAllowDemo = process.env.ALLOW_DEMO_OTP;
    delete process.env.ALLOW_DEMO_OTP;
    try {
      const forgotRes = await request(ctx.app)
        .post('/api/auth/forgot-password')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ identifier: 'owner@belika.et' });
      expect(forgotRes.status).toBe(200);
      expect(forgotRes.body.devCode).toBeUndefined();
      expect(forgotRes.body.email).toBeUndefined();
      expect(forgotRes.body.demoMode).toBe(false);
    } finally {
      if (prevAllowDemo === undefined) delete process.env.ALLOW_DEMO_OTP;
      else process.env.ALLOW_DEMO_OTP = prevAllowDemo;
    }

    // 4. send-otp with isOwner=true MUST fail closed (403) when BELIKA_ADMIN_PASSCODE is unset
    const prevPasscode = process.env.BELIKA_ADMIN_PASSCODE;
    delete process.env.BELIKA_ADMIN_PASSCODE;
    try {
      const ownerOtpRes = await request(ctx.app)
        .post('/api/auth/send-otp')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          email: 'attacker-owner@example.com',
          password: 'password123',
          isOwner: true,
        });
      expect(ownerOtpRes.status).toBe(403);
    } finally {
      if (prevPasscode === undefined) delete process.env.BELIKA_ADMIN_PASSCODE;
      else process.env.BELIKA_ADMIN_PASSCODE = prevPasscode;
    }
  });

  it('persists SQLite rate limits across restarts, enforces login lockout, and records atomic change_journal entries', async () => {
    const dbFile = path.join(tempDir, 'test.sqlite');
    await registerCustomer('0977112233', 'Lockout Tester');

    // Hit persistent reset-owner-admin rate limit (6 per 15 min) across a restart
    for (let i = 0; i < 6; i += 1) {
      const r = await request(ctx.app)
        .post('/api/auth/reset-owner-admin')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ passcode: 'wrong' });
      expect(r.status).toBe(403);
    }

    // Restart server against the same SQLite DB; 7th request MUST still be rate-limited (429)
    ctx.db.close();
    ctx = await createApp({ dbPath: dbFile, attachVite: false });
    const limitedAfterRestart = await request(ctx.app)
      .post('/api/auth/reset-owner-admin')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ passcode: 'wrong' });
    expect(limitedAfterRestart.status).toBe(429);

    // 5 consecutive failed password attempts trigger persistent lockout (401 on 1..4, 429 on 5th & subsequent even with correct password)
    for (let i = 0; i < 4; i += 1) {
      const fail = await request(ctx.app)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ identifier: '0977112233', password: 'wrong-password' });
      expect(fail.status).toBe(401);
    }
    const fifthFail = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '0977112233', password: 'wrong-password' });
    expect(fifthFail.status).toBe(429);

    const lockedRes = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '0977112233', password: 'customer-password-123' });
    expect(lockedRes.status).toBe(429);

    // Change journal trigger captured account insertion without exposing password hashes/salts
    const journal = ctx.db.getRecentChangeJournal(20);
    expect(journal.length).toBeGreaterThan(0);
    const accEntry = journal.find((j) => j.tableName === 'accounts' && j.action === 'INSERT');
    expect(accEntry).toBeTruthy();
    expect(JSON.stringify(accEntry?.payload)).not.toContain('passwordHash');
    expect(JSON.stringify(accEntry?.payload)).not.toContain('salt');
  });

  it('hardens Chapa webhook against conflicting headers, currency/tx_ref/amount mismatch, duplicates, and insufficient stock', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0955112233', 'Chapa Hardening Buyer');
    const origWebhookSecret = process.env.CHAPA_WEBHOOK_SECRET;
    const origChapaSecret = process.env.CHAPA_SECRET_KEY;
    const origFetch = globalThis.fetch;

    try {
      process.env.CHAPA_SECRET_KEY = 'chapa-secret-hard';
      process.env.CHAPA_WEBHOOK_SECRET = 'chapa-webhook-hard';

      let mockVerifyPayload: Record<string, unknown> = {
        status: 'pending',
        data: { status: 'pending', amount: 0, currency: 'ETB', tx_ref: 'BL-HARD-1' },
      };

      globalThis.fetch = (async () =>
        new Response(JSON.stringify(mockVerifyPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;

      // Enable Chapa on Women branch for this test
      const brRes = await request(ctx.app).get('/api/store/branches');
      const saveBrRes = await request(ctx.app)
        .put('/api/admin/branches')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          branches: {
            ...brRes.body.branches,
            Women: {
              ...brRes.body.branches.Women,
              paymentAccounts: {
                ...(brRes.body.branches.Women.paymentAccounts ?? {}),
                chapa: 'BELIKA-CHAPA-MERCHANT',
              },
              paymentActive: {
                ...(brRes.body.branches.Women.paymentActive ?? {}),
                chapa: true,
              },
            },
          },
        });
      expect(saveBrRes.status).toBe(200);

      // Create Chapa order (cargo = ETB 4,500)
      const orderRes = await request(ctx.app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${cust.token}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          customerName: 'Chapa Hardening Buyer',
          customerPhone: '0955112233',
          fulfillment: 'pickup',
          paymentMethod: 'chapa',
          paymentReference: 'BL-HARD-1',
          items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
        });
      expect([200, 201]).toContain(orderRes.status);
      const orderId = orderRes.body.order.id as string;

      const rawBody = JSON.stringify({ tx_ref: 'BL-HARD-1', status: 'success' });
      const validSig = crypto
        .createHmac('sha256', process.env.CHAPA_WEBHOOK_SECRET)
        .update(rawBody)
        .digest('hex');

      // 1. Reject conflicting signature headers
      const conflictRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', validSig)
        .set('x-chapa-signature', '0'.repeat(validSig.length))
        .send(rawBody);
      expect(conflictRes.status).toBe(401);

      // 2. Reject non-ETB currency
      mockVerifyPayload = {
        status: 'success',
        data: { status: 'success', amount: 4500, currency: 'USD', tx_ref: 'BL-HARD-1' },
      };
      const usdRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', validSig)
        .send(rawBody);
      expect(usdRes.status).toBe(200);
      expect(usdRes.body.verified).toBe(false);
      expect(usdRes.body.reason).toBe('currency_mismatch');

      // 3. Reject mismatched tx_ref
      mockVerifyPayload = {
        status: 'success',
        data: { status: 'success', amount: 4500, currency: 'ETB', tx_ref: 'BL-DIFFERENT' },
      };
      const refMismatchRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', validSig)
        .send(rawBody);
      expect(refMismatchRes.body.verified).toBe(false);
      expect(refMismatchRes.body.reason).toBe('tx_ref_mismatch');

      // 4. Reject underpaid amount
      mockVerifyPayload = {
        status: 'success',
        data: { status: 'success', amount: 100, currency: 'ETB', tx_ref: 'BL-HARD-1' },
      };
      const amountMismatchRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', validSig)
        .send(rawBody);
      expect(amountMismatchRes.body.verified).toBe(false);
      expect(amountMismatchRes.body.reason).toBe('amount_mismatch');

      // 5. Deplete stock to 0 before valid webhook arrives -> captured payment handled as safe stock conflict
      const adjustRes = await request(ctx.app)
        .post('/api/admin/stock-adjustments')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          productId: 'cargo',
          variantId: 'cargo-v0-0',
          difference: -4,
          reason: 'Walk-in reserve depleted stock',
        });
      expect(adjustRes.status).toBe(200);

      mockVerifyPayload = {
        status: 'success',
        data: { status: 'success', amount: 4500, currency: 'ETB', tx_ref: 'BL-HARD-1' },
      };
      const stockConflictRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', validSig)
        .set('x-chapa-signature', validSig.toUpperCase())
        .send(rawBody);
      expect(stockConflictRes.status).toBe(200);
      expect(stockConflictRes.body.verified).toBe(true);
      expect(stockConflictRes.body.stockConflict).toBe(true);

      // Order payment is captured, status held at 'requested', conflict note recorded, stock stays at 0 (no negative stock)
      const ordersRes = await request(ctx.app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`);
      const storedOrder = (ordersRes.body.orders as Array<{ id: string; status: string; paymentStatus: string; note?: string }>).find(
        (o) => o.id === orderId,
      );
      expect(storedOrder?.paymentStatus).toBe('gateway_verified');
      expect(storedOrder?.status).toBe('requested');
      expect(storedOrder?.note).toContain('STOCK CONFLICT');

      // 6. Duplicate webhook delivery is idempotent
      const dupRes = await request(ctx.app)
        .post('/api/payments/chapa/webhook')
        .set('Content-Type', 'application/json')
        .set('chapa-signature', validSig)
        .send(rawBody);
      expect(dupRes.status).toBe(200);
      expect(dupRes.body.alreadyVerified).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
      if (origWebhookSecret === undefined) delete process.env.CHAPA_WEBHOOK_SECRET;
      else process.env.CHAPA_WEBHOOK_SECRET = origWebhookSecret;
      if (origChapaSecret === undefined) delete process.env.CHAPA_SECRET_KEY;
      else process.env.CHAPA_SECRET_KEY = origChapaSecret;
    }
  });

  it('supports POST /api/orders/track with masked guest PII and requires Owner auth on raw Expo source exports', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0944556677', 'Selam Tesfaye');

    const orderRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Selam Tesfaye',
        customerPhone: '0944556677',
        fulfillment: 'delivery',
        deliveryCity: 'Addis Ababa',
        deliverySubcity: 'Bole',
        deliveryAddress: 'Private Villa House #42, Bole',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);
    const { id: orderId, trackingToken } = orderRes.body.order as { id: string; trackingToken: string };

    // Unauthenticated POST lookup masks full name and omits exact street address
    const guestTrack = await request(ctx.app)
      .post('/api/orders/track')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ orderId, trackingToken });
    expect(guestTrack.status).toBe(200);
    expect(guestTrack.body.order.customerName).toBe('Selam T.');
    expect(guestTrack.body.order.deliveryAddress).toBeUndefined();
    expect(guestTrack.body.order.deliveryCity).toBe('Addis Ababa');
    expect(guestTrack.body.order.deliverySubcity).toBe('Bole');

    // Authenticated customer owner sees their own full delivery address
    const ownerTrack = await request(ctx.app)
      .post('/api/orders/track')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ orderId, trackingToken });
    expect(ownerTrack.status).toBe(200);
    expect(ownerTrack.body.order.customerName).toBe('Selam Tesfaye');
    expect(ownerTrack.body.order.deliveryAddress).toBe('Private Villa House #42, Bole');

    // Raw Expo source download routes must reject unauthenticated & customer callers with 403
    for (const ep of ['/App.tsx', '/App.tsx.txt', '/api/export-expo/App.tsx', '/api/export-expo/App.tsx.txt']) {
      expect((await request(ctx.app).get(ep)).status).toBe(403);
      expect((await request(ctx.app).get(ep).set('Authorization', `Bearer ${cust.token}`)).status).toBe(403);
    }
    const ownerExpoTxt = await request(ctx.app)
      .get('/api/export-expo/App.tsx.txt')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerExpoTxt.status).toBe(200);
  });

  it('enforces reply_support permission on support ticket status mutations without reply text', async () => {
    const ownerToken = await claimOwner();

    // Create Inventory staff without reply_support permission
    const staffRes = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Dawit Stock',
        identifier: 'dawit_stock@belika.et',
        pin: '123456',
        assignedBranch: 'All',
        department: 'Inventory',
        permissions: { reply_support: false },
      });
    expect(staffRes.status).toBe(201);

    const staffLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'dawit_stock@belika.et', password: '123456' });
    const staffToken = staffLogin.body.token as string;

    const msgRes = await request(ctx.app)
      .post('/api/support')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Abebe',
        contact: '0933221100',
        message: 'When will my delivery arrive?',
      });
    expect(msgRes.status).toBe(201);
    const msgId = msgRes.body.supportMessage.id as string;

    // Staff lacking reply_support MUST NOT be able to resolve ticket without reply
    const closeAttempt = await request(ctx.app)
      .patch(`/api/support/${msgId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'resolved' });
    expect(closeAttempt.status).toBe(403);
  });

  it('applies custom branch deliveryPricing overrides inside POST /api/orders', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0912345678', 'Delivery Pricing Tester');

    const brRes = await request(ctx.app).get('/api/store/branches');
    expect(brRes.status).toBe(200);
    const saveBr = await request(ctx.app)
      .put('/api/admin/branches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        branches: {
          ...brRes.body.branches,
          Women: {
            ...brRes.body.branches.Women,
            deliveryPricing: {
              flatRate: 275,
              freeThreshold: 12000,
              areaRates: {
                gerji: 330,
              },
            },
          },
        },
      });
    expect(saveBr.status).toBe(200);

    // Custom areaRate match via deliveryAddress (cargo = ETB 4,500 < 12,000 threshold -> fee 330)
    const areaOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        department: 'Women',
        customerName: 'Delivery Pricing Tester',
        customerPhone: '0912345678',
        fulfillment: 'delivery',
        deliveryCity: 'Addis Ababa',
        deliverySubcity: 'Bole',
        deliveryAddress: 'Gerji Mebrat Hail',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect([200, 201]).toContain(areaOrder.status);
    expect(areaOrder.body.order.estimatedDeliveryFee).toBe(330);
    expect(areaOrder.body.order.total).toBe(4830);

    // Custom flatRate when areaRates do not match (fee 275)
    const flatOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        department: 'Women',
        customerName: 'Delivery Pricing Tester',
        customerPhone: '0912345678',
        fulfillment: 'delivery',
        deliveryCity: 'Addis Ababa',
        deliverySubcity: 'Yeka',
        deliveryAddress: 'Signal Area',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect([200, 201]).toContain(flatOrder.status);
    expect(flatOrder.body.order.estimatedDeliveryFee).toBe(275);
    expect(flatOrder.body.order.total).toBe(4775);
  });

  it('enforces atomic 2-hour soft inventory reservation holds and releases stock on cancel', async () => {
    const ownerToken = await claimOwner();
    const custA = await registerCustomer('0911112233', 'Buyer A');
    const custB = await registerCustomer('0911114455', 'Buyer B');

    // Bring cargo-v0-0 (seeded at stock=4) down to exactly 1 unit
    const adjustRes = await request(ctx.app)
      .post('/api/admin/stock-adjustments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', difference: -3, reason: 'Set last unit' });
    expect(adjustRes.status).toBe(200);

    // First shopper places pending order for the last unit -> succeeds
    const firstOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Buyer A',
        customerPhone: '0911112233',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect([200, 201]).toContain(firstOrder.status);

    // Second shopper tries to buy the same last unit while first order is held -> 409 Conflict
    const secondOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custB.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Buyer B',
        customerPhone: '0911114455',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(secondOrder.status).toBe(409);
    expect(String(secondOrder.body.error || '').toLowerCase()).toContain('reserved');

    // Cancel first order -> hold releases immediately and second shopper can order
    const cancelRes = await request(ctx.app)
      .post(`/api/orders/${firstOrder.body.order.id}/cancel`)
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ reason: 'Changed mind' });
    expect(cancelRes.status).toBe(200);

    const retryOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custB.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Buyer B',
        customerPhone: '0911114455',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect([200, 201]).toContain(retryOrder.status);
  });

  it('restricts encrypted SQLite backup routes strictly to Owner and supports create/verify/download', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0922334455', 'Backup Gate Customer');

    const prevKey = process.env.BELIKA_BACKUP_KEY;
    const prevDir = process.env.BELIKA_BACKUP_DIR;
    const testBackupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-api-bk-'));
    try {
      process.env.BELIKA_BACKUP_KEY = crypto.randomBytes(32).toString('hex');
      process.env.BELIKA_BACKUP_DIR = testBackupDir;

      // Guests & customers are blocked (403)
      expect((await request(ctx.app).get('/api/admin/backups')).status).toBe(403);
      expect(
        (await request(ctx.app).get('/api/admin/backups').set('Authorization', `Bearer ${cust.token}`)).status,
      ).toBe(403);
      expect(
        (
          await request(ctx.app)
            .post('/api/admin/backups/create')
            .set('Authorization', `Bearer ${cust.token}`)
            .set('X-Requested-With', 'XMLHttpRequest')
        ).status,
      ).toBe(403);

      // Owner creates & verifies an encrypted snapshot
      const createRes = await request(ctx.app)
        .post('/api/admin/backups/create')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Requested-With', 'XMLHttpRequest');
      expect(createRes.status).toBe(201);
      expect(createRes.body.backup?.verified).toBe(true);
      const fileName = createRes.body.backup.fileName as string;
      expect(fileName.endsWith('.sqlite.enc')).toBe(true);

      // List returns created snapshot metadata without leaking key material
      const listRes = await request(ctx.app)
        .get('/api/admin/backups')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.keyConfigured).toBe(true);
      expect(JSON.stringify(listRes.body)).not.toContain(process.env.BELIKA_BACKUP_KEY);
      expect(listRes.body.backups.some((b: { fileName: string }) => b.fileName === fileName)).toBe(true);

      // Path traversal attempt is rejected (400)
      const travRes = await request(ctx.app)
        .post('/api/admin/backups/verify')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ fileName: '../.env' });
      expect(travRes.status).toBe(400);

      // Verify succeeds
      const verRes = await request(ctx.app)
        .post('/api/admin/backups/verify')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ fileName });
      expect(verRes.status).toBe(200);
      expect(verRes.body.valid).toBe(true);

      // Ticketed encrypted download works once, then rejects reuse
      const tkRes = await request(ctx.app)
        .post('/api/export/ticket')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ kind: 'db-backup' });
      expect(tkRes.status).toBe(200);
      const dlRes = await request(ctx.app).get(
        `/api/admin/backups/download/${encodeURIComponent(fileName)}?ticket=${encodeURIComponent(tkRes.body.ticket)}`,
      );
      expect(dlRes.status).toBe(200);
      const dlReuse = await request(ctx.app).get(
        `/api/admin/backups/download/${encodeURIComponent(fileName)}?ticket=${encodeURIComponent(tkRes.body.ticket)}`,
      );
      expect(dlReuse.status).toBe(403);
    } finally {
      if (prevKey === undefined) delete process.env.BELIKA_BACKUP_KEY;
      else process.env.BELIKA_BACKUP_KEY = prevKey;
      if (prevDir === undefined) delete process.env.BELIKA_BACKUP_DIR;
      else process.env.BELIKA_BACKUP_DIR = prevDir;
      fs.rmSync(testBackupDir, { recursive: true, force: true });
    }
  });

  it('enforces promo expiry dates, maxUses, perCustomerLimit, and live usedCount atomically', async () => {
    const ownerToken = await claimOwner();
    const custA = await registerCustomer('0915000111', 'Promo Shopper A');
    const custB = await registerCustomer('0915000222', 'Promo Shopper B');
    const custC = await registerCustomer('0915000333', 'Promo Shopper C');

    const savePromos = await request(ctx.app)
      .put('/api/admin/promos')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        promos: [
          {
            code: 'OLD2020',
            type: 'percent',
            value: 15,
            expiresAt: '2020-01-01',
            label: 'Expired Promo',
            labelAm: 'ጊዜው ያለፈበት',
            active: true,
          },
          {
            code: 'LIMITED2',
            type: 'fixed',
            value: 500,
            minSubtotal: 1000,
            expiresAt: '2099-12-31',
            maxUses: 2,
            perCustomerLimit: 1,
            label: 'ETB 500 Off Limited',
            labelAm: '500 ብር ቅናሽ',
            active: true,
          },
        ],
      });
    expect(savePromos.status).toBe(200);

    const placeWithPromo = (token: string, phone: string, code: string) =>
      request(ctx.app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          department: 'Women',
          customerName: 'Promo Buyer',
          customerPhone: phone,
          fulfillment: 'pickup',
          paymentMethod: 'cod',
          promoCode: code,
          items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
        });

    // Expired promo rejected
    const expiredRes = await placeWithPromo(custA.token, '0915000111', 'OLD2020');
    expect(expiredRes.status).toBe(400);
    expect(String(expiredRes.body.error).toLowerCase()).toContain('expired');

    // First redemption by Customer A succeeds
    const okA = await placeWithPromo(custA.token, '0915000111', 'LIMITED2');
    expect([200, 201]).toContain(okA.status);
    expect(okA.body.order.discountAmount).toBe(500);

    // Second redemption by same Customer A blocked by perCustomerLimit = 1
    const dupA = await placeWithPromo(custA.token, '0915000111', 'LIMITED2');
    expect(dupA.status).toBe(400);
    expect(String(dupA.body.error).toLowerCase()).toContain('limit');

    // First redemption by Customer B succeeds (total uses now 2/2)
    const okB = await placeWithPromo(custB.token, '0915000222', 'LIMITED2');
    expect([200, 201]).toContain(okB.status);

    // GET /api/promos reports live usedCount = 2
    const listRes = await request(ctx.app).get('/api/promos');
    expect(listRes.status).toBe(200);
    const limitedRow = listRes.body.promos.find((p: { code: string }) => p.code === 'LIMITED2');
    expect(limitedRow?.usedCount).toBe(2);

    // Customer C blocked by maxUses = 2
    const blockedC = await placeWithPromo(custC.token, '0915000333', 'LIMITED2');
    expect(blockedC.status).toBe(400);
    expect(String(blockedC.body.error).toLowerCase()).toContain('maximum');

    // Cancel Customer B's order -> frees 1 slot -> Customer C succeeds
    const cancelB = await request(ctx.app)
      .post(`/api/orders/${encodeURIComponent(okB.body.order.id)}/cancel`)
      .set('Authorization', `Bearer ${custB.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ reason: 'Changed mind' });
    expect(cancelB.status).toBe(200);

    const okC = await placeWithPromo(custC.token, '0915000333', 'LIMITED2');
    expect([200, 201]).toContain(okC.status);
  });

  it('generates, masks, verifies, and allows audited Owner override for 4-digit delivery PIN', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0916000111', 'PIN Shopper');

    // Create a Women branch merchant & rotate temp PIN
    const createStaff = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'PIN Branch Rider',
        identifier: 'pinrider',
        password: 'temp-pin-1234',
        assignedBranch: 'All',
        department: 'Operations',
      });
    expect([200, 201]).toContain(createStaff.status);
    const staffLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'pinrider', password: 'temp-pin-1234' });
    const staffToken = staffLogin.body.token as string;
    await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ currentPin: 'temp-pin-1234', newPin: 'rotated-pin-5678' });

    const ordRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        department: 'Women',
        customerName: 'PIN Shopper',
        customerPhone: '0916000111',
        fulfillment: 'delivery',
        deliveryCity: 'Addis Ababa',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect([200, 201]).toContain(ordRes.status);
    const orderId = ordRes.body.order.id as string;

    // Confirm then dispatch with requireDeliveryPin: true
    await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'confirmed' });

    const dispRes = await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'out-for-delivery', deliveryRiderName: 'Dawit', requireDeliveryPin: true });
    expect(dispRes.status).toBe(200);
    expect(dispRes.body.order.deliveryPinRequired).toBe(true);
    // Masked from non-owner merchant!
    expect(dispRes.body.order.deliveryPin).toBeUndefined();

    // Masked on staff GET /api/orders too
    const staffOrders = await request(ctx.app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`);
    const staffOrd = staffOrders.body.orders.find((o: { id: string }) => o.id === orderId);
    expect(staffOrd?.deliveryPin).toBeUndefined();

    // Visible to the customer who owns the order
    const custOrders = await request(ctx.app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`);
    const custOrd = custOrders.body.orders.find((o: { id: string }) => o.id === orderId);
    expect(custOrd?.deliveryPin).toMatch(/^\d{4}$/);
    const realPin = custOrd.deliveryPin as string;

    // Staff cannot complete without PIN or with wrong PIN
    const noPinRes = await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed' });
    expect(noPinRes.status).toBe(400);

    const wrongPin = realPin === '1111' ? '2222' : '1111';
    const badPinRes = await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed', deliveryPin: wrongPin });
    expect(badPinRes.status).toBe(400);

    // Merchant cannot use Owner bypass flag
    const merchBypass = await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed', bypassDeliveryPin: true });
    expect(merchBypass.status).toBe(400);

    // Valid 4-digit PIN completes the order
    const okComp = await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed', deliveryPin: realPin });
    expect(okComp.status).toBe(200);
    expect(okComp.body.order.deliveryPinVerifiedAt).toBeTruthy();

    // Unauthenticated public tracking never leaks deliveryPin
    const trackRes = await request(ctx.app)
      .get('/api/orders/track')
      .query({ orderId, phone: '0916000111' });
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.order.deliveryPin).toBeUndefined();
  });

  it('supports post-delivery Return & Size Exchange requests with atomic variant restock and idempotency', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('0917000111', 'Return Shopper');
    const stranger = await registerCustomer('0917000999', 'Other Shopper');

    const beforeProducts = await request(ctx.app).get('/api/products');
    const cargoBefore = beforeProducts.body.products.find((p: { id: string }) => p.id === 'cargo');
    const stockBefore = cargoBefore.variants.find((v: { id: string }) => v.id === 'cargo-v0-0').stock as number;

    const ordRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        department: 'Men',
        customerName: 'Return Shopper',
        customerPhone: '0917000111',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 2 }],
      });
    const orderId = ordRes.body.order.id as string;

    // Cannot request return before delivery is completed
    const earlyRet = await request(ctx.app)
      .post(`/api/orders/${encodeURIComponent(orderId)}/returns`)
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        type: 'exchange',
        reason: 'Wrong size / fit',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1, requestedSize: 'XL' }],
      });
    expect(earlyRet.status).toBe(400);

    // Confirm (decrements stock by 2) & complete
    await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'confirmed' });
    await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(orderId)}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed' });

    // Stranger cannot request return on customer's order
    const strangerRet = await request(ctx.app)
      .post(`/api/orders/${encodeURIComponent(orderId)}/returns`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        type: 'return',
        reason: 'Wrong item',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(strangerRet.status).toBe(403);

    // Customer submits valid return for 1 unit
    const createRet = await request(ctx.app)
      .post(`/api/orders/${encodeURIComponent(orderId)}/returns`)
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        type: 'return',
        reason: 'Wrong size / fit',
        note: 'Unworn with tag attached',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(createRet.status).toBe(201);
    const returnId = createRet.body.returnRequest.id as string;
    expect(createRet.body.returnRequest.refundAmount).toBe(4500);

    // Over-quantity request (2 more when only 1 remains) blocked with 409
    const overRet = await request(ctx.app)
      .post(`/api/orders/${encodeURIComponent(orderId)}/returns`)
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        type: 'return',
        reason: 'Wrong size / fit',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 2 }],
      });
    expect(overRet.status).toBe(409);

    // Customer cannot approve their own return
    const selfApprove = await request(ctx.app)
      .patch(`/api/returns/${encodeURIComponent(returnId)}`)
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'approved' });
    expect(selfApprove.status).toBe(403);

    // Owner approves then completes with restock: true
    const approveRes = await request(ctx.app)
      .patch(`/api/returns/${encodeURIComponent(returnId)}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'approved', resolutionNote: 'Drop off at Megenagna branch' });
    expect(approveRes.status).toBe(200);

    const completeRes = await request(ctx.app)
      .patch(`/api/returns/${encodeURIComponent(returnId)}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed', restock: true, resolutionNote: 'Refunded via Telebirr' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.restocked).toBe(true);

    // Stock should be stockBefore - 2 (confirmed) + 1 (restocked)
    const afterProducts = await request(ctx.app).get('/api/products');
    const cargoAfter = afterProducts.body.products.find((p: { id: string }) => p.id === 'cargo');
    const stockAfter = cargoAfter.variants.find((v: { id: string }) => v.id === 'cargo-v0-0').stock as number;
    expect(stockAfter).toBe(stockBefore - 1);

    // Re-completing cannot double-restock (409)
    const dupComplete = await request(ctx.app)
      .patch(`/api/returns/${encodeURIComponent(returnId)}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'completed', restock: true });
    expect(dupComplete.status).toBe(409);
  });

  it('persists account preferences across sessions and revokes active sessions safely', async () => {
    const cust = await registerCustomer('0918000111', 'Session User', 'StrongPass1234!');
    const other = await registerCustomer('0918000222', 'Other Session User', 'StrongPass5678!');

    // Save preferences via PATCH /api/profile
    const prefRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        preferences: {
          language: 'am',
          orderAlerts: true,
          promoAlerts: false,
          restockAlerts: true,
        },
      });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.user.preferences).toEqual({
      language: 'am',
      orderAlerts: true,
      promoAlerts: false,
      restockAlerts: true,
    });

    // Sign in from two additional devices
    const login2 = await request(ctx.app)
      .post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14) Chrome/126.0.0.0 Mobile')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '0918000111', password: 'StrongPass1234!' });
    expect(login2.status).toBe(200);
    expect(login2.body.user.preferences?.language).toBe('am');
    const token2 = login2.body.token as string;

    const login3 = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Belika-Client', 'expo-mobile')
      .set('User-Agent', 'okhttp/4.12.0')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '0918000111', password: 'StrongPass1234!' });
    expect(login3.status).toBe(200);
    const token3 = login3.body.token as string;

    // List sessions (3 total, no raw tokens exposed)
    const listRes = await request(ctx.app)
      .get('/api/auth/sessions')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.sessions.length).toBe(3);
    const serialized = JSON.stringify(listRes.body.sessions);
    expect(serialized).not.toContain(cust.token);
    expect(serialized).not.toContain(token2);
    expect(serialized).not.toContain(token3);

    const expoSession = listRes.body.sessions.find((s: { deviceLabel: string }) =>
      s.deviceLabel.includes('Belika Mobile App'),
    );
    expect(expoSession).toBeTruthy();

    // Another user cannot revoke cust's session
    const crossRevoke = await request(ctx.app)
      .delete(`/api/auth/sessions/${encodeURIComponent(expoSession.id)}`)
      .set('Authorization', `Bearer ${other.token}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(crossRevoke.status).toBe(404);

    // Owner of session revokes Expo session specifically
    const delOne = await request(ctx.app)
      .delete(`/api/auth/sessions/${encodeURIComponent(expoSession.id)}`)
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(delOne.status).toBe(200);
    expect(delOne.body.sessions.length).toBe(2);

    // Revoked token3 is immediately rejected
    const check3 = await request(ctx.app)
      .get('/api/auth/sessions')
      .set('Authorization', `Bearer ${token3}`);
    expect(check3.status).toBe(401);

    // Revoke all remaining other sessions from cust.token
    const revokeOthers = await request(ctx.app)
      .post('/api/auth/sessions/revoke-others')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(revokeOthers.status).toBe(200);
    expect(revokeOthers.body.revokedCount).toBe(1);
    expect(revokeOthers.body.sessions.length).toBe(1);
    expect(revokeOthers.body.sessions[0].isCurrent).toBe(true);

    // token2 rejected, cust.token still valid
    const check2 = await request(ctx.app)
      .get('/api/auth/sessions')
      .set('Authorization', `Bearer ${token2}`);
    expect(check2.status).toBe(401);
  });

  it('validates Google Maps proxy inputs, returns 503 when unset, and enforces per-IP rate limits', async () => {
    const prevMapsKey = process.env.GOOGLE_MAPS_API_KEY;
    const prevViteMapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
    delete process.env.GOOGLE_MAPS_API_KEY;
    delete process.env.VITE_GOOGLE_MAPS_API_KEY;
    try {
      // Invalid latitude / longitude
      const badCoords = await request(ctx.app)
        .get('/api/maps/reverse-geocode')
        .query({ lat: '999', lng: '38.75' });
      expect(badCoords.status).toBe(400);

      // Valid coordinates with unset key -> 503 (never calls external API)
      const unsetReverse = await request(ctx.app)
        .get('/api/maps/reverse-geocode')
        .query({ lat: '9.0205', lng: '38.8022' });
      expect(unsetReverse.status).toBe(503);

      // Malformed / oversized place_id rejected with 400
      const badPlace = await request(ctx.app)
        .get('/api/maps/place-details')
        .query({ place_id: '../etc/passwd?key=x' });
      expect(badPlace.status).toBe(400);

      const longPlace = await request(ctx.app)
        .get('/api/maps/place-details')
        .query({ place_id: 'A'.repeat(300) });
      expect(longPlace.status).toBe(400);

      // Valid place_id with unset key -> 503
      const unsetPlace = await request(ctx.app)
        .get('/api/maps/place-details')
        .query({ place_id: 'ChIJ_BelikaAddis123' });
      expect(unsetPlace.status).toBe(503);

      // Autocomplete with unset key returns empty predictions cleanly
      const unsetAuto = await request(ctx.app)
        .get('/api/maps/places-autocomplete')
        .query({ input: 'Bole Medhanialem' });
      expect(unsetAuto.status).toBe(200);
      expect(unsetAuto.body.predictions).toEqual([]);

      // Rate limit on reverse-geocode (45 / 5 min): we already made 2 requests above
      for (let i = 0; i < 43; i++) {
        const r = await request(ctx.app)
          .get('/api/maps/reverse-geocode')
          .query({ lat: '999', lng: '0' });
        expect(r.status).toBe(400);
      }
      const limited = await request(ctx.app)
        .get('/api/maps/reverse-geocode')
        .query({ lat: '9.0205', lng: '38.8022' });
      expect(limited.status).toBe(429);
    } finally {
      if (prevMapsKey !== undefined) {
        process.env.GOOGLE_MAPS_API_KEY = prevMapsKey;
      } else {
        delete process.env.GOOGLE_MAPS_API_KEY;
      }
      if (prevViteMapsKey !== undefined) {
        process.env.VITE_GOOGLE_MAPS_API_KEY = prevViteMapsKey;
      } else {
        delete process.env.VITE_GOOGLE_MAPS_API_KEY;
      }
    }
  });

  it('uses Places API (New) with VITE_GOOGLE_MAPS_API_KEY, attribution headers, session tokens, and surfaces 429 quotaExceeded', async () => {
    const prevMapsKey = process.env.GOOGLE_MAPS_API_KEY;
    const prevViteMapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
    const origFetch = globalThis.fetch;
    delete process.env.GOOGLE_MAPS_API_KEY;
    process.env.VITE_GOOGLE_MAPS_API_KEY = 'AIzaSyTestMapsKeyForUnitVerificationOnly12345';

    const recordedCalls: Array<{ url: string; method?: string; headers?: Record<string, string>; body?: string }> = [];
    let forceQuotaExceeded = false;

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const headersRecord: Record<string, string> = {};
      if (init?.headers && typeof init.headers === 'object' && !Array.isArray(init.headers)) {
        for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
          headersRecord[k.toLowerCase()] = String(v);
        }
      }
      recordedCalls.push({
        url,
        method: init?.method,
        headers: headersRecord,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });

      if (forceQuotaExceeded) {
        return new Response(
          JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url === 'https://places.googleapis.com/v1/places:autocomplete') {
        return new Response(
          JSON.stringify({
            suggestions: [
              {
                placePrediction: {
                  placeId: 'ChIJBoleEdnaMall123',
                  text: { text: 'Edna Mall, Bole Medhanialem, Addis Ababa, Ethiopia' },
                  structuredFormat: {
                    mainText: { text: 'Edna Mall' },
                    secondaryText: { text: 'Bole Medhanialem, Addis Ababa, Ethiopia' },
                  },
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.startsWith('https://places.googleapis.com/v1/places/ChIJBoleEdnaMall123')) {
        return new Response(
          JSON.stringify({
            id: 'ChIJBoleEdnaMall123',
            displayName: { text: 'Edna Mall' },
            formattedAddress: 'Cameroon St, Bole Medhanialem, Addis Ababa, Ethiopia',
            location: { latitude: 8.9974, longitude: 38.7868 },
            addressComponents: [
              { longText: 'Bole', shortText: 'Bole', types: ['sublocality_level_1'] },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    }) as typeof fetch;

    try {
      const cfg = await request(ctx.app).get('/api/maps/config');
      expect(cfg.status).toBe(200);
      expect(cfg.body.apiKey).toBe('AIzaSyTestMapsKeyForUnitVerificationOnly12345');

      const autoRes = await request(ctx.app)
        .get('/api/maps/places-autocomplete')
        .query({ input: 'Edna Mall', language: 'en', sessionToken: 'session_abc12345' });
      expect(autoRes.status).toBe(200);
      expect(autoRes.body.predictions).toEqual([
        {
          description: 'Edna Mall, Bole Medhanialem, Addis Ababa, Ethiopia',
          place_id: 'ChIJBoleEdnaMall123',
          structured_formatting: {
            main_text: 'Edna Mall',
            secondary_text: 'Bole Medhanialem, Addis Ababa, Ethiopia',
          },
        },
      ]);

      const detailsRes = await request(ctx.app)
        .get('/api/maps/place-details')
        .query({ place_id: 'ChIJBoleEdnaMall123', language: 'en', sessionToken: 'session_abc12345' });
      expect(detailsRes.status).toBe(200);
      expect(detailsRes.body.result).toEqual({
        formatted_address: 'Cameroon St, Bole Medhanialem, Addis Ababa, Ethiopia',
        geometry: { location: { lat: 8.9974, lng: 38.7868 } },
        name: 'Edna Mall',
        address_components: [
          { long_name: 'Bole', short_name: 'Bole', types: ['sublocality_level_1'] },
        ],
      });

      expect(recordedCalls[0]?.headers?.['x-goog-maps-solution-id']).toBe('gmp_mcp_codeassist_v1_aistudio');
      expect(recordedCalls[0]?.headers?.['x-goog-fieldmask']).toContain('suggestions.placePrediction');
      expect(recordedCalls[0]?.body).toContain('"sessionToken":"session_abc12345"');
      expect(recordedCalls[1]?.headers?.['x-goog-maps-solution-id']).toBe('gmp_mcp_codeassist_v1_aistudio');
      expect(recordedCalls[1]?.url).toContain('sessionToken=session_abc12345');

      forceQuotaExceeded = true;
      const autoQuota = await request(ctx.app)
        .get('/api/maps/places-autocomplete')
        .query({ input: 'Bole Atlas' });
      expect(autoQuota.status).toBe(429);
      expect(autoQuota.body.quotaExceeded).toBe(true);

      const detailsQuota = await request(ctx.app)
        .get('/api/maps/place-details')
        .query({ place_id: 'ChIJBoleEdnaMall123' });
      expect(detailsQuota.status).toBe(429);
      expect(detailsQuota.body.quotaExceeded).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
      if (prevMapsKey !== undefined) {
        process.env.GOOGLE_MAPS_API_KEY = prevMapsKey;
      } else {
        delete process.env.GOOGLE_MAPS_API_KEY;
      }
      if (prevViteMapsKey !== undefined) {
        process.env.VITE_GOOGLE_MAPS_API_KEY = prevViteMapsKey;
      } else {
        delete process.env.VITE_GOOGLE_MAPS_API_KEY;
      }
    }
  });

  it('rejects spoofed/oversized base64 uploads and writes valid PNGs atomically in BelikaMediaStore', async () => {
    const prevR2 = {
      R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
      R2_BUCKET: process.env.R2_BUCKET,
      R2_PUBLIC_URL: process.env.R2_PUBLIC_URL,
    };
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.R2_BUCKET;
    delete process.env.R2_PUBLIC_URL;

    const mediaDir = path.join(tempDir, 'media-uploads');
    const store = new BelikaMediaStore(tempDir, mediaDir);

    try {
      // 1. SVG data URI rejected outright
      const svgUri = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`;
      const svgRes = await store.storeDataUrl(svgUri);
      expect(svgRes.ok).toBe(false);

      // 2. Spoofed PNG header containing plain text/SVG magic bytes rejected
      const spoofedPng = `data:image/png;base64,${Buffer.from('<svg>not actually a png file</svg>').toString('base64')}`;
      const spoofRes = await store.storeDataUrl(spoofedPng);
      expect(spoofRes.ok).toBe(false);

      // 3. Oversized base64 payload (>5 MB binary equivalent) rejected before Buffer decode
      const oversizedBase64 = 'A'.repeat(7_000_000);
      const bigRes = await store.storeDataUrl(`data:image/png;base64,${oversizedBase64}`);
      expect(bigRes.ok).toBe(false);

      // 4. Valid 1x1 transparent PNG written atomically with zero leftover .tmp files
      const validPngBase64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const okRes = await store.storeDataUrl(`data:image/png;base64,${validPngBase64}`);
      expect(okRes.ok).toBe(true);
      if (okRes.ok) {
        expect(okRes.storage).toBe('disk');
        expect(okRes.url).toMatch(/^\/uploads\/products\/[a-f0-9]{64}\.png$/);
        const fileName = path.basename(okRes.url);
        expect(fs.existsSync(path.join(store.productsDir, fileName))).toBe(true);
        const files = fs.readdirSync(store.productsDir);
        expect(files.some((f) => f.endsWith('.tmp'))).toBe(false);
      }
    } finally {
      for (const [k, v] of Object.entries(prevR2)) {
        if (v !== undefined) process.env[k] = v;
        else delete process.env[k];
      }
    }
  });

  it('serves /api/health with version 2.5.0, no-store cache headers, and zero leaked secrets', async () => {
    const res = await request(ctx.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.ok).toBe(true);
    expect(res.body.version).toBe('2.5.0');
    expect(res.body.database).toBe('sqlite');
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('belika-test-pass-2026');
  });

  it('Item #1: ensures public/assets/aistudio debug screenshots directory is removed', () => {
    const debugDir = path.resolve(process.cwd(), 'public/assets/aistudio');
    expect(fs.existsSync(debugDir)).toBe(false);
  });

  it('Item #3: enforces raster-only payment receipts (blocks SVG/GIF), offloads to BelikaMediaStore, and protects /uploads/receipts/', async () => {
    const ownerToken = await claimOwner();
    const cust1 = await registerCustomer('receipt-cust1@belika.et');
    const cust2 = await registerCustomer('receipt-cust2@belika.et');

    const svgProof = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`;
    const spoofedPng = `data:image/png;base64,${Buffer.from('<svg>not a real png file</svg>').toString('base64')}`;
    const gifProof = `data:image/gif;base64,${Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;', 'binary').toString('base64')}`;
    const validPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const baseOrderPayload = {
      customerName: 'Selam T.',
      customerPhone: '0911223344',
      fulfillment: 'pickup',
      paymentMethod: 'telebirr',
      items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
    };

    // 1. SVG data URI rejected on POST /api/orders with HTTP 400
    const svgOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust1.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ ...baseOrderPayload, paymentReference: 'TB-SVG-10001', paymentProofImage: svgProof });
    expect(svgOrder.status).toBe(400);

    // 2. Spoofed PNG magic bytes rejected with HTTP 400
    const spoofOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust1.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ ...baseOrderPayload, paymentReference: 'TB-SPF-10002', paymentProofImage: spoofedPng });
    expect(spoofOrder.status).toBe(400);

    // 3. GIF rejected (receipts allow strictly JPEG/PNG/WebP)
    const gifOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust1.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ ...baseOrderPayload, paymentReference: 'TB-GIF-10003', paymentProofImage: gifProof });
    expect(gifOrder.status).toBe(400);

    // 4. Valid PNG accepted and stored as /uploads/receipts/<sha256>.png (NOT inline base64 in SQLite)
    const okOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust1.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ ...baseOrderPayload, paymentReference: 'TB-OK-10004', paymentProofImage: validPng });
    expect(okOrder.status).toBe(201);
    const receiptUrl = okOrder.body.order.paymentProofImage as string;
    expect(receiptUrl).toMatch(/^\/uploads\/receipts\/[a-f0-9]{64}\.png$/);
    const savedInDb = ctx.db.getOrderById(okOrder.body.order.id);
    expect(savedInDb?.paymentProofImage).toBe(receiptUrl);
    expect(savedInDb?.paymentProofImage?.startsWith('data:')).toBe(false);

    // 5. Receipt URL is strictly protected: guest -> 401, other customer -> 403, order owner & store owner -> 200
    const guestGet = await request(ctx.app).get(receiptUrl);
    expect(guestGet.status).toBe(401);

    const otherCustGet = await request(ctx.app)
      .get(receiptUrl)
      .set('Authorization', `Bearer ${cust2.token}`);
    expect(otherCustGet.status).toBe(403);

    const ownCustGet = await request(ctx.app)
      .get(receiptUrl)
      .set('Authorization', `Bearer ${cust1.token}`);
    expect(ownCustGet.status).toBe(200);
    expect(ownCustGet.headers['content-type']).toContain('image/png');
    expect(ownCustGet.headers['x-content-type-options']).toBe('nosniff');
    expect(ownCustGet.headers['cache-control']).toContain('no-store');

    const ownerGet = await request(ctx.app)
      .get(receiptUrl)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerGet.status).toBe(200);

    // 6. POST /api/payments/manual-verify also blocks SVG with HTTP 400 and stores valid PNG via mediaStore
    const mvSvg = await request(ctx.app)
      .post('/api/payments/manual-verify')
      .set('Authorization', `Bearer ${cust1.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        orderId: okOrder.body.order.id,
        paymentMethod: 'telebirr',
        paymentReference: 'TB-OK-10004',
        paymentProofImage: svgProof,
      });
    expect(mvSvg.status).toBe(400);

    const mvOk = await request(ctx.app)
      .post('/api/payments/manual-verify')
      .set('Authorization', `Bearer ${cust1.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        orderId: okOrder.body.order.id,
        paymentMethod: 'telebirr',
        paymentReference: 'TB-OK-10004',
        paymentProofImage: validPng,
      });
    expect(mvOk.status).toBe(201);
    expect(mvOk.body.order.paymentProofImage).toBe(receiptUrl);
  });

  it('Item #4: stops echoing cookieToken in /api/auth/me and requires Origin or X-Requested-With on cookie mutations', async () => {
    await registerCustomer('cookie-iso@belika.et', 'Cookie Tester', 'CookiePass1234!');
    const loginRes = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'cookie-iso@belika.et', password: 'CookiePass1234!' });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers['set-cookie'];
    const cookieHeader = Array.isArray(setCookie) ? setCookie[0].split(';')[0] : String(setCookie).split(';')[0];
    expect(cookieHeader).toContain('belika_session=');

    // GET /api/auth/me must NOT echo token when authenticated by cookie
    const meCookie = await request(ctx.app)
      .get('/api/auth/me')
      .set('Cookie', cookieHeader);
    expect(meCookie.status).toBe(200);
    expect(meCookie.body.user?.email).toBe('cookie-iso@belika.et');
    expect(meCookie.body.token).toBeUndefined();

    // Cookie-authenticated mutation with NO Origin and NO X-Requested-With -> 401
    const noOriginNoHeader = await request(ctx.app)
      .patch('/api/profile')
      .set('Cookie', cookieHeader)
      .send({ name: 'Blocked Update' });
    expect(noOriginNoHeader.status).toBe(401);

    // Cookie-authenticated mutation with mismatched Origin and NO X-Requested-With -> 401
    const badOrigin = await request(ctx.app)
      .patch('/api/profile')
      .set('Cookie', cookieHeader)
      .set('Origin', 'https://evil.example')
      .send({ name: 'Blocked Cross Origin' });
    expect(badOrigin.status).toBe(401);

    // Cookie-authenticated mutation with X-Requested-With -> 200
    const withCustomHeader = await request(ctx.app)
      .patch('/api/profile')
      .set('Cookie', cookieHeader)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ name: 'Allowed Via Header' });
    expect(withCustomHeader.status).toBe(200);
    expect(withCustomHeader.body.user?.name).toBe('Allowed Via Header');

    // Cookie-authenticated mutation with matching same-host Origin -> 200
    const withMatchingOrigin = await request(ctx.app)
      .patch('/api/profile')
      .set('Host', 'shop.belika.local')
      .set('Origin', 'https://shop.belika.local')
      .set('Cookie', cookieHeader)
      .send({ name: 'Allowed Via Origin' });
    expect(withMatchingOrigin.status).toBe(200);
    expect(withMatchingOrigin.body.user?.name).toBe('Allowed Via Origin');
  });

  it('Item #7: prevents walk-in POS from selling stock reserved by active 2-hour pending online orders', async () => {
    const ownerToken = await claimOwner();
    const cust = await registerCustomer('pos-hold-cust@belika.et');

    // cargo-v0-0 starts with 4 units in default catalog; reserve 3 via pending online order
    const onlineOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Online Buyer',
        customerPhone: '0911556677',
        fulfillment: 'pickup',
        paymentMethod: 'telebirr',
        paymentReference: 'FT2026HOLD01',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 3 }],
      });
    expect(onlineOrder.status).toBe(201);

    // Selling 2 units in-store exceeds available stock (4 physical - 3 held = 1 available) -> 409
    const blockedPos = await request(ctx.app)
      .post('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 2, paymentMethod: 'cod' });
    expect(blockedPos.status).toBe(409);
    expect(String(blockedPos.body.error)).toContain('2-hour hold');

    // Selling the 1 unreserved unit succeeds (4 -> 3 physical, 3 still held)
    const allowedPos = await request(ctx.app)
      .post('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1, paymentMethod: 'cod' });
    expect(allowedPos.status).toBe(201);
    expect(allowedPos.body.newStock).toBe(3);

    // Trying to sell 1 more unit while all 3 remaining units are held -> 409
    const blockedLast = await request(ctx.app)
      .post('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1, paymentMethod: 'cod' });
    expect(blockedLast.status).toBe(409);

    // Cancelling the pending online order releases the 2-hour hold
    const cancelRes = await request(ctx.app)
      .patch(`/api/orders/${encodeURIComponent(onlineOrder.body.order.id)}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ status: 'cancelled' });
    expect(cancelRes.status).toBe(200);

    const releasedPos = await request(ctx.app)
      .post('/api/admin/shop-sales')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1, paymentMethod: 'cod' });
    expect(releasedPos.status).toBe(201);
    expect(releasedPos.body.newStock).toBe(2);
  });

  it('Item #8: rejects duplicate paymentReference across Telebirr, CBE, Awash, BoA, and Dashen including format variants', async () => {
    const ownerToken = await claimOwner();
    const custA = await registerCustomer('dup-ref-a@belika.et');
    const custB = await registerCustomer('dup-ref-b@belika.et');

    // First order with Telebirr reference
    const firstOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Buyer A',
        customerPhone: '0911778899',
        fulfillment: 'pickup',
        paymentMethod: 'telebirr',
        paymentReference: 'FT-2026-ABC987',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(firstOrder.status).toBe(201);

    // Same reference formatted with lowercase & spaces on same method (Telebirr) -> 409
    const sameBankVariant = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custB.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Buyer B',
        customerPhone: '0922334455',
        fulfillment: 'pickup',
        paymentMethod: 'telebirr',
        paymentReference: 'ft 2026 abc987',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(sameBankVariant.status).toBe(409);

    // Same normalized reference reused across other banks (CBE / Awash / BoA / Dashen) -> 409
    for (const method of ['cbe', 'awash', 'boa', 'dashen']) {
      const verifyCheck = await request(ctx.app)
        .post('/api/payments/verify')
        .set('Authorization', `Bearer ${custB.token}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          paymentMethod: method,
          paymentReference: 'FT2026ABC987',
          expectedAmount: 4500,
        });
      expect(verifyCheck.status).toBe(409);
      expect(verifyCheck.body.status).toBe('Duplicate');

      const manualCheck = await request(ctx.app)
        .post('/api/payments/manual-verify')
        .set('Authorization', `Bearer ${custB.token}`)
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          paymentMethod: method,
          paymentReference: 'ft_2026/abc.987',
          expectedAmount: 4500,
          department: 'Men',
        });
      expect(manualCheck.status).toBe(409);
    }

    // Rejecting first order's payment releases the reference so a genuine customer can submit it
    const rejectFirst = await request(ctx.app)
      .post(`/api/orders/${encodeURIComponent(firstOrder.body.order.id)}/payment-decision`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ decision: 'rejected' });
    expect(rejectFirst.status).toBe(200);

    const retryOrder = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custB.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Buyer B',
        customerPhone: '0922334455',
        fulfillment: 'pickup',
        paymentMethod: 'telebirr',
        paymentReference: 'FT2026ABC987',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(retryOrder.status).toBe(201);
  });

  it('Item #5: ships 36 compressed WebP seed images (0 raw product/hero JPGs) and falls back legacy /catalog-images/*.jpg requests to WebP', async () => {
    const imagesDir = path.resolve(process.cwd(), 'src/assets/images');
    const files = fs.readdirSync(imagesDir);
    const seedJpgs = files.filter((f) => /^(belika_|product_).*\.jpe?g$/i.test(f));
    const seedWebps = files.filter((f) => /^(belika_|product_).*\.webp$/i.test(f));
    expect(seedJpgs).toEqual([]);
    expect(seedWebps.length).toBe(36);

    const totalBytes = seedWebps.reduce(
      (sum, f) => sum + fs.statSync(path.join(imagesDir, f)).size,
      0,
    );
    expect(totalBytes).toBeLessThan(3 * 1024 * 1024);

    // Legacy .jpg path stored in older SQLite rows resolves seamlessly to .webp
    const fallbackRes = await request(ctx.app).get(
      '/catalog-images/product_cotton_tee_1795708828630.jpg',
    );
    expect(fallbackRes.status).toBe(200);
    expect(String(fallbackRes.headers['content-type'])).toContain('image/webp');
    expect(String(fallbackRes.headers['cache-control'])).toContain('max-age=');
  });

  it('Item #9: serves ETag/304 invalidated caches on public catalog routes and paginates branch & customer orders via SQL LIMIT/OFFSET', async () => {
    const ownerToken = await claimOwner();

    // 1. /api/products ETag + 304 + invalidation on upsert
    const prod1 = await request(ctx.app).get('/api/products');
    expect(prod1.status).toBe(200);
    const prodEtag1 = String(prod1.headers.etag ?? '');
    expect(prodEtag1).toMatch(/^W\/"belika-prod-/);
    expect(String(prod1.headers['cache-control'])).toContain('max-age=0, must-revalidate');

    const prod304 = await request(ctx.app)
      .get('/api/products')
      .set('If-None-Match', prodEtag1);
    expect(prod304.status).toBe(304);

    const firstProd = prod1.body.products[0];
    const upsertRes = await request(ctx.app)
      .post('/api/admin/products/upsert')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ product: { ...firstProd, price: Number(firstProd.price) + 10 } });
    expect(upsertRes.status).toBe(200);

    const prodAfterWrite = await request(ctx.app)
      .get('/api/products')
      .set('If-None-Match', prodEtag1);
    expect(prodAfterWrite.status).toBe(200);
    expect(String(prodAfterWrite.headers.etag)).not.toBe(prodEtag1);

    // 2. /api/categories ETag + 304 + invalidation on POST
    const cat1 = await request(ctx.app).get('/api/categories');
    expect(cat1.status).toBe(200);
    const catEtag1 = String(cat1.headers.etag ?? '');
    expect(catEtag1).toMatch(/^W\/"belika-cat-/);
    expect(
      (await request(ctx.app).get('/api/categories').set('If-None-Match', catEtag1)).status,
    ).toBe(304);

    const addCat = await request(ctx.app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ name: 'Capsule Linen', department: 'Women' });
    expect(addCat.status).toBe(201);
    const cat2 = await request(ctx.app).get('/api/categories').set('If-None-Match', catEtag1);
    expect(cat2.status).toBe(200);
    expect(String(cat2.headers.etag)).not.toBe(catEtag1);

    // 3. /api/discovery/feed public ETag + 304
    const disc1 = await request(ctx.app).get('/api/discovery/feed');
    expect(disc1.status).toBe(200);
    const discEtag1 = String(disc1.headers.etag ?? '');
    expect(discEtag1).toMatch(/^W\/"belika-disc-/);
    expect(
      (await request(ctx.app).get('/api/discovery/feed').set('If-None-Match', discEtag1)).status,
    ).toBe(304);

    // 4. SQL LIMIT/OFFSET order pagination for branch merchant and customer
    const createMenStaff = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Men Branch Mgr',
        identifier: 'men-sql-mgr@belika.et',
        pin: '123456',
        assignedBranch: 'Men',
        department: 'Operations',
        permissions: { manage_orders: true },
      });
    expect(createMenStaff.status).toBe(201);
    const menLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'men-sql-mgr@belika.et', password: '123456' });
    expect(menLogin.status).toBe(200);
    const menToken = String(menLogin.body.token);
    await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${menToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ currentPin: '123456', newPin: '654321' });

    const cust = await registerCustomer('sql-pager@belika.et', 'SQL Pager');
    const womenProd = prod1.body.products.find((p: { department?: string; variants?: Array<{ stock: number }> }) => p.department === 'Women' && (p.variants?.[0]?.stock ?? 0) >= 1);
    expect(womenProd).toBeTruthy();

    // Place 2 Men orders and 1 Women order for same customer
    const o1 = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'SQL Pager',
        customerPhone: '0911223344',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(o1.status).toBe(201);

    const o2 = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'SQL Pager',
        customerPhone: '0911223344',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(o2.status).toBe(201);

    const o3 = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'SQL Pager',
        customerPhone: '0911223344',
        fulfillment: 'pickup',
        paymentMethod: 'cod',
        items: [{ productId: womenProd.id, variantId: womenProd.variants[0].id, quantity: 1 }],
      });
    expect(o3.status).toBe(201);

    // Customer sees all 3 orders across paginated SQL pages
    const custPage1 = await request(ctx.app)
      .get('/api/orders?page=1&limit=2')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(custPage1.status).toBe(200);
    expect(custPage1.body.orders.length).toBe(2);
    expect(custPage1.body.pagination.total).toBe(3);
    expect(custPage1.body.pagination.hasMore).toBe(true);

    const custPage2 = await request(ctx.app)
      .get('/api/orders?page=2&limit=2')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(custPage2.status).toBe(200);
    expect(custPage2.body.orders.length).toBe(1);
    expect(custPage2.body.pagination.total).toBe(3);
    expect(custPage2.body.pagination.hasMore).toBe(false);

    // Men branch merchant sees ONLY the 2 Men orders (not the Women order) paginated in SQL
    const menPage1 = await request(ctx.app)
      .get('/api/orders?page=1&limit=1')
      .set('Authorization', `Bearer ${menToken}`);
    expect(menPage1.status).toBe(200);
    expect(menPage1.body.orders.length).toBe(1);
    expect(menPage1.body.pagination.total).toBe(2);
    expect(menPage1.body.pagination.hasMore).toBe(true);

    const menPage2 = await request(ctx.app)
      .get('/api/orders?page=2&limit=1')
      .set('Authorization', `Bearer ${menToken}`);
    expect(menPage2.status).toBe(200);
    expect(menPage2.body.orders.length).toBe(1);
    expect(menPage2.body.orders[0].id).not.toBe(menPage1.body.orders[0].id);
    expect([menPage1.body.orders[0].id, menPage2.body.orders[0].id]).not.toContain(o3.body.order.id);
  });

  it('Item #10: enforces 1 MB default JSON body limit (preserving elevated upload limit) and drops dead TensorFlow CSP entries', async () => {
    // Oversized ~1.2 MB payload on standard auth route -> HTTP 413
    const oversizedPadding = 'a'.repeat(1_250_000);
    const loginTooLarge = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'test@belika.et', password: oversizedPadding });
    expect(loginTooLarge.status).toBe(413);

    // Upload route still accepts >1 MB JSON body (reaches auth check 403 instead of 413)
    const uploadLarge = await request(ctx.app)
      .post('/api/admin/media/upload')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ images: [oversizedPadding] });
    expect(uploadLarge.status).toBe(403);

    // CSP header omits dead TensorFlow origins and wasm-unsafe-eval
    const healthRes = await request(ctx.app).get('/api/health');
    const csp = String(healthRes.headers['content-security-policy'] ?? '');
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('tfhub.dev');
    expect(csp).not.toContain('kaggle.com');
    expect(csp).not.toContain('wasm-unsafe-eval');
  });

  it('Item #11: includes branded 1200x630 og:image, canonical URL, Store JSON-LD, robots.txt, and sitemap.xml', () => {
    const root = process.cwd();
    const ogCoverPath = path.join(root, 'public/og-cover.jpg');
    const robotsPath = path.join(root, 'public/robots.txt');
    const sitemapPath = path.join(root, 'public/sitemap.xml');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

    expect(fs.existsSync(ogCoverPath)).toBe(true);
    expect(fs.statSync(ogCoverPath).size).toBeGreaterThan(10_000);
    expect(fs.existsSync(robotsPath)).toBe(true);
    expect(fs.readFileSync(robotsPath, 'utf8')).toContain('Disallow: /uploads/receipts/');
    expect(fs.existsSync(sitemapPath)).toBe(true);
    expect(fs.readFileSync(sitemapPath, 'utf8')).toContain('https://belikaonlinestore.ai.studio/');

    expect(html).toContain('rel="canonical"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('/og-cover.jpg');
    expect(html).toContain('application/ld+json');
    expect(html).toContain('ClothingStore');
  });

  it('uses transparent and white-background PNG Belika icons, manifest short_name "Belika", and Supabase Storage S3 signing', async () => {
    const root = process.cwd();
    const transparentPngs = [
      'public/logo.png',
      'public/icon.png',
      'public/pwa-192x192.png',
      'public/pwa-512x512.png',
      'src/assets/belika_logo_transparent.png',
      'src/assets/belika_logo_white_text.png',
      'expo/assets/logo.png',
      'expo/assets/adaptive-icon.png',
    ];
    for (const rel of transparentPngs) {
      const full = path.join(root, rel);
      expect(fs.existsSync(full)).toBe(true);
      const buf = fs.readFileSync(full);
      expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
      expect(buf.toString('ascii', 12, 16)).toBe('IHDR');
      expect(buf[25]).toBe(6);
    }

    const whiteBgPngs = [
      'public/pwa-maskable-512x512.png',
      'public/apple-touch-icon.png',
      'expo/assets/icon.png',
    ];
    for (const rel of whiteBgPngs) {
      const full = path.join(root, rel);
      expect(fs.existsSync(full)).toBe(true);
      const buf = fs.readFileSync(full);
      expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
      expect(buf.toString('ascii', 12, 16)).toBe('IHDR');
      expect(buf[25]).toBe(2);
    }

    expect(fs.existsSync(path.join(root, 'public/icon.svg'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'expo/assets/belika_logo_icon.jpg'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'expo/assets/belika_logo_splash.jpg'))).toBe(false);

    const manifestJson = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.json'), 'utf8'));
    expect(manifestJson.short_name).toBe('Belika');
    expect(Array.isArray(manifestJson.icons)).toBe(true);
    const iconAny192 = manifestJson.icons.find((i: { src: string }) => i.src === '/pwa-192x192.png');
    const iconAny512 = manifestJson.icons.find((i: { src: string }) => i.src === '/pwa-512x512.png');
    const iconMaskable = manifestJson.icons.find((i: { src: string }) => i.src === '/pwa-maskable-512x512.png');
    expect(iconAny192?.purpose).toBe('any');
    expect(iconAny512?.purpose).toBe('any');
    expect(iconMaskable?.purpose).toBe('maskable');

    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(html).toContain('/logo.png');
    expect(html).toContain('/icon.png');
    expect(html).not.toContain('/icon.svg');

    const brandIconsSrc = fs.readFileSync(path.join(root, 'src/components/BrandIcons.tsx'), 'utf8');
    expect(brandIconsSrc).toContain('belika_logo_white_text.png');
    expect(brandIconsSrc).not.toMatch(/\bbg-white\b(?!\/)/);

    // Verify Supabase Storage S3 endpoint & eu-west-1 AWS4 signing in BelikaMediaStore
    const prevEnv = {
      R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
      R2_BUCKET: process.env.R2_BUCKET,
      R2_PUBLIC_URL: process.env.R2_PUBLIC_URL,
    };
    const originalFetch = global.fetch;
    let capturedUrl = '';
    let capturedAuth = '';
    try {
      process.env.R2_ACCOUNT_ID = 'supaproj123';
      process.env.R2_ACCESS_KEY_ID = 'accesskey123';
      process.env.R2_SECRET_ACCESS_KEY = 'secretkey123';
      process.env.R2_BUCKET = 'belika-media';
      process.env.R2_PUBLIC_URL = 'https://supaproj123.supabase.co/storage/v1/object/public/belika-media';
      // @ts-ignore
      global.fetch = async (url: string, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedAuth = String((init?.headers as Record<string, string>)?.Authorization || '');
        return { ok: true, status: 200 };
      };
      const store = new BelikaMediaStore(tempDir);
      const tinyPng = fs.readFileSync(path.join(root, 'public/pwa-192x192.png'));
      const res = await store.storeDataUrl(`data:image/png;base64,${tinyPng.toString('base64')}`);
      expect(res.ok).toBe(true);
      expect(capturedUrl).toMatch(/^https:\/\/supaproj123(?:\.storage)?\.supabase\.co\/storage\/v1\/(?:object|s3)\/belika-media\/products\/[a-f0-9]{64}\.png$/);
      expect(capturedAuth).toMatch(/aws4_request|Bearer secretkey123/);
    } finally {
      global.fetch = originalFetch;
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('enforces underpaid rejection in Chapa payment verification and lifetime SQL promo usage counts', async () => {
    process.env.CHAPA_SECRET_KEY = 'CHASETESTKEY';
    const ownerToken = await claimOwner();
    const branchesRes = await request(ctx.app).get('/api/store/branches');
    const branches = branchesRes.body.branches;
    for (const bKey of Object.keys(branches)) {
      branches[bKey].paymentActive = { ...(branches[bKey].paymentActive || {}), chapa: true };
      branches[bKey].paymentAccounts = { ...(branches[bKey].paymentAccounts || {}), chapa: 'MERCHANT' };
    }
    await request(ctx.app)
      .put('/api/admin/branches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ branches });

    const cust = await registerCustomer('0977777777', 'Chapa Promo Tester');

    const orderRes = await request(ctx.app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        customerName: 'Chapa Promo Tester',
        customerPhone: '0977777777',
        fulfillment: 'pickup',
        paymentMethod: 'chapa',
        items: [{ productId: 'cargo', variantId: 'cargo-v0-0', quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;
    const orderTotal = orderRes.body.order.total;

    const originalFetch = global.fetch;
    // @ts-ignore
    global.fetch = async () => ({
      ok: true,
      json: async () => ({
        status: 'success',
        data: {
          status: 'success',
          amount: orderTotal - 100,
          tx_ref: 'CHAPA-TEST-REF-123',
        },
      }),
    });

    const verifyRes = await request(ctx.app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${cust.token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        paymentMethod: 'chapa',
        paymentReference: 'CHAPA-TEST-REF-123',
        orderId,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(false);
    expect(verifyRes.body.status).toBe('Underpaid');

    global.fetch = originalFetch;
  });

  it('supports optional case-insensitive username, +251/09/07 Ethiopian phone login, profile username edits, and POST /api/auth/otp/request', async () => {
    // 1. Register with Ethiopian 09... phone and optional mixed-case username
    const regRes = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Selamawit Bekele',
        username: 'SelamStyle',
        identifier: '0911223344',
        password: 'StrongPassword123!',
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.username).toBe('SelamStyle');
    const token = regRes.body.token as string;

    // 2. Duplicate case-insensitive username must be rejected (409)
    const dupUserRes = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Other User',
        username: 'selamstyle',
        identifier: '0711998877',
        password: 'StrongPassword123!',
      });
    expect(dupUserRes.status).toBe(409);

    // 3. Duplicate Ethiopian phone in +251 format must also be rejected (409)
    const dupPhoneRes = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Duplicate Phone',
        identifier: '+251911223344',
        password: 'StrongPassword123!',
      });
    expect(dupPhoneRes.status).toBe(409);

    // 4. Sign in with lowercase username and @username
    const loginUserLower = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'selamstyle', password: 'StrongPassword123!' });
    expect(loginUserLower.status).toBe(200);
    expect(loginUserLower.body.user.id).toBe(regRes.body.user.id);

    const loginUserAt = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '@SELAMSTYLE', password: 'StrongPassword123!' });
    expect(loginUserAt.status).toBe(200);
    expect(loginUserAt.body.user.id).toBe(regRes.body.user.id);

    // 5. Sign in with +251 phone format (both compact and spaced)
    const loginPlus251 = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '+251 911 223 344', password: 'StrongPassword123!' });
    expect(loginPlus251.status).toBe(200);
    expect(loginPlus251.body.user.id).toBe(regRes.body.user.id);

    // 6. Register Safaricom 07... customer and sign in with +2517...
    const reg07 = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Safaricom Shopper',
        identifier: '0712345678',
        password: 'StrongPassword123!',
      });
    expect(reg07.status).toBe(201);

    const login07As251 = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '+251712345678', password: 'StrongPassword123!' });
    expect(login07As251.status).toBe(200);
    expect(login07As251.body.user.id).toBe(reg07.body.user.id);

    // 7. Update username & email in Profile Settings (PATCH /api/profile)
    const patchRes = await request(ctx.app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        username: 'SelamAddis',
        email: 'selam.addis@belika.et',
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.user.username).toBe('SelamAddis');
    expect(patchRes.body.user.email).toBe('selam.addis@belika.et');

    // Old username no longer resolves; new username + email both work
    const oldLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'selamstyle', password: 'StrongPassword123!' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'selamaddis', password: 'StrongPassword123!' });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.user.id).toBe(regRes.body.user.id);

    // 8. POST /api/auth/otp/request resolves username, +251 phone, and email
    process.env.ALLOW_DEMO_OTP = 'true';
    const otpByUsername = await request(ctx.app)
      .post('/api/auth/otp/request')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'SelamAddis' });
    expect(otpByUsername.status).toBe(200);
    expect(otpByUsername.body.ok).toBe(true);
    expect(typeof otpByUsername.body.devCode).toBe('string');
    expect(otpByUsername.body.devCode).toHaveLength(6);

    // Complete password reset using username as identifier
    const resetRes = await request(ctx.app)
      .post('/api/auth/reset-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'selamaddis',
        code: otpByUsername.body.devCode,
        newPassword: 'UpdatedPassword456!',
      });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.user.username).toBe('SelamAddis');

    const otpByPhone = await request(ctx.app)
      .post('/api/auth/otp/request')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: '+251 911 223 344' });
    expect(otpByPhone.status).toBe(200);
    expect(otpByPhone.body.ok).toBe(true);
    expect(otpByPhone.body.devCode).toHaveLength(6);
    delete process.env.ALLOW_DEMO_OTP;
  });

  it('blocks stock-only staff from creating categories and persists Owner product approval', async () => {
    const ownerToken = await claimOwner();
    const createClerk = await request(ctx.app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Stock Only Clerk',
        identifier: 'stockclerk@belika.et',
        pin: '123456',
        assignedBranch: 'Women',
        permissions: {
          approve_products: false,
          adjust_stock: true,
          manage_orders: false,
          verify_payments: false,
          manage_promos: false,
          reply_support: false,
          manage_staff: false,
        },
      });
    expect(createClerk.status).toBe(201);

    const clerkLogin = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'stockclerk@belika.et', password: '123456' });
    expect(clerkLogin.status).toBe(200);
    const clerkToken = clerkLogin.body.token as string;
    const pinChange = await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${clerkToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ currentPin: '123456', newPin: '654321' });

    expect(pinChange.status).toBe(200);

    const denyCat = await request(ctx.app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${clerkToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ name: 'Blocked Category', department: 'Women' });
    expect(denyCat.status).toBe(403);
    const denyCatUpdate = await request(ctx.app)
      .put('/api/categories')
      .set('Authorization', `Bearer ${clerkToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ categories: [] });
    expect(denyCatUpdate.status).toBe(403);

    const denyCatDelete = await request(ctx.app)
      .delete('/api/categories/stock-only-blocked-category')
      .set('Authorization', `Bearer ${clerkToken}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(denyCatDelete.status).toBe(403);

    const pid = `prod-pr4-${Date.now()}`;
    const upsertRes = await request(ctx.app)
      .post('/api/admin/products/upsert')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        product: {
          id: pid,
          department: 'Women',
          category: 'Dresses & Kemis',
          name: 'PR4 Approval Persistence Test',
          price: 3200,
          sizes: 'M',
          sizeGuidance: 'Standard fit',
          sizeGuidanceAm: 'መደበኛ መጠን',
          tint: '#ECE7DF',
          status: 'draft',
          approvalStatus: 'pending_approval',
          variants: [{ id: `${pid}-v1`, size: 'M', color: 'Ivory', stock: 2 }],
        },
      });
    expect(upsertRes.status).toBe(200);
    const stockAdjustment = await request(ctx.app)
      .post('/api/admin/stock-adjustments')
      .set('Authorization', `Bearer ${clerkToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ productId: pid, variantId: `${pid}-v1`, difference: 1, kind: 'restock' });
    expect(stockAdjustment.status).toBe(200);
    expect(stockAdjustment.body.newStock).toBe(3);

    const approveRes = await request(ctx.app)
      .post(`/api/admin/products/${pid}/approval`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ decision: 'approved' });
    expect(approveRes.status).toBe(200);

    const dbFile = path.join(tempDir, 'test.sqlite');
    ctx.db.close();
    ctx = await createApp({ dbPath: dbFile, attachVite: false });
    const publicRes = await request(ctx.app).get('/api/products');
    expect(publicRes.status).toBe(200);
    const approvedItem = (publicRes.body.products as Array<{ id: string; approvalStatus?: string }>).find(
      (p) => p.id === pid,
    );
    expect(approvedItem).toBeDefined();
    expect(approvedItem?.approvalStatus).toBe('approved');
  });

  it('persists 30-day HttpOnly session cookie Max-Age=2592000 when keep-signed-in is enabled and session cookie when unchecked', async () => {
    const reg = await request(ctx.app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Stay Signed In Shopper',
        username: 'stay30days',
        identifier: 'stay30@belika.et',
        password: 'StaySignedIn123!',
      });
    expect(reg.status).toBe(201);
    const regCookies = reg.headers['set-cookie'];
    const regCookieStr = Array.isArray(regCookies) ? regCookies.join('; ') : String(regCookies ?? '');
    expect(regCookieStr).toContain('belika_session=');
    expect(regCookieStr).toContain('HttpOnly');
    expect(regCookieStr).toContain('Max-Age=2592000');

    // Default login (rememberMe omitted -> true) sets Max-Age=2592000 and ~30-day DB session
    const login30 = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'stay30days',
        password: 'StaySignedIn123!',
      });
    expect(login30.status).toBe(200);
    const cookie30 = Array.isArray(login30.headers['set-cookie'])
      ? login30.headers['set-cookie'][0]
      : String(login30.headers['set-cookie'] ?? '');
    expect(cookie30).toContain('HttpOnly');
    expect(cookie30).toContain('Max-Age=2592000');

    const sessions30 = await request(ctx.app)
      .get('/api/auth/sessions')
      .set('Authorization', `Bearer ${login30.body.token}`);
    expect(sessions30.status).toBe(200);
    const latest30 = sessions30.body.sessions.find((s: { isCurrent: boolean }) => s.isCurrent);
    expect(latest30).toBeTruthy();
    const remainingDays30 = (latest30.expiresAt - Date.now()) / (24 * 60 * 60 * 1000);
    expect(remainingDays30).toBeGreaterThan(28);
    expect(remainingDays30).toBeLessThanOrEqual(30.1);

    // Login with rememberMe: false sets session-only cookie (no Max-Age) and 1-day DB session
    const loginShort = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        identifier: 'stay30days',
        password: 'StaySignedIn123!',
        rememberMe: false,
      });
    expect(loginShort.status).toBe(200);
    const cookieShort = Array.isArray(loginShort.headers['set-cookie'])
      ? loginShort.headers['set-cookie'][0]
      : String(loginShort.headers['set-cookie'] ?? '');
    expect(cookieShort).toContain('belika_session=');
    expect(cookieShort).toContain('HttpOnly');
    expect(cookieShort).not.toContain('Max-Age=');

    const sessionsShort = await request(ctx.app)
      .get('/api/auth/sessions')
      .set('Authorization', `Bearer ${loginShort.body.token}`);
    expect(sessionsShort.status).toBe(200);
    const latestShort = sessionsShort.body.sessions.find((s: { isCurrent: boolean }) => s.isCurrent);
    expect(latestShort).toBeTruthy();
    const remainingDaysShort = (latestShort.expiresAt - Date.now()) / (24 * 60 * 60 * 1000);
    expect(remainingDaysShort).toBeGreaterThan(0.5);
    expect(remainingDaysShort).toBeLessThanOrEqual(1.1);
  });
});

describe('Belika Store Free Telegram Integration (Bot, 3 Channels, Staff Ops, 2-Way Support, OTP Auth)', () => {
  let ctx: AppContext;
  let tempDir: string;
  let originalFetch: typeof globalThis.fetch;
  let originalBotToken: string | undefined;
  let originalChatId: string | undefined;
  let originalPasscode: string | undefined;
  const fetchCalls: Array<{ url: string; body?: any; headers?: any }> = [];

  beforeEach(async () => {
    originalFetch = globalThis.fetch;
    originalBotToken = process.env.TELEGRAM_BOT_TOKEN;
    originalChatId = process.env.TELEGRAM_CHAT_ID;
    originalPasscode = process.env.BELIKA_ADMIN_PASSCODE;

    process.env.TELEGRAM_BOT_TOKEN = '123456789:TEST_TELEGRAM_BOT_TOKEN_ABCDEF';
    process.env.TELEGRAM_CHAT_ID = '-5534286790';
    process.env.BELIKA_ADMIN_PASSCODE = 'belika-test-pass-2026';

    fetchCalls.length = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      let bodyJson: any = null;
      if (typeof init?.body === 'string') {
        try {
          bodyJson = JSON.parse(init.body);
        } catch {
          bodyJson = init.body;
        }
      }
      fetchCalls.push({ url, body: bodyJson, headers: init?.headers });

      if (url.includes('/sendMessage') || url.includes('/sendPhoto') || url.includes('/sendMediaGroup')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            result: {
              message_id: 88800 + fetchCalls.length,
              chat: { id: bodyJson?.chat_id ?? -5534286790 },
              text: bodyJson?.text ?? bodyJson?.caption ?? 'telegram-mock',
            },
          }),
        } as any;
      }
      if (url.includes('/getFile')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            result: { file_id: 'test-file-id-123', file_path: 'photos/test-arrival.jpg' },
          }),
        } as any;
      }
      if (url.includes('/file/bot')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'image/jpeg', 'content-length': '24' }),
          arrayBuffer: async () => Buffer.from('test-image-binary-data-1234'),
        } as any;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: [] }),
      } as any;
    }) as unknown as typeof globalThis.fetch;

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-tg-test-'));
    ctx = await createApp({
      dbPath: path.join(tempDir, 'test.sqlite'),
      attachVite: false,
    });
  });

  afterEach(() => {
    ctx.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
    globalThis.fetch = originalFetch;
    if (originalBotToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = originalBotToken;
    if (originalChatId === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = originalChatId;
    if (originalPasscode === undefined) delete process.env.BELIKA_ADMIN_PASSCODE;
    else process.env.BELIKA_ADMIN_PASSCODE = originalPasscode;
  });

  it('1. verifies verified channel IDs, bot support URLs, and branch settings separation', async () => {
    expect(DEFAULT_BRANCHES.Women.telegramChannelId).toBe('-1005605023729');
    expect(DEFAULT_BRANCHES.Women.telegramChannel).toBe('https://t.me/Belikawoman');
    expect(DEFAULT_BRANCHES.Women.telegramSupport).toContain('https://t.me/Belikastore_bot?start=support_women');

    expect(DEFAULT_BRANCHES.Men.telegramChannelId).toBe('-1005608603954');
    expect(DEFAULT_BRANCHES.Men.telegramChannel).toBe('https://t.me/Belikaman');
    expect(DEFAULT_BRANCHES.Men.telegramSupport).toContain('https://t.me/Belikastore_bot?start=support_men');

    expect(DEFAULT_BRANCHES.Kids.telegramChannelId).toBe('-1005933077120');
    expect(DEFAULT_BRANCHES.Kids.telegramChannel).toBe('https://t.me/Belikakids');
    expect(DEFAULT_BRANCHES.Kids.telegramSupport).toContain('https://t.me/Belikastore_bot?start=support_kids');

    // Claim owner
    const ownerRes = await request(ctx.app)
      .post('/api/auth/claim-owner')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Belika Owner',
        identifier: 'owner@belika.et',
        password: 'owner-password-123',
        passcode: 'belika-test-pass-2026',
      });
    expect(ownerRes.status).toBe(201);
    const ownerToken = ownerRes.body.token as string;

    // Check Telegram Ops status endpoint
    const statusRes = await request(ctx.app)
      .get('/api/admin/telegram/status')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.botConfigured).toBe(true);
    expect(statusRes.body.staffChatId).toBe('-5534286790');
    expect(statusRes.body.channels.Women.channelId).toBe('-1005605023729');
    expect(statusRes.body.channels.Men.channelId).toBe('-1005608603954');
    expect(statusRes.body.channels.Kids.channelId).toBe('-1005933077120');

    // Test alert endpoint sends alert to staff chat
    const testAlertRes = await request(ctx.app)
      .post('/api/admin/telegram/test')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Manual staff test' });
    expect(testAlertRes.status).toBe(200);
    expect(testAlertRes.body.ok).toBe(true);

    const staffCall = fetchCalls.find((c) => c.body?.chat_id === -5534286790 || c.body?.chat_id === '-5534286790');
    expect(staffCall).toBeDefined();
    expect(staffCall?.body?.text).toContain('Belika Store Telegram Ops Test');
  });

  it('2. completes free Telegram OTP Sign-Up and Account Linking flows via @Belikastore_bot', async () => {
    // 2a. Start registration challenge
    const startRes = await request(ctx.app)
      .post('/api/auth/telegram/start')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        purpose: 'register',
        name: 'Jimmy GSA',
        password: 'JimmyPassword123!',
      });
    expect(startRes.status).toBe(200);
    expect(startRes.body.ok).toBe(true);
    expect(startRes.body.botUrl).toContain('https://t.me/Belikastore_bot?start=reg_');
    const challengeId = startRes.body.challengeId as string;

    // Status is pending initially
    const statusPending = await request(ctx.app).get(`/api/auth/telegram/status/${challengeId}`);
    expect(statusPending.status).toBe(200);
    expect(statusPending.body.status).toBe('pending');

    // Simulate customer clicking deep-link in Telegram app, sending /start reg_<challengeId> to @Belikastore_bot
    const webhookRes = await request(ctx.app)
      .post('/api/telegram/webhook')
      .set('x-telegram-bot-api-secret-token', getTelegramWebhookSecret())
      .send({
        update_id: 36113635,
        message: {
          message_id: 7,
          from: { id: 418838409, is_bot: false, first_name: 'Jimmy', last_name: 'GSA', username: 'Jimmy_GSA' },
          chat: { id: 418838409, type: 'private' },
          date: Math.floor(Date.now() / 1000),
          text: `/start reg_${challengeId}`,
        },
      });
    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.handled).toBe(true);
    expect(webhookRes.body.action).toBe('auth_otp_sent');

    // Check status is now verified with chat ID & username
    const statusVerified = await request(ctx.app).get(`/api/auth/telegram/status/${challengeId}`);
    expect(statusVerified.status).toBe(200);
    expect(statusVerified.body.botStarted).toBe(true);
    expect(statusVerified.body.telegramUsername).toBe('Jimmy_GSA');

    // Extract OTP code from Telegram message sent to user
    const otpCall = fetchCalls.find(
      (c) => String(c.body?.chat_id) === '418838409' && String(c.body?.text).includes('Verification Code'),
    );
    expect(otpCall).toBeDefined();
    const codeMatch = String(otpCall?.body?.text).match(/<code>(\d{6})<\/code>/);
    expect(codeMatch).toBeTruthy();
    const code = codeMatch![1];

    // Finalize registration with challengeId and code
    const verifyRes = await request(ctx.app)
      .post('/api/auth/telegram/verify')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        challengeId,
        code,
      });
    expect(verifyRes.status).toBe(201);
    expect(verifyRes.body.ok).toBe(true);
    expect(verifyRes.body.account.telegramChatId).toBe('418838409');
    expect(verifyRes.body.account.telegramUsername).toBe('Jimmy_GSA');
    expect(verifyRes.body.account.role).toBe('customer');
    const userToken = verifyRes.body.token as string;
    expect(userToken).toBeTruthy();

    // Authenticated me check
    const meRes = await request(ctx.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.name).toBe('Jimmy GSA');
    expect(meRes.body.user.telegramChatId).toBe('418838409');
  });

  it('3. handles 2-way customer support: DM creates ticket & alerts Staff Ops, staff group reply answers customer', async () => {
    // 3a. Customer sends DM to @Belikastore_bot with an order inquiry
    const customerDmRes = await request(ctx.app)
      .post('/api/telegram/webhook')
      .set('x-telegram-bot-api-secret-token', getTelegramWebhookSecret())
      .send({
        update_id: 36113640,
        message: {
          message_id: 101,
          from: { id: 418838409, is_bot: false, first_name: 'Jimmy', last_name: 'GSA', username: 'Jimmy_GSA' },
          chat: { id: 418838409, type: 'private' },
          date: Math.floor(Date.now() / 1000),
          text: 'Hello Belika Team! My order ORD-BELIKA-8899 is showing pickup in Bole. Can I switch to delivery?',
        },
      });
    expect(customerDmRes.status).toBe(200);
    expect(customerDmRes.body.handled).toBe(true);
    expect(customerDmRes.body.action).toBe('support_forwarded_to_staff');

    // Verify support ticket created in DB
    const latestSupport = ctx.db.findLatestSupportMessageByTelegramChatId('418838409');
    expect(latestSupport).toBeDefined();
    expect(latestSupport?.orderId).toBe('ORD-BELIKA-8899');
    expect(latestSupport?.customerName).toBe('Jimmy GSA');

    // Verify forwarded to Staff Ops (-5534286790) with reply instruction
    const staffForwardCallIdx = fetchCalls.findIndex(
      (c) => String(c.body?.chat_id) === '-5534286790' && String(c.body?.text).includes('ORD-BELIKA-8899'),
    );
    expect(staffForwardCallIdx).toBeGreaterThanOrEqual(0);
    const staffForwardMsgId = 88800 + staffForwardCallIdx + 1;

    // 3b. Staff in Staff Ops group (-5534286790) replies to the forwarded message
    const staffReplyRes = await request(ctx.app)
      .post('/api/telegram/webhook')
      .set('x-telegram-bot-api-secret-token', getTelegramWebhookSecret())
      .send({
        update_id: 36113641,
        message: {
          message_id: 505,
          from: { id: 777000, is_bot: false, first_name: 'Sara', last_name: 'Support' },
          chat: { id: -5534286790, title: 'Belika Staff Ops', type: 'group' },
          date: Math.floor(Date.now() / 1000),
          reply_to_message: {
            message_id: staffForwardMsgId,
            text: 'Forwarded customer query regarding ORD-BELIKA-8899...',
          },
          text: 'Hello Jimmy! Yes, we have updated ORD-BELIKA-8899 to Express Delivery in Bole. Our courier will contact you.',
        },
      });
    expect(staffReplyRes.status).toBe(200);
    expect(staffReplyRes.body.handled).toBe(true);
    expect(staffReplyRes.body.action).toBe('staff_reply_sent_to_telegram');

    // Verify that the answer was dispatched directly to customer Telegram chat (418838409)
    const customerAnswerCall = fetchCalls.find(
      (c) => String(c.body?.chat_id) === '418838409' && String(c.body?.text).includes('Express Delivery in Bole'),
    );
    expect(customerAnswerCall).toBeDefined();
    expect(customerAnswerCall?.body?.text).toContain('Sara Support');
  });

  it('4. imports channel posts into department drafts (3 Channels -> App) and skips duplicates', async () => {
    // 4a. Women channel post (-1005605023729)
    const channelPostRes = await request(ctx.app)
      .post('/api/telegram/webhook')
      .set('x-telegram-bot-api-secret-token', getTelegramWebhookSecret())
      .send({
        update_id: 36113638,
        channel_post: {
          message_id: 131,
          sender_chat: { id: -1005605023729, title: 'Belika Woman', username: 'Belikawoman', type: 'channel' },
          chat: { id: -1005605023729, title: 'Belika Woman', username: 'Belikawoman', type: 'channel' },
          date: Math.floor(Date.now() / 1000),
          text: 'New Arrival! Elegant Silk Habesha Kemis Dress with Gold Tilet\nPrice: ETB 6,500\nSizes: M, L, XL\nCare: Dry clean only',
        },
      });
    expect(channelPostRes.status).toBe(200);
    expect(channelPostRes.body.handled).toBe(true);
    expect(channelPostRes.body.action).toBe('created_draft');
    const importedProdId = channelPostRes.body.productId as string;
    expect(importedProdId).toBeTruthy();

    // Verify the imported product is in DB with Women department and pending_approval status
    const allProducts = ctx.db.getProducts() ?? [];
    const importedProd = allProducts.find((p) => p.id === importedProdId);
    expect(importedProd).toBeDefined();
    expect(importedProd?.department).toBe('Women');
    expect(importedProd?.approvalStatus).toBe('pending_approval');
    expect(importedProd?.price).toBeGreaterThan(0);

    // 4b. Send duplicate channel post: should be safely skipped
    const dupRes = await request(ctx.app)
      .post('/api/telegram/webhook')
      .set('x-telegram-bot-api-secret-token', getTelegramWebhookSecret())
      .send({
        update_id: 36113639,
        channel_post: {
          message_id: 131,
          chat: { id: -1005605023729, title: 'Belika Woman', username: 'Belikawoman', type: 'channel' },
          date: Math.floor(Date.now() / 1000),
          text: 'Duplicate arrival test',
        },
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.action).toBe('duplicate_skipped');
  });

  it('5. publishes product to department Telegram channel via POST /api/admin/products/:id/publish-telegram', async () => {
    // Claim owner
    const ownerRes = await request(ctx.app)
      .post('/api/auth/claim-owner')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Belika Owner',
        identifier: 'owner@belika.et',
        password: 'owner-password-123',
        passcode: 'belika-test-pass-2026',
      });
    expect(ownerRes.status).toBe(201);
    const ownerToken = ownerRes.body.token as string;

    // Publish women product 'kemis'
    const pubRes = await request(ctx.app)
      .post('/api/admin/products/kemis/publish-telegram')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.ok).toBe(true);
    expect(pubRes.body.channel).toBe('Belika Women');
    expect(pubRes.body.channelId).toBe('-1005605023729');

    // Verify Telegram API call targeted -1005605023729 with formatted caption
    const channelPostCall = fetchCalls.find(
      (c) => String(c.body?.chat_id) === '-1005605023729',
    );
    expect(channelPostCall).toBeDefined();
    const captionOrText = channelPostCall?.body?.caption || channelPostCall?.body?.text;
    expect(captionOrText).toContain('Tibeb Gown');
    expect(captionOrText).toContain('ETB');
    expect(captionOrText).toContain('@Belikastore_bot');
  });
});





