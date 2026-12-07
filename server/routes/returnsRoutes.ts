import crypto from "crypto";
import { DEFAULT_SERVER_CATALOG } from "../../serverCatalogSeed.ts";
import type {
  AppNotification,
  BranchDepartment,
  Department,
  ReturnRequest,
  ReturnRequestItem,
  StockMovement,
} from "../../shared/belikaDomain.ts";
import { sendFreeExpoPushNotification } from "../../serverNotify.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerReturnsRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    checkRateLimit,
    getClientIp,
    normalizePhoneDigits,
    requireStaffPermission,
    requireAnyStaffPermission,
    sanitizeReturnProofImage,
    getAuthAccount,
    getCatalogForServer,
    resolveOrderDepartments,
  } = ctx;

  // Post-Delivery Returns & Size Exchange Workflow
  app.get('/api/returns', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view return requests.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    if (acc.role === 'owner') {
      res.json({ returns: db.getReturnRequests(300) });
      return;
    }
    if (acc.role === 'merchant') {
      if (!requireAnyStaffPermission(acc, ['manage_orders', 'reply_support'])) {
        res.status(403).json({ error: 'Order or support permission required to view return requests.' });
        return;
      }
      const all = db.getReturnRequests(300);
      if (acc.assignedBranch === 'All') {
        res.json({ returns: all });
        return;
      }
      const scoped = all.filter((r) => r.department === 'All' || r.department === acc.assignedBranch);
      res.json({ returns: scoped });
      return;
    }
    res.json({ returns: db.getReturnRequestsByUser(acc.id, 100) });
  });

  app.post('/api/orders/:id/returns', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Please sign in to submit a return or exchange request.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`return-create:${ip}:${acc.id}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many return requests submitted. Please wait a few minutes.' });
      return;
    }

    const orderId = String(req.params.id ?? '').trim().slice(0, 80);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const reqType = body.type === 'exchange' ? 'exchange' : body.type === 'return' ? 'return' : null;
    if (!reqType) {
      res.status(400).json({ error: 'Request type must be "return" or "exchange".' });
      return;
    }
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 160) : '';
    if (reason.length < 2) {
      res.status(400).json({ error: 'Please select or enter a reason for your return or exchange.' });
      return;
    }
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) || undefined : undefined;
    const rawProof = body.proofImage;
    let proofImage: string | undefined;
    if (rawProof !== undefined && rawProof !== null && String(rawProof).trim() !== '') {
      proofImage = sanitizeReturnProofImage(rawProof);
      if (!proofImage) {
        res.status(400).json({
          error: 'Proof photo must be a PNG, JPEG, or WebP image under 450 KB.',
        });
        return;
      }
    }

    const tx = db.runInTransaction(() => {
      const order = db.getOrderById(orderId);
      if (!order) {
        return { ok: false as const, status: 404, error: 'Order not found.' };
      }
      const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
      const ownsOrder =
        order.userId === acc.id ||
        (accPhone.length >= 9 && normalizePhoneDigits(order.customerPhone) === accPhone);
      if (!ownsOrder) {
        return { ok: false as const, status: 403, error: 'You can only request returns for your own orders.' };
      }
      if (order.status !== 'completed') {
        return {
          ok: false as const,
          status: 400,
          error: 'Return or exchange requests can only be submitted after an order is delivered.',
        };
      }

      const priorRequests = db
        .getReturnRequestsByOrder(order.id)
        .filter((r) => r.status !== 'rejected');
      const alreadyRequestedQty = new Map<string, number>();
      for (const prior of priorRequests) {
        for (const item of prior.items) {
          const key = `${item.productId}::${item.variantId}`;
          alreadyRequestedQty.set(key, (alreadyRequestedQty.get(key) ?? 0) + item.quantity);
        }
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      const parsedItems: ReturnRequestItem[] = [];
      const seenKeys = new Set<string>();
      for (const raw of rawItems.slice(0, 30)) {
        if (!raw || typeof raw !== 'object') continue;
        const entry = raw as Record<string, unknown>;
        const productId = String(entry.productId ?? '').trim();
        const variantId = String(entry.variantId ?? '').trim();
        const key = `${productId}::${variantId}`;
        if (!productId || seenKeys.has(key)) continue;
        const orderLine = order.items.find(
          (line) => line.productId === productId && line.variantId === variantId,
        );
        if (!orderLine) {
          return {
            ok: false as const,
            status: 400,
            error: 'One or more requested items do not belong to this order.',
          };
        }
        const alreadyQty = alreadyRequestedQty.get(key) ?? 0;
        const remainingQty = Math.max(0, orderLine.quantity - alreadyQty);
        const qty = Math.floor(Number(entry.quantity) || 1);
        if (qty < 1 || qty > remainingQty) {
          return {
            ok: false as const,
            status: 409,
            error:
              remainingQty === 0
                ? `A return/exchange request is already open for ${orderLine.productName} (${orderLine.size}).`
                : `You can request at most ${remainingQty}× ${orderLine.productName} (${orderLine.size}).`,
          };
        }
        seenKeys.add(key);
        parsedItems.push({
          productId: orderLine.productId,
          variantId: orderLine.variantId,
          productName: orderLine.productName,
          size: orderLine.size,
          color: orderLine.color,
          quantity: qty,
          unitPrice: orderLine.unitPrice,
          requestedSize:
            reqType === 'exchange' && typeof entry.requestedSize === 'string'
              ? entry.requestedSize.trim().slice(0, 40) || undefined
              : undefined,
          requestedColor:
            reqType === 'exchange' && typeof entry.requestedColor === 'string'
              ? entry.requestedColor.trim().slice(0, 60) || undefined
              : undefined,
        });
      }

      if (parsedItems.length === 0) {
        return { ok: false as const, status: 400, error: 'Select at least one item to return or exchange.' };
      }

      const catalog = getCatalogForServer();
      const orderDepts = Array.from(resolveOrderDepartments(order, catalog));
      const primaryDept: Department = orderDepts.length === 1 ? orderDepts[0] : 'All';
      const rawRefund = parsedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      const refundAmount = reqType === 'return' ? Math.min(order.total, rawRefund) : 0;
      const nowIso = new Date().toISOString();
      const dateTag = nowIso.slice(2, 10).replace(/-/g, '');
      const record: ReturnRequest = {
        id: `RET-${dateTag}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        orderId: order.id,
        userId: acc.id,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        department: primaryDept,
        type: reqType,
        reason,
        note,
        proofImage,
        items: parsedItems,
        refundAmount,
        status: 'requested',
        restocked: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.upsertReturnRequest(record);

      const firstItem = parsedItems[0];
      db.createNotification({
        userId: acc.id,
        contact: order.customerEmail || order.customerPhone,
        title: `${reqType === 'exchange' ? 'Exchange' : 'Return'} Request ${record.id} Received`,
        titleAm: `${reqType === 'exchange' ? 'የመቀየር' : 'የመመለስ'} ጥያቄ ${record.id} ደርሷል`,
        body: `We received your ${reqType} request for Order ${order.id} (${firstItem.productName}). Our team will review it shortly.`,
        bodyAm: `ለትዕዛዝ ${order.id} (${firstItem.productName}) ያቀረቡት ጥያቄ ደርሷል። ቡድናችን በቅርቡ ይገመግመዋል።`,
        kind: 'order',
        orderId: order.id,
        targetRole: 'customer',
        actionType: 'order',
      });
      db.createNotification({
        title: `New ${reqType === 'exchange' ? 'Size Exchange' : 'Return'} ${record.id} · ${order.id}`,
        titleAm: `አዲስ ${reqType === 'exchange' ? 'የመጠን መቀየር' : 'የመመለስ'} ጥያቄ ${record.id}`,
        body: `${order.customerName} (${order.customerPhone}) · ${firstItem.quantity}× ${firstItem.productName} (${firstItem.size}) — ${reason}`,
        bodyAm: `${order.customerName} (${order.customerPhone}) · ${firstItem.quantity}× ${firstItem.productName} (${firstItem.size}) — ${reason}`,
        kind: 'order',
        orderId: order.id,
        department: primaryDept,
        targetRole: 'staff',
        actionType: 'order',
      });

      return { ok: true as const, record };
    });

    if (!tx.ok) {
      res.status(tx.status).json({ error: tx.error });
      return;
    }
    res.status(201).json({ ok: true, returnRequest: tx.record });
  });

  app.patch('/api/returns/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireStaffPermission(acc, 'manage_orders')) {
      res.status(403).json({ error: 'Order management permission required to process returns.' });
      return;
    }
    const id = String(req.params.id ?? '').trim().slice(0, 80);
    const nextStatus = req.body?.status;
    if (
      nextStatus !== 'approved' &&
      nextStatus !== 'rejected' &&
      nextStatus !== 'completed'
    ) {
      res.status(400).json({ error: 'Status must be "approved", "rejected", or "completed".' });
      return;
    }
    const shouldRestock = req.body?.restock === true;
    const resolutionNote =
      typeof req.body?.resolutionNote === 'string'
        ? req.body.resolutionNote.trim().slice(0, 400) || undefined
        : undefined;

    const ALLOWED_RETURN_TRANSITIONS: Record<ReturnRequest['status'], ReturnRequest['status'][]> = {
      requested: ['approved', 'rejected'],
      approved: ['completed', 'rejected'],
      rejected: [],
      completed: [],
    };

    const tx = db.runInTransaction(() => {
      const existing = db.getReturnRequestById(id);
      if (!existing) {
        return { ok: false as const, status: 404, error: 'Return request not found.' };
      }
      if (
        acc.role === 'merchant' &&
        acc.assignedBranch !== 'All' &&
        existing.department !== 'All' &&
        existing.department !== acc.assignedBranch
      ) {
        return {
          ok: false as const,
          status: 403,
          error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.`,
        };
      }
      if (!ALLOWED_RETURN_TRANSITIONS[existing.status].includes(nextStatus)) {
        return {
          ok: false as const,
          status: 409,
          error: `Cannot move return request from "${existing.status}" to "${nextStatus}".`,
        };
      }

      const nowIso = new Date().toISOString();
      let updatedProducts = db.getProducts();
      let restockedNow = false;
      if (nextStatus === 'completed' && shouldRestock && !existing.restocked) {
        const catalogForStock =
          updatedProducts ?? (DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>);
        const nextCatalog = catalogForStock.map((prod) => {
          const variants = Array.isArray((prod as { variants?: unknown[] }).variants)
            ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants)
            : null;
          if (!variants) return prod;
          return {
            ...prod,
            variants: variants.map((variant) => {
              const retItem = existing.items.find(
                (it) => it.productId === prod.id && it.variantId === variant.id,
              );
              if (!retItem) return variant;
              const prevStock = Number(variant.stock ?? 0);
              const nextStock = prevStock + retItem.quantity;
              db.addStockMovement({
                productId: String(prod.id),
                variantId: String(variant.id),
                kind: 'return',
                quantity: retItem.quantity,
                previousStock: prevStock,
                newStock: nextStock,
                reason: `${existing.type === 'exchange' ? 'Exchange' : 'Return'} ${existing.id} (Order ${existing.orderId})`,
                staffLabel: acc.name,
              });
              return { ...variant, stock: nextStock };
            }),
          };
        });
        db.saveProducts(nextCatalog);
        updatedProducts = nextCatalog;
        restockedNow = true;
      }

      const updated: ReturnRequest = {
        ...existing,
        status: nextStatus,
        resolutionNote: resolutionNote ?? existing.resolutionNote,
        reviewedBy: acc.name,
        reviewedAt: nowIso,
        restocked: existing.restocked || restockedNow,
        restockedAt: restockedNow ? nowIso : existing.restockedAt,
        updatedAt: nowIso,
      };
      db.upsertReturnRequest(updated);

      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: acc.department ?? 'Operations',
        action: `${existing.type === 'exchange' ? 'Exchange' : 'Return'} ${existing.id} marked ${nextStatus}${restockedNow ? ' (restocked)' : ''}`,
        detail: resolutionNote,
        targetId: existing.id,
      });

      const statusEn =
        nextStatus === 'approved'
          ? 'Approved'
          : nextStatus === 'completed'
            ? 'Completed'
            : 'Declined';
      const statusAm =
        nextStatus === 'approved'
          ? 'ጸድቋል'
          : nextStatus === 'completed'
            ? 'ተጠናቋል'
            : 'ተቀባይነት አላገኘም';

      db.createNotification({
        userId: existing.userId,
        contact: existing.customerPhone,
        title: `${existing.type === 'exchange' ? 'Exchange' : 'Return'} ${existing.id}: ${statusEn}`,
        titleAm: `${existing.type === 'exchange' ? 'መቀየር' : 'መመለስ'} ${existing.id}፡ ${statusAm}`,
        body: `Your request for Order ${existing.orderId} is now ${statusEn.toLowerCase()}.${resolutionNote ? ` Note: ${resolutionNote}` : ''}`,
        bodyAm: `ለትዕዛዝ ${existing.orderId} ያቀረቡት ጥያቄ ${statusAm}።${resolutionNote ? ` ማስታወሻ፡ ${resolutionNote}` : ''}`,
        kind: 'order',
        orderId: existing.orderId,
        targetRole: 'customer',
        actionType: 'order',
      });

      return { ok: true as const, updated, products: updatedProducts, restockedNow };
    });

    if (!tx.ok) {
      res.status(tx.status).json({ error: tx.error });
      return;
    }
    res.json({
      ok: true,
      returnRequest: tx.updated,
      restocked: tx.restockedNow,
      products: tx.products,
    });
  });
}
