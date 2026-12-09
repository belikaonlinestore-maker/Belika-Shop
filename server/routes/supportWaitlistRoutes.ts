import crypto from "crypto";
import type {
  PaymentVerificationStatus,
  StoredOrder,
  StoredSupport,
  StoredWaitlist,
} from "../../serverDb.ts";
import {
  buildBoutiqueEmailHtml,
  sendFreeExpoPushNotification,
  sendFreeTelegramAlert,
  sendFreeTelegramAlertWithResult,
  sendFreeTransactionalEmail,
} from "../../serverNotify.ts";
import {
  escapeTgHtml,
  getTelegramStaffChatId,
  telegramApiCall,
} from "../../serverTelegram.ts";
import type { AppNotification, BranchDepartment, Department } from "../../shared/belikaDomain.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerSupportWaitlistRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    checkRateLimit,
    getClientIp,
    normalizePhoneDigits,
    requireStaffPermission,
    requireAnyStaffPermission,
    getAuthAccount,
    getCatalogForServer,
    buildItemSummaryFromProduct,
    resolveOrderDepartments,
    merchantCanAccessOrder,
    merchantCanAccessProduct,
    merchantCanAccessSupport,
  } = ctx;

  app.post('/api/support', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`support:${ip}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many support requests. Please wait a few minutes.' });
      return;
    }
    const customerName = String(req.body?.customerName ?? '').trim().slice(0, 80);
    const contact = String(req.body?.contact ?? '').trim().slice(0, 80);
    const message = String(req.body?.message ?? '').trim().slice(0, 800);
    const topic = String(req.body?.topic ?? 'Order Support').trim().slice(0, 80);
    const orderId = String(req.body?.orderId ?? '').trim().slice(0, 40) || undefined;
    let department = String(req.body?.department ?? '').trim().slice(0, 20) || undefined;
    if (!customerName || !contact || !message) {
      res.status(400).json({ error: 'Name, contact phone/email, and support message are required.' });
      return;
    }

    const catalog = getCatalogForServer();
    const linkedOrder = orderId ? db.getOrderById(orderId) : null;
    if (!department && linkedOrder) {
      const orderDepts = Array.from(resolveOrderDepartments(linkedOrder, catalog));
      if (orderDepts.length === 1) {
        department = orderDepts[0];
      }
    }

    const callerAcc = getAuthAccount(req);
    const created: StoredSupport = {
      id: `sup-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderId,
      customerName,
      contact,
      department,
      topic,
      message,
      status: 'open',
      createdAt: new Date().toISOString(),
      ...(callerAcc?.telegramChatId ? { telegramChatId: callerAcc.telegramChatId } : {}),
      ...(callerAcc?.telegramUsername ? { telegramUsername: callerAcc.telegramUsername } : {}),
    };
    db.upsertSupport(created);

    const firstLine = linkedOrder?.items?.[0];
    const firstProd = firstLine ? catalog.find((p) => p.id === firstLine.productId) : undefined;
    const itemSummary = buildItemSummaryFromProduct(firstProd, {
      productName: firstLine?.productName,
      color: firstLine?.color,
      size: firstLine?.size,
      quantity: firstLine?.quantity,
      price: firstLine?.unitPrice,
    });
    const alertDept: Department =
      department === 'Men' || department === 'Women' || department === 'Kids' ? department : 'All';

    db.createNotification({
      title: orderId ? `Customer Message · ${orderId}` : `Support Request · ${topic}`,
      titleAm: orderId ? `የደንበኛ መልዕክት · ${orderId}` : `የድጋፍ መልዕክት · ${topic}`,
      body: `${customerName} (${contact}): ${message}`,
      bodyAm: `${customerName} (${contact}): ${message}`,
      kind: 'support',
      orderId,
      productId: firstLine?.productId,
      department: alertDept,
      targetRole: 'staff',
      actionType: 'support',
      itemSummary,
    });

    const staffChatId = getTelegramStaffChatId();
    if (staffChatId) {
      void sendFreeTelegramAlertWithResult({
        chatId: staffChatId,
        heading: orderId ? `💬 Customer Support · ${orderId}` : `💬 Support Request · ${topic}`,
        lines: [
          `From: ${customerName} (${contact})`,
          ...(department ? [`Department: ${department}`] : []),
          `Ticket: ${created.id}`,
          `Message: ${message}`,
          ...(created.telegramChatId
            ? [`↩️ Reply to this message in Staff Ops to reply on Telegram.`]
            : []),
        ],
      }).then((tgRes) => {
        if (tgRes.ok && tgRes.messageId) {
          db.saveTelegramSupportLink({
            staffChatId,
            staffMessageId: tgRes.messageId,
            customerChatId: created.telegramChatId || '',
            customerName,
            customerUsername: created.telegramUsername,
            supportId: created.id,
            department,
          });
        }
      });
    }

    res.status(201).json({ supportMessage: created });
  });

  app.get('/api/support', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view support messages.' });
      return;
    }
    const allMessages = db.getSupportMessages();
    if (acc.role === 'owner') {
      res.json({ messages: allMessages });
      return;
    }
    if (acc.role === 'merchant') {
      if (!requireAnyStaffPermission(acc, ['reply_support', 'verify_payments'])) {
        res.status(403).json({ error: 'Support reply or payment verification permission required.' });
        return;
      }
      res.json({
        messages:
          acc.assignedBranch === 'All'
            ? allMessages
            : allMessages.filter((m) => merchantCanAccessSupport(acc, m)),
      });
      return;
    }
    const accIdentifiers = new Set(
      [acc.identifier, acc.email, acc.phone]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase()),
    );
    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    res.json({
      messages: allMessages.filter((m) => {
        const contactLower = m.contact.trim().toLowerCase();
        if (accIdentifiers.has(contactLower)) return true;
        if (accPhone.length >= 9 && normalizePhoneDigits(m.contact) === accPhone) return true;
        return false;
      }),
    });
  });

  app.patch('/api/support/:id', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const msg = db.getSupportMessageById(req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Support message not found.' });
      return;
    }
    if (!merchantCanAccessSupport(acc, msg)) {
      res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
      return;
    }

    const decision = req.body?.decision;
    if (decision !== undefined && decision !== 'verified' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be "verified" or "rejected".' });
      return;
    }
    if (decision && !requireStaffPermission(acc, 'verify_payments')) {
      res.status(403).json({ error: 'Payment verification permission required.' });
      return;
    }
    const touchesSupportFields =
      typeof req.body?.reply === 'string' ||
      req.body?.status === 'open' ||
      req.body?.status === 'resolved';
    if (!decision && touchesSupportFields && !requireStaffPermission(acc, 'reply_support')) {
      res.status(403).json({ error: 'Support reply permission required.' });
      return;
    }
    if (!decision && !touchesSupportFields && !requireAnyStaffPermission(acc, ['reply_support', 'verify_payments'])) {
      res.status(403).json({ error: 'Support reply or payment verification permission required.' });
      return;
    }

    const linkedOrder = msg.orderId ? db.getOrderById(msg.orderId) : null;
    if (decision && linkedOrder && !merchantCanAccessOrder(acc, linkedOrder)) {
      res.status(403).json({ error: `Order belongs to another branch (your branch: ${acc.assignedBranch}).` });
      return;
    }

    let updatedOrder: StoredOrder | null = null;
    db.runInTransaction(() => {
      if (typeof req.body?.reply === 'string') {
        msg.reply = req.body.reply.trim().slice(0, 800);
      }
      if (req.body?.status === 'open' || req.body?.status === 'resolved') {
        msg.status = req.body.status;
      }
      if (decision) {
        msg.verificationStatus = decision;
        msg.status = 'resolved';
        msg.resolvedBy = acc.name;
        msg.resolvedAt = new Date().toISOString();
        if (!msg.reply) {
          msg.reply =
            decision === 'verified'
              ? `Payment verified by ${acc.name}.`
              : `Payment reference could not be matched by ${acc.name}. Please double-check your receipt reference.`;
        }
      } else if (msg.status === 'resolved' && !msg.resolvedAt) {
        msg.resolvedBy = acc.name;
        msg.resolvedAt = new Date().toISOString();
      }
      db.upsertSupport(msg);

      if (decision && linkedOrder) {
        const nextPayStatus: PaymentVerificationStatus =
          decision === 'verified' ? 'merchant_verified' : 'rejected';
        linkedOrder.paymentStatus = nextPayStatus;
        linkedOrder.paymentVerifiedAt = new Date().toISOString();
        linkedOrder.paymentVerifiedBy = acc.name;
        db.upsertOrder(linkedOrder);
        db.updatePaymentVerificationByOrder(linkedOrder.id, nextPayStatus, acc.name);
        db.resolveManualVerificationTicketsByOrder(linkedOrder.id, decision, acc.name, msg.reply);
        updatedOrder = linkedOrder;

        const firstLinePay = linkedOrder.items[0];
        const firstProdPay = firstLinePay
          ? getCatalogForServer().find((p) => p.id === firstLinePay.productId)
          : undefined;
        db.createNotification({
          userId: linkedOrder.userId,
          contact: linkedOrder.customerEmail || linkedOrder.customerPhone,
          title:
            decision === 'verified'
              ? `Payment Confirmed: ${linkedOrder.id}`
              : `Payment Issue: ${linkedOrder.id}`,
          titleAm:
            decision === 'verified'
              ? `ክፍያ ተረጋግጧል፦ ${linkedOrder.id}`
              : `የክፍያ ማረጋገጫ ችግር፦ ${linkedOrder.id}`,
          body:
            decision === 'verified'
              ? `Belika staff confirmed your ETB ${linkedOrder.total.toLocaleString('en-US')} transfer for Order ${linkedOrder.id}.`
              : `We could not match your payment reference for Order ${linkedOrder.id}. Please contact Belika Support.`,
          bodyAm:
            decision === 'verified'
              ? `ለትዕዛዝ ${linkedOrder.id} የከፈሉት ETB ${linkedOrder.total.toLocaleString('en-US')} በሱቃችን ተረጋግጧል።`
              : `ለትዕዛዝ ${linkedOrder.id} የላኩት የክፍያ ማረጋገጫ አልተዛመደም። እባክዎ ድጋፍን ያግኙ።`,
          kind: 'order',
          orderId: linkedOrder.id,
          productId: firstLinePay?.productId,
          variantId: firstLinePay?.variantId,
          targetRole: 'customer',
          actionType: 'payment',
          itemSummary: buildItemSummaryFromProduct(firstProdPay, {
            productName: firstLinePay?.productName,
            color: firstLinePay?.color,
            size: firstLinePay?.size,
            quantity: firstLinePay?.quantity,
            price: firstLinePay?.unitPrice,
          }),
        });
      } else if (msg.reply) {
        const firstLine = linkedOrder?.items?.[0];
        const firstProd = firstLine
          ? getCatalogForServer().find((p) => p.id === firstLine.productId)
          : undefined;
        db.createNotification({
          contact: msg.contact,
          title: `Support Reply: ${msg.topic}`,
          titleAm: `የድጋፍ መልስ፦ ${msg.topic}`,
          body: msg.reply,
          bodyAm: msg.reply,
          kind: 'support',
          orderId: msg.orderId,
          productId: firstLine?.productId,
          targetRole: 'customer',
          actionType: 'support',
          itemSummary: buildItemSummaryFromProduct(firstProd, {
            productName: firstLine?.productName,
            color: firstLine?.color,
            size: firstLine?.size,
            quantity: firstLine?.quantity,
            price: firstLine?.unitPrice,
          }),
        });
      }
    });

    if (msg.reply) {
      const targetAcc = db.findAccountByIdentifierOrEmail(msg.contact);
      if (targetAcc?.expoPushToken) {
        void sendFreeExpoPushNotification({
          expoPushToken: targetAcc.expoPushToken,
          title: `Belika Support: ${msg.topic}`,
          body: msg.reply,
          data: { kind: 'support', orderId: msg.orderId },
        });
      }
      const targetTgChatId = msg.telegramChatId || targetAcc?.telegramChatId;
      if (targetTgChatId) {
        void telegramApiCall('sendMessage', {
          chat_id: targetTgChatId,
          parse_mode: 'HTML',
          text: [
            `<b>💬 Belika Boutique · ${escapeTgHtml(msg.topic)}</b>`,
            ...(msg.orderId ? [`Order: <code>${escapeTgHtml(msg.orderId)}</code>`] : []),
            ``,
            escapeTgHtml(msg.reply),
            ``,
            `<i>— ${escapeTgHtml(acc.name)}</i>`,
          ].join('\n'),
        });
      }
    }

    res.json({ supportMessage: msg, ...(updatedOrder ? { order: updatedOrder } : {}) });
  });

  // Restock Waitlist Persistence Endpoints (PII & management routes restricted to staff)
  app.get('/api/waitlist', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required to view waitlist.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support', 'manage_orders'])) {
      res.status(403).json({ error: 'Stock, support, or order permission required to view waitlist.' });
      return;
    }
    const allWaitlist = db.getWaitlist();
    if (acc.role === 'owner' || acc.assignedBranch === 'All') {
      res.json({ waitlist: allWaitlist });
      return;
    }
    const catalog = getCatalogForServer();
    res.json({
      waitlist: allWaitlist.filter((entry) => {
        const prod = catalog.find((p) => p.id === entry.productId);
        return merchantCanAccessProduct(acc, prod);
      }),
    });
  });

  app.get('/api/waitlist/mine', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Sign in to view your restock alerts.' });
      return;
    }
    const accEmails = new Set(
      [acc.email, acc.identifier]
        .filter((v): v is string => Boolean(v && v.includes('@')))
        .map((v) => v.trim().toLowerCase()),
    );
    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    const mine = db.getWaitlist().filter((entry) => {
      const entryEmail = (entry.email || '').trim().toLowerCase();
      if (entryEmail && accEmails.has(entryEmail)) return true;
      const entryPhone = normalizePhoneDigits(entry.phone);
      if (accPhone.length >= 9 && entryPhone === accPhone) return true;
      return false;
    });
    res.json({ waitlist: mine });
  });

  app.post('/api/waitlist', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`waitlist-sub:${ip}`, 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many restock alert requests. Please wait a few minutes.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    const productName = String(req.body?.productName ?? '').trim().slice(0, 140);
    const variantId = String(req.body?.variantId ?? '').trim().slice(0, 80) || undefined;
    const size = String(req.body?.size ?? 'Standard').trim().slice(0, 40);
    const color = String(req.body?.color ?? 'Default').trim().slice(0, 60);
    const email = String(req.body?.email ?? '').trim().slice(0, 120) || undefined;
    const phone = String(req.body?.phone ?? '').trim().slice(0, 40) || undefined;
    const id = `wl-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    if (!productId || !productName || (!email && !phone)) {
      res.status(400).json({ error: 'Product and contact email or phone are required.' });
      return;
    }

    const existing = db.getWaitlist().find(
      (item) =>
        item.productId === productId &&
        item.size.toLowerCase() === size.toLowerCase() &&
        item.color.toLowerCase() === color.toLowerCase() &&
        (email ? (item.email ?? '').toLowerCase() === email.toLowerCase() : (item.phone ?? '') === phone) &&
        item.status === 'pending',
    );
    if (existing) {
      res.json({ entry: existing, deduplicated: true });
      return;
    }

    const created: StoredWaitlist = {
      id,
      productId,
      productName,
      variantId,
      size,
      color,
      email,
      phone,
      createdAt: new Date().toISOString(),
      dismissedAlert: false,
      status: 'pending',
    };
    db.upsertWaitlist(created);
    res.status(201).json({ entry: created });
  });

  app.post('/api/waitlist/notify-batch', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support'])) {
      res.status(403).json({ error: 'Stock or support permission required to notify waitlist.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    if (ids.length === 0) {
      res.json({ updated: 0 });
      return;
    }
    const catalog = getCatalogForServer();
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    let updated = 0;
    for (const item of db.getWaitlist()) {
      const prod = catalog.find((p) => p.id === item.productId);
      if (!merchantCanAccessProduct(acc, prod)) continue;
      if (idSet.has(item.id) && item.status !== 'notified') {
        updated += 1;
        const nextItem: StoredWaitlist = {
          ...item,
          status: 'notified',
          notifiedAt: nowIso,
          dismissedAlert: false,
        };
        db.upsertWaitlist(nextItem);
        const contact = item.email || item.phone;
        if (contact) {
          db.createNotification({
            contact,
            title: `Back in Stock: ${item.productName}`,
            titleAm: `እቃ ተመልሷል፦ ${item.productName}`,
            body: `${item.productName} (${item.size} · ${item.color}) is available to order again.`,
            bodyAm: `${item.productName} (${item.size} · ${item.color}) አሁን መግዛት ይችላሉ።`,
            kind: 'waitlist',
            productId: item.productId,
            variantId: item.variantId,
            department: prod?.department ? (String(prod.department) as Department) : undefined,
            targetRole: 'customer',
            actionType: 'product',
            itemSummary: buildItemSummaryFromProduct(prod, {
              productName: item.productName,
              color: item.color,
              size: item.size,
            }),
          });
        }
      }
    }
    res.json({ updated });
  });

  app.patch('/api/waitlist/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support'])) {
      res.status(403).json({ error: 'Stock or support permission required to update waitlist.' });
      return;
    }
    const target = db.getWaitlistById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Waitlist entry not found.' });
      return;
    }
    const prod = getCatalogForServer().find((p) => p.id === target.productId);
    if (!merchantCanAccessProduct(acc, prod)) {
      res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
      return;
    }
    if (req.body?.status === 'pending' || req.body?.status === 'notified') {
      target.status = req.body.status;
      target.notifiedAt = req.body.status === 'notified' ? new Date().toISOString() : undefined;
    }
    if (typeof req.body?.dismissedAlert === 'boolean') {
      target.dismissedAlert = req.body.dismissedAlert;
    }
    db.upsertWaitlist(target);
    res.json({ entry: target });
  });

  app.delete('/api/waitlist/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support'])) {
      res.status(403).json({ error: 'Stock or support permission required to remove waitlist entries.' });
      return;
    }
    const target = db.getWaitlistById(req.params.id);
    if (target) {
      const prod = getCatalogForServer().find((p) => p.id === target.productId);
      if (!merchantCanAccessProduct(acc, prod)) {
        res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
        return;
      }
    }
    db.deleteWaitlist(req.params.id);
    res.json({ ok: true });
  });
}
