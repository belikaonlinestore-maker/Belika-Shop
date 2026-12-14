import crypto from "crypto";
import { getConfiguredAiSources } from "../../serverAiRouter.ts";
import type { StoredAccount } from "../../serverDb.ts";
import { hasFreeEmailProviderConfigured } from "../../serverNotify.ts";
import {
  DEFAULT_DEPARTMENT_PERMISSIONS,
  STAFF_DEPARTMENTS,
  type Department,
  type StaffDepartment,
  type StaffPermissionKey,
  type StaffPermissionMatrix,
  type WorkspaceTask,
  type WorkspaceTaskPriority,
  type WorkspaceTaskStatus,
} from "../../shared/belikaDomain.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerStaffWorkspaceRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    mediaStore,
    normalizeIdentifier,
    normalizePhoneDigits,
    hashSecret,
    normalizeStaffDepartment,
    sanitizePermissionsPatch,
    requireStaffPermission,
    requireAnyStaffPermission,
    toPublicUser,
    sanitizeAvatarUrl,
    getAuthAccount,
    getCatalogForServer,
    parsePagination,
    buildPaginationMeta,
  } = ctx;

  app.get('/api/admin/staff', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    const staff = db
      .getAllAccounts()
      .filter((a) => a.role === 'merchant' || a.role === 'owner')
      .map(toPublicUser);
    res.json({ staff });
  });

  app.get('/api/admin/customers', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'reply_support', 'manage_staff'])) {
      res.status(403).json({ error: 'Orders, support, or staff permission required to view customers.' });
      return;
    }
    const { page, limit, offset } = parsePagination(req, 50, 200);
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All') {
      const catalog = getCatalogForServer();
      const deptProductIds = new Set(
        catalog.filter((p) => p.department === acc.assignedBranch).map((p) => String(p.id)),
      );
      const allowedUserIds = new Set<string>();
      const allowedPhones = new Set<string>();
      const allowedEmails = new Set<string>();
      for (const ord of db.getOrders(2000)) {
        if (!ord.items.some((it) => deptProductIds.has(String(it.productId)))) continue;
        if (ord.userId) allowedUserIds.add(String(ord.userId));
        const ph = normalizePhoneDigits(ord.customerPhone);
        if (ph.length >= 9) allowedPhones.add(ph);
        const em = String(ord.customerEmail || '').trim().toLowerCase();
        if (em) allowedEmails.add(em);
      }
      const scopedAccounts = db
        .getAllAccounts()
        .filter((a) => {
          if (a.role !== 'customer') return false;
          if (allowedUserIds.has(a.id)) return true;
          const aph = normalizePhoneDigits(a.phone || a.identifier);
          if (aph.length >= 9 && allowedPhones.has(aph)) return true;
          const aem = String(a.email || a.identifier || '').trim().toLowerCase();
          if (aem && allowedEmails.has(aem)) return true;
          return false;
        });
      const paged = scopedAccounts.slice(offset, offset + limit).map(toPublicUser);
      res.json({
        customers: paged,
        pagination: buildPaginationMeta(page, limit, scopedAccounts.length, paged.length),
      });
      return;
    }
    const { items, total } = db.getCustomersPage(limit, offset);
    const customers = items.map(toPublicUser);
    res.json({
      customers,
      pagination: buildPaginationMeta(page, limit, total, customers.length),
    });
  });

  app.post('/api/admin/staff', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim();
    const identifier = normalizeIdentifier(req.body?.identifier);
    const pin = String(req.body?.pin ?? req.body?.password ?? '');
    const branchRaw = String(req.body?.assignedBranch ?? 'All');
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && branchRaw !== acc.assignedBranch) {
      res.status(403).json({ error: 'You can only assign staff to your own branch (' + acc.assignedBranch + ').' });
      return;
    }
    const assignedBranch: StoredAccount['assignedBranch'] =
      acc.role === 'merchant' && acc.assignedBranch !== 'All'
        ? acc.assignedBranch
        : branchRaw === 'Men' || branchRaw === 'Women' || branchRaw === 'Kids' ? branchRaw : 'All';
    const department = req.body?.department ? normalizeStaffDepartment(req.body.department) : 'Operations';
    const jobTitle = String(req.body?.jobTitle ?? '').trim().slice(0, 80) || 'Branch Merchant';
    const permissionsPatch = sanitizePermissionsPatch(req.body?.permissions);

    if (!name || !identifier || pin.length < 6) {
      res.status(400).json({ error: 'Merchant name, login phone/email, and temporary PIN (6+ characters) are required.' });
      return;
    }
    if (acc.role !== 'owner' && req.body?.role === 'owner') {
      res.status(403).json({ error: 'Only Owner Admin can grant the Owner role.' });
      return;
    }
    if (permissionsPatch && acc.role !== 'owner') {
      for (const [k, v] of Object.entries(permissionsPatch)) {
        if (v === true && !requireStaffPermission(acc, k as StaffPermissionKey)) {
          res.status(403).json({ error: `Cannot grant permission "${k}" without possessing it.` });
          return;
        }
      }
    }
    const existing = db.findAccountByIdentifierOrEmail(identifier);
    const { salt, hash } = await hashSecret(pin);
    if (existing) {
      if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && existing.assignedBranch !== acc.assignedBranch) {
        res.status(403).json({ error: 'Cross-branch staff modification denied.' });
        return;
      }
      if (existing.role === 'owner') {
        if (acc.role !== 'owner') {
          res.status(403).json({ error: 'Only Owner Admin can modify Owner accounts.' });
          return;
        }
        if (existing.id !== acc.id) {
          res.status(409).json({ error: 'Cannot overwrite another Owner account.' });
          return;
        }
      }
      existing.name = name;
      existing.role = existing.role === 'owner' ? 'owner' : 'merchant';
      existing.assignedBranch = assignedBranch;
      existing.department = department;
      existing.jobTitle = jobTitle;
      if (permissionsPatch) {
        existing.permissions = { ...(existing.permissions ?? {}), ...permissionsPatch };
      }
      existing.active = true;
      existing.salt = salt;
      existing.passwordHash = hash;
      if (existing.role !== 'owner') {
        existing.mustChangePin = true;
      }
      db.upsertAccount(existing);
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department,
        action: `Updated staff account ${existing.name}`,
        detail: `${jobTitle} · ${department} · ${assignedBranch} branch`,
        targetId: existing.id,
      });
      res.json({ staff: toPublicUser(existing) });
      return;
    }
    const created: StoredAccount = {
      id: `stf-${Date.now()}`,
      name,
      identifier,
      phone: identifier.includes('@') ? undefined : identifier,
      email: identifier.includes('@') ? identifier : undefined,
      role: 'merchant',
      assignedBranch,
      department,
      jobTitle,
      permissions: permissionsPatch,
      mustChangePin: true,
      active: true,
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.upsertAccount(created);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department,
      action: `Invited staff member ${created.name}`,
      detail: `${jobTitle} · ${department} · ${assignedBranch} branch`,
      targetId: created.id,
    });
    res.status(201).json({ staff: toPublicUser(created) });
  });

  app.patch('/api/admin/staff/:id', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    const target = db.findAccountById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }
    if (target.role === 'owner' && acc.role !== 'owner') {
      res.status(403).json({ error: 'Only Owner Admin can modify Owner accounts.' });
      return;
    }
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && target.assignedBranch !== acc.assignedBranch) {
      res.status(403).json({ error: 'Cross-branch staff modification denied.' });
      return;
    }
    if (acc.role !== 'owner' && req.body?.role === 'owner') {
      res.status(403).json({ error: 'Only Owner Admin can grant the Owner role.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      target.name = req.body.name.trim().slice(0, 80);
    }
    if (typeof req.body?.email === 'string') {
      const nextEmail = req.body.email.trim().toLowerCase();
      if (nextEmail) target.email = nextEmail;
    }
    if (typeof req.body?.phone === 'string') {
      target.phone = req.body.phone.trim().slice(0, 32) || undefined;
    }
    if (req.body?.avatarUrl !== undefined) {
      const safeAvatar = sanitizeAvatarUrl(req.body.avatarUrl);
      if (safeAvatar !== undefined) target.avatarUrl = safeAvatar || undefined;
    }
    if (typeof req.body?.active === 'boolean' && target.id !== acc.id) {
      target.active = req.body.active;
      if (!target.active) db.deleteAllSessionsForAccount(target.id);
    }
    const branchRaw = String(req.body?.assignedBranch ?? '');
    if (branchRaw === 'All' || branchRaw === 'Men' || branchRaw === 'Women' || branchRaw === 'Kids') {
      if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && branchRaw !== acc.assignedBranch) {
        res.status(403).json({ error: 'You cannot reassign staff outside your branch (' + acc.assignedBranch + ').' });
        return;
      }
      target.assignedBranch = branchRaw;
    }
    if (req.body?.department !== undefined) {
      target.department = normalizeStaffDepartment(req.body.department);
    }
    if (typeof req.body?.jobTitle === 'string' && req.body.jobTitle.trim()) {
      target.jobTitle = req.body.jobTitle.trim().slice(0, 80);
    }
    const permissionsPatch = sanitizePermissionsPatch(req.body?.permissions);
    if (permissionsPatch) {
      if (acc.role !== 'owner') {
        for (const [k, v] of Object.entries(permissionsPatch)) {
          if (v === true && !requireStaffPermission(acc, k as StaffPermissionKey)) {
            res.status(403).json({ error: `Cannot grant permission "${k}" without possessing it.` });
            return;
          }
        }
      }
      target.permissions = { ...(target.permissions ?? {}), ...permissionsPatch };
    }
    if (typeof req.body?.pin === 'string' && req.body.pin.trim().length > 0) {
      const nextPin = req.body.pin.trim();
      const minLen = target.role === 'owner' ? 10 : 6;
      if (nextPin.length < minLen) {
        res.status(400).json({
          error:
            target.role === 'owner'
              ? 'Owner password must be at least 10 characters.'
              : 'Staff PIN must be at least 6 characters.',
        });
        return;
      }
      const { salt, hash } = await hashSecret(nextPin);
      target.salt = salt;
      target.passwordHash = hash;
      if (target.role === 'merchant' && target.id !== acc.id) {
        target.mustChangePin = true;
        db.deleteAllSessionsForAccount(target.id);
      }
    }
    db.upsertAccount(target);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: target.department ?? 'Operations',
      action: target.active
        ? `Updated role/access for ${target.name}`
        : `Suspended access for ${target.name}`,
      detail: `${target.jobTitle || 'Branch Merchant'} · ${target.department || 'Operations'} (${target.assignedBranch})`,
      targetId: target.id,
    });
    res.json({ staff: toPublicUser(target) });
  });

  app.delete('/api/admin/staff/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    if (req.params.id === acc.id) {
      res.status(400).json({ error: 'You cannot delete the active Owner account.' });
      return;
    }
    const existing = db.findAccountById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }
    if (existing.role === 'owner') {
      res.status(403).json({ error: 'Cannot delete an Owner account.' });
      return;
    }
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && existing.assignedBranch !== acc.assignedBranch) {
      res.status(403).json({ error: 'Cross-branch staff removal denied.' });
      return;
    }
    db.deleteAccount(req.params.id);
    if (existing) {
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: existing.department ?? 'Operations',
        action: `Removed staff account ${existing.name}`,
        targetId: existing.id,
      });
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/role-permissions', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    res.json({ departmentPermissions: db.getDepartmentPermissions() });
  });

  app.put('/api/admin/role-permissions', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    const incoming = req.body?.departmentPermissions;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid departmentPermissions payload.' });
      return;
    }
    const current = db.getDepartmentPermissions();
    const next = { ...current };
    for (const dept of STAFF_DEPARTMENTS) {
      const patch = sanitizePermissionsPatch((incoming as Record<string, unknown>)[dept]);
      if (patch) {
        next[dept] = { ...current[dept], ...patch };
      }
    }
    db.saveDepartmentPermissions(next);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: 'Operations',
      action: 'Updated department permission matrix',
      detail: 'Synchronized SQLite role rules across Operations, Support, Inventory, Finance & Marketing.',
    });
    res.json({ departmentPermissions: next });
  });

  app.get('/api/workspace/overview', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const allTasks = db.getWorkspaceTasks();
    const tasks =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? allTasks
        : allTasks.filter((t) => !t.branch || t.branch === 'All' || t.branch === acc.assignedBranch);
    const audit = db.getWorkspaceAudit(60);
    const team = db
      .getAllAccounts()
      .filter((a) => a.role === 'owner' || a.role === 'merchant')
      .map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        assignedBranch: a.assignedBranch,
        department: a.department ?? 'Operations',
        jobTitle: a.jobTitle ?? (a.role === 'owner' ? 'Store Owner' : 'Branch Merchant'),
        active: a.active,
        lastSeenAt: a.lastSeenAt,
      }));
    res.json({
      tasks,
      audit,
      team,
      departmentPermissions: db.getDepartmentPermissions(),
    });
  });

  app.post('/api/workspace/tasks', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const title = String(req.body?.title ?? '').trim().slice(0, 140);
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const department = normalizeStaffDepartment(req.body?.department);
    const priorityRaw = String(req.body?.priority ?? 'medium');
    const priority: WorkspaceTaskPriority =
      priorityRaw === 'low' || priorityRaw === 'medium' || priorityRaw === 'high' || priorityRaw === 'urgent'
        ? priorityRaw
        : 'medium';
    const statusRaw = String(req.body?.status ?? (priority === 'urgent' ? 'urgent' : 'todo'));
    const status: WorkspaceTaskStatus =
      statusRaw === 'todo' || statusRaw === 'in_progress' || statusRaw === 'urgent' || statusRaw === 'completed'
        ? statusRaw
        : 'todo';
    const assigneeId = typeof req.body?.assigneeId === 'string' && req.body.assigneeId.trim()
      ? req.body.assigneeId.trim()
      : undefined;
    const assigneeAcc = assigneeId ? db.findAccountById(assigneeId) : null;
    const branchRaw = String(req.body?.branch ?? acc.assignedBranch);
    const branch: Department =
      acc.role === 'merchant' && acc.assignedBranch !== 'All'
        ? acc.assignedBranch
        : branchRaw === 'Men' || branchRaw === 'Women' || branchRaw === 'Kids'
          ? branchRaw
          : 'All';
    const nowIso = new Date().toISOString();
    const task: WorkspaceTask = {
      id: `tsk-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      description: String(req.body?.description ?? '').trim().slice(0, 500) || undefined,
      department,
      priority,
      status,
      assigneeId: assigneeAcc?.id ?? assigneeId,
      assigneeName: assigneeAcc?.name ?? (String(req.body?.assigneeName ?? '').trim() || undefined),
      branch,
      dueAt: typeof req.body?.dueAt === 'string' && req.body.dueAt.trim() ? req.body.dueAt.trim() : undefined,
      createdById: acc.id,
      createdByName: acc.name,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.upsertWorkspaceTask(task);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department,
      action: `Created task "${task.title}"`,
      detail: `${priority.toUpperCase()} priority${task.assigneeName ? ` · Assigned to ${task.assigneeName}` : ''}`,
      targetId: task.id,
    });
    res.status(201).json({ task });
  });

  app.patch('/api/workspace/tasks/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const existing = db.getWorkspaceTaskById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Workspace task not found.' });
      return;
    }
    if (
      acc.role === 'merchant' &&
      acc.assignedBranch !== 'All' &&
      existing.branch &&
      existing.branch !== 'All' &&
      existing.branch !== acc.assignedBranch
    ) {
      res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
      return;
    }
    const statusRaw = String(req.body?.status ?? '');
    if (statusRaw === 'todo' || statusRaw === 'in_progress' || statusRaw === 'urgent' || statusRaw === 'completed') {
      existing.status = statusRaw;
    }
    const priorityRaw = String(req.body?.priority ?? '');
    if (priorityRaw === 'low' || priorityRaw === 'medium' || priorityRaw === 'high' || priorityRaw === 'urgent') {
      existing.priority = priorityRaw;
    }
    if (req.body?.department !== undefined) {
      existing.department = normalizeStaffDepartment(req.body.department);
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      existing.title = req.body.title.trim().slice(0, 140);
    }
    if (req.body?.assigneeId !== undefined) {
      const aid = String(req.body.assigneeId || '').trim();
      const targetAcc = aid ? db.findAccountById(aid) : null;
      existing.assigneeId = targetAcc?.id || undefined;
      existing.assigneeName = targetAcc?.name || undefined;
    }
    existing.updatedAt = new Date().toISOString();
    db.upsertWorkspaceTask(existing);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: existing.department,
      action: `Marked "${existing.title}" as ${existing.status.replace('_', ' ')}`,
      targetId: existing.id,
    });
    res.json({ task: existing });
  });

  app.delete('/api/workspace/tasks/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const existing = db.getWorkspaceTaskById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Workspace task not found.' });
      return;
    }
    if (
      acc.role === 'merchant' &&
      acc.assignedBranch !== 'All' &&
      existing.branch &&
      existing.branch !== 'All' &&
      existing.branch !== acc.assignedBranch
    ) {
      res.status(403).json({ error: 'Branch access denied. Assigned branch: ' + acc.assignedBranch + '.' });
      return;
    }
    if (acc.role !== 'owner' && existing.createdById !== acc.id) {
      res.status(403).json({ error: 'Only Owner or task creator can delete this task.' });
      return;
    }
    db.deleteWorkspaceTask(existing.id);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: existing.department,
      action: `Removed task "${existing.title}"`,
      targetId: existing.id,
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/system-capacity', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    const productsCount = getCatalogForServer().length;
    const stats = db.getStorageStats();
    res.json({
      ...stats,
      sqliteBytes: stats.dbSizeBytes,
      accountsCount: stats.counts.accounts,
      ordersCount: stats.counts.orders,
      productsCount,
      notificationsCount: stats.counts.notifications,
      supportCount: stats.counts.supportMessages,
      waitlistCount: stats.counts.waitlist,
      freeResources: {
        database: 'Node 22 Built-in SQLite WAL (Free, persistent local disk)',
        mediaStorage:
          mediaStore.getStorageProvider() === 'r2'
            ? 'Supabase Storage (belika-media public + belika-private encrypted backups)'
            : mediaStore.getStorageProvider() === 'supabase'
              ? 'Supabase Storage Object Store'
              : 'Local /uploads Disk + Content-Addressed WebP (Free, Zero-Config)',
        aiProviders: getConfiguredAiSources(),
        emailConfigured: hasFreeEmailProviderConfigured(),
        pushNotifications: 'Expo Push API (Free unlimited push delivery)',
      },
    });
  });
}
