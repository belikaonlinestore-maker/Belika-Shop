import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  MoreVertical,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  AuthUser,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  Department,
  Language,
  STAFF_DEPARTMENTS,
  StaffDepartment,
  StaffPermissionKey,
  StaffPermissionMatrix,
  WorkspaceTask,
} from '../../data/belikaCatalog';
import { safeReadJsonResponse } from '../../utils/imageHelper';

export interface StaffDepartmentModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  onToast: (type: 'info' | 'error', text: string) => void;
  onStaffChanged?: () => void;
}

const PERMISSION_LABELS: Array<{ key: StaffPermissionKey; label: string; hint: string }> = [
  { key: 'approve_products', label: 'Approve Products', hint: 'Publish & verify branch drops' },
  { key: 'verify_payments', label: 'Verify Transfers', hint: 'Review BOA / CBE / Telebirr slips' },
  { key: 'manage_orders', label: 'Manage Orders', hint: 'Confirm, assign rider & complete' },
  { key: 'adjust_stock', label: 'Adjust Stock', hint: 'Edit sizes, colors & restock counts' },
  { key: 'manage_promos', label: 'Manage Promos', hint: 'Create & toggle discount codes' },
  { key: 'reply_support', label: 'Reply Support', hint: 'Resolve customer order chats' },
  { key: 'manage_staff', label: 'Manage Staff', hint: 'Invite or suspend branch staff' },
];

function isRecentlyOnline(lastSeenAt?: string, active = true): boolean {
  if (!active || !lastSeenAt) return false;
  const ts = new Date(lastSeenAt).getTime();
  return Number.isFinite(ts) && Date.now() - ts <= 15 * 60 * 1000;
}

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function StaffDepartmentModule({
  language,
  currentUser,
  authToken,
  onToast,
  onStaffChanged,
}: StaffDepartmentModuleProps) {
  const isOwner = currentUser.role === 'owner';

  const [loading, setLoading] = useState(true);
  const [staffList, setStaffList] = useState<AuthUser[]>([]);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [deptPerms, setDeptPerms] = useState<Record<StaffDepartment, StaffPermissionMatrix>>(
    DEFAULT_DEPARTMENT_PERMISSIONS,
  );

  const [selectedDept, setSelectedDept] = useState<'All' | StaffDepartment>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [matrixExpanded, setMatrixExpanded] = useState(false);
  const [matrixDept, setMatrixDept] = useState<StaffDepartment>('Operations');
  const [savingMatrix, setSavingMatrix] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  // Invite Staff Bottom Sheet
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [invName, setInvName] = useState('');
  const [invIdentifier, setInvIdentifier] = useState('');
  const [invPin, setInvPin] = useState('');
  const [invJobTitle, setInvJobTitle] = useState('Branch Merchant');
  const [invDept, setInvDept] = useState<StaffDepartment>('Operations');
  const [invBranch, setInvBranch] = useState<Department>('Women');

  // Edit Role / Reassign Bottom Sheet
  const [editingMember, setEditingMember] = useState<AuthUser | null>(null);
  const [editMode, setEditMode] = useState<'role' | 'reassign'>('role');
  const [editSaving, setEditSaving] = useState(false);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editDept, setEditDept] = useState<StaffDepartment>('Operations');
  const [editBranch, setEditBranch] = useState<Department>('All');
  const [editPin, setEditPin] = useState('');

  const buildHeaders = useCallback(
    (withJson = false): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (withJson) headers['Content-Type'] = 'application/json';
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      return headers;
    },
    [authToken],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const overviewReq = fetch('/api/workspace/overview', {
        credentials: 'include',
        headers: buildHeaders(false),
      });
      const staffReq = isOwner
        ? fetch('/api/admin/staff', {
            credentials: 'include',
            headers: buildHeaders(false),
          })
        : Promise.resolve(null);

      const [overviewRes, staffRes] = await Promise.all([overviewReq, staffReq]);
      const overviewParsed = await safeReadJsonResponse<{
        tasks?: WorkspaceTask[];
        team?: AuthUser[];
        departmentPermissions?: Record<StaffDepartment, StaffPermissionMatrix>;
        error?: string;
      }>(overviewRes);

      if (overviewParsed.ok && overviewParsed.data) {
        setTasks(Array.isArray(overviewParsed.data.tasks) ? overviewParsed.data.tasks : []);
        if (overviewParsed.data.departmentPermissions) {
          setDeptPerms(overviewParsed.data.departmentPermissions);
        }
        if (!isOwner && Array.isArray(overviewParsed.data.team)) {
          setStaffList(overviewParsed.data.team);
        }
      }

      if (staffRes) {
        const staffParsed = await safeReadJsonResponse<{ staff?: AuthUser[]; error?: string }>(
          staffRes,
        );
        if (staffParsed.ok && Array.isArray(staffParsed.data?.staff)) {
          setStaffList(staffParsed.data.staff);
        }
      }
    } catch {
      onToast('error', 'Network error loading staff & departments.');
    } finally {
      setLoading(false);
    }
  }, [buildHeaders, isOwner, onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const departmentSummaries = useMemo(() => {
    return STAFF_DEPARTMENTS.map((dept) => {
      const members = staffList.filter((m) => (m.department ?? 'Operations') === dept);
      const activeCount = members.filter((m) => m.active).length;
      const openTasks = tasks.filter(
        (t) => t.department === dept && t.status !== 'completed',
      ).length;
      return {
        dept,
        total: members.length,
        activeCount,
        openTasks,
        covered: activeCount > 0,
      };
    });
  }, [staffList, tasks]);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staffList.filter((member) => {
      const dept = member.department ?? 'Operations';
      if (selectedDept !== 'All' && dept !== selectedDept) return false;
      if (!q) return true;
      return (
        member.name.toLowerCase().includes(q) ||
        (member.identifier ?? '').toLowerCase().includes(q) ||
        (member.jobTitle ?? '').toLowerCase().includes(q) ||
        member.assignedBranch.toLowerCase().includes(q) ||
        dept.toLowerCase().includes(q)
      );
    });
  }, [staffList, selectedDept, searchQuery]);

  const openEditorForMember = (member: AuthUser, mode: 'role' | 'reassign') => {
    setOpenMenuId(null);
    setEditingMember(member);
    setEditMode(mode);
    setEditName(member.name);
    setEditEmail(member.email ?? '');
    setEditPhone(member.phone ?? '');
    setEditJobTitle(member.jobTitle || (member.role === 'owner' ? 'Store Owner' : 'Branch Merchant'));
    setEditDept(member.department ?? 'Operations');
    setEditBranch(member.assignedBranch);
    setEditPin('');
  };

  const handleSaveMemberChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !isOwner) return;
    setEditSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: editName.trim() || editingMember.name,
        email: editEmail.trim() || undefined,
        phone: editPhone.trim() || undefined,
        jobTitle: editJobTitle.trim() || 'Branch Merchant',
        department: editDept,
        assignedBranch: editBranch,
      };
      if (editPin.trim().length >= 4) {
        payload.pin = editPin.trim();
      }
      const res = await fetch(`/api/admin/staff/${editingMember.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify(payload),
      });
      const parsed = await safeReadJsonResponse<{ staff?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.staff) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Could not update member.');
        return;
      }
      setEditingMember(null);
      await loadData();
      onStaffChanged?.();
      onToast('info', `Updated ${parsed.data.staff.name} (${editDept} · ${editBranch}).`);
    } catch {
      onToast('error', 'Network error saving staff role.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggleSuspend = async (member: AuthUser) => {
    if (!isOwner || member.id === currentUser.id) return;
    setOpenMenuId(null);
    setBusyMemberId(member.id);
    try {
      const res = await fetch(`/api/admin/staff/${member.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ active: !member.active }),
      });
      const parsed = await safeReadJsonResponse<{ staff?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.staff) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Could not update status.');
        return;
      }
      await loadData();
      onStaffChanged?.();
      onToast(
        'info',
        parsed.data.staff.active
          ? `Reactivated ${member.name}.`
          : `Suspended ${member.name}'s studio access.`,
      );
    } catch {
      onToast('error', 'Network error updating status.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleDeleteStaff = async (member: AuthUser) => {
    if (!isOwner || member.role === 'owner') return;
    setOpenMenuId(null);
    setBusyMemberId(member.id);
    try {
      const res = await fetch(`/api/admin/staff/${member.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildHeaders(false),
      });
      const parsed = await safeReadJsonResponse<{ ok?: boolean; error?: string }>(res);
      if (!parsed.ok) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Could not remove member.');
        return;
      }
      await loadData();
      onStaffChanged?.();
      onToast('info', `Removed ${member.name} from Belika directory.`);
    } catch {
      onToast('error', 'Network error removing staff.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (!invName.trim() || !invIdentifier.trim() || invPin.trim().length < 4) {
      onToast('error', 'Name, login phone/email, and 4+ char PIN are required.');
      return;
    }
    setInviteSubmitting(true);
    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({
          name: invName.trim(),
          identifier: invIdentifier.trim(),
          pin: invPin.trim(),
          jobTitle: invJobTitle.trim() || 'Branch Merchant',
          department: invDept,
          assignedBranch: invBranch,
        }),
      });
      const parsed = await safeReadJsonResponse<{ staff?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.staff) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Could not invite staff.');
        return;
      }
      setInvName('');
      setInvIdentifier('');
      setInvPin('');
      setInviteOpen(false);
      await loadData();
      onStaffChanged?.();
      onToast('info', `Added ${parsed.data.staff.name} to ${invDept}.`);
    } catch {
      onToast('error', 'Network error inviting staff.');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleTogglePermission = async (dept: StaffDepartment, key: StaffPermissionKey) => {
    if (!isOwner) {
      onToast('error', 'Only Owner Admin can modify department permissions.');
      return;
    }
    const previous = deptPerms;
    const nextMatrix: Record<StaffDepartment, StaffPermissionMatrix> = {
      ...deptPerms,
      [dept]: {
        ...deptPerms[dept],
        [key]: !deptPerms[dept]?.[key],
      },
    };
    setDeptPerms(nextMatrix);
    setSavingMatrix(true);
    try {
      const res = await fetch('/api/admin/role-permissions', {
        method: 'PUT',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ departmentPermissions: nextMatrix }),
      });
      const parsed = await safeReadJsonResponse<{
        departmentPermissions?: Record<StaffDepartment, StaffPermissionMatrix>;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.departmentPermissions) {
        setDeptPerms(previous);
        onToast('error', parsed.data?.error || parsed.errorText || 'Failed to save permissions.');
        return;
      }
      setDeptPerms(parsed.data.departmentPermissions);
      onToast('info', `Updated ${dept} permissions.`);
    } catch {
      setDeptPerms(previous);
      onToast('error', 'Network error updating permissions.');
    } finally {
      setSavingMatrix(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-16 text-[#0F172A]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#4F46E5]" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#4F46E5]">
                  {language === 'en' ? 'Staff & Departments' : 'ሰራተኞች እና ክፍሎች'}
                </span>
              </div>
              <h1 className="truncate text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
                {language === 'en' ? 'Directory & Access Matrix' : 'የሰራተኞች ማውጫ እና ፍቃዶች'}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                aria-label="Refresh staff directory"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#4F46E5]"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Invite Staff</span>
                </button>
              )}
            </div>
          </div>

          {/* Horizontal Department Filter Pills */}
          <div className="scrollbar-none -mx-4 mt-3 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
            {(['All', ...STAFF_DEPARTMENTS] as const).map((dept) => {
              const active = selectedDept === dept;
              const count =
                dept === 'All'
                  ? staffList.length
                  : staffList.filter((m) => (m.department ?? 'Operations') === dept).length;
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setSelectedDept(dept)}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <span>{dept}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E2E8F0] text-[#0F172A]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 pt-4 sm:px-6">
        {/* Horizontal Swipeable Department Summary Cards */}
        <section aria-label="Department summary cards">
          <div className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
            {departmentSummaries.map((card) => {
              const selected = selectedDept === card.dept;
              return (
                <button
                  key={card.dept}
                  type="button"
                  onClick={() => setSelectedDept(selected ? 'All' : card.dept)}
                  className={`w-[186px] shrink-0 snap-start rounded-2xl border p-3.5 text-left transition-colors sm:w-auto ${
                    selected
                      ? 'border-[#4F46E5] bg-[#EEF2FF]/50'
                      : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#4F46E5]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A]">{card.dept}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        card.covered
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {card.covered ? 'Active' : 'Needs Staff'}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-xl font-bold text-[#0F172A] tabular-nums">
                    {card.activeCount}
                    <span className="text-xs font-medium text-[#64748B]">/{card.total} staff</span>
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                    {card.openTasks} open task{card.openTasks === 1 ? '' : 's'}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Search Bar + Staff Directory */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.1em] text-[#475569]">
              Staff Directory ({filteredStaff.length})
            </h2>
            {!isOwner && (
              <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                Read-only view (Owner required to edit)
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, phone/email, role, or branch…"
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] py-2 pr-10 pl-10 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-[#4F46E5] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear staff search"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {loading && staffList.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white py-12 text-xs text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" />
              <span>Loading staff roster…</span>
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-5 py-10 text-center">
              <Users className="mx-auto h-7 w-7 text-[#94A3B8]" />
              <p className="mt-2 text-sm font-bold text-[#0F172A]">No matching staff accounts</p>
              <p className="mt-1 text-xs text-[#64748B]">
                Adjust department filters or invite a new branch merchant.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredStaff.map((member) => {
                const online = isRecentlyOnline(member.lastSeenAt, member.active);
                const menuOpen = openMenuId === member.id;
                const isBusy = busyMemberId === member.id;
                const isSelf = member.id === currentUser.id;
                const dept = member.department ?? 'Operations';

                return (
                  <article
                    key={member.id}
                    className="relative rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {/* Avatar + Online Status Dot */}
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-xs font-bold text-white">
                          {member.avatarUrl ? (
                            <img
                              src={member.avatarUrl}
                              alt={member.name}
                              className="h-full w-full rounded-xl object-cover"
                            />
                          ) : (
                            getInitials(member.name)
                          )}
                          <span
                            title={
                              !member.active
                                ? 'Suspended'
                                : online
                                  ? 'Online'
                                  : 'Offline'
                            }
                            className={`absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                              !member.active
                                ? 'bg-[#E11D48]'
                                : online
                                  ? 'bg-[#16A34A]'
                                  : 'bg-[#94A3B8]'
                            }`}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-sm font-bold text-[#0F172A]">
                              {member.name}
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                member.role === 'owner'
                                  ? 'bg-[#EEF2FF] text-[#4F46E5]'
                                  : 'bg-[#0F172A] text-white'
                              }`}
                            >
                              {member.role === 'owner' ? 'Owner' : 'Merchant'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                member.active
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : 'bg-[#FFE4E6] text-[#9F1239]'
                              }`}
                            >
                              {member.active ? (online ? 'Online' : 'Active') : 'Suspended'}
                            </span>
                          </div>

                          <p className="mt-0.5 truncate text-xs text-[#475569]">
                            {member.jobTitle || (member.role === 'owner' ? 'Store Owner' : 'Branch Merchant')}
                          </p>
                          {member.identifier && (
                            <p className="mt-0.5 truncate font-mono text-[11px] text-[#64748B]">
                              {member.identifier}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                              {dept}
                            </span>
                            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                              Branch: {member.assignedBranch}
                            </span>
                          </div>
                        </div>
                      </div>

                      {isOwner && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setOpenMenuId(menuOpen ? null : member.id)}
                          aria-label={`Quick actions for ${member.name}`}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#4F46E5]"
                        >
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <MoreVertical className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Inline Quick-Action Strip when Menu Expanded */}
                    {isOwner && menuOpen && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
                        <button
                          type="button"
                          onClick={() => openEditorForMember(member, 'role')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Edit Role</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditorForMember(member, 'reassign')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A]"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5 text-[#4F46E5]" />
                          <span>Reassign</span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void handleToggleSuspend(member)}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
                              member.active
                                ? 'bg-[#FFE4E6] text-[#9F1239]'
                                : 'bg-[#DCFCE7] text-[#166534]'
                            }`}
                          >
                            {member.active ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>Suspend</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Reactivate</span>
                              </>
                            )}
                          </button>
                        )}
                        {member.role !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteStaff(member)}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#FFE4E6] px-3 text-xs font-semibold text-[#9F1239]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Expandable Role & Permission Toggle Matrix */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <button
            type="button"
            onClick={() => setMatrixExpanded((v) => !v)}
            className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Role & Permission Toggle Matrix
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  Configure SQLite capabilities per department ({STAFF_DEPARTMENTS.length} teams)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {savingMatrix && <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" />}
              {matrixExpanded ? (
                <ChevronUp className="h-4 w-4 text-[#64748B]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#64748B]" />
              )}
            </div>
          </button>

          {matrixExpanded && (
            <div className="border-t border-[#E2E8F0] p-4">
              {/* Mobile Department Switcher for Clean Touch Toggles */}
              <div className="scrollbar-none -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                {STAFF_DEPARTMENTS.map((dept) => {
                  const active = matrixDept === dept;
                  return (
                    <button
                      key={`mx-${dept}`}
                      type="button"
                      onClick={() => setMatrixDept(dept)}
                      className={`min-h-[38px] shrink-0 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                        active
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                      }`}
                    >
                      {dept}
                    </button>
                  );
                })}
              </div>

              <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0]">
                {PERMISSION_LABELS.map((perm) => {
                  const enabled = Boolean(deptPerms[matrixDept]?.[perm.key]);
                  return (
                    <div
                      key={perm.key}
                      className="flex items-center justify-between gap-3 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F172A]">{perm.label}</p>
                        <p className="text-[11px] text-[#64748B]">{perm.hint}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`${perm.label} for ${matrixDept}`}
                        disabled={!isOwner}
                        onClick={() => void handleTogglePermission(matrixDept, perm.key)}
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                          enabled ? 'bg-[#4F46E5]' : 'bg-[#CBD5E1]'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Sheet: Invite Staff Member */}
      {inviteOpen && isOwner && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setInviteOpen(false)}
        >
          <form
            onSubmit={handleInviteStaff}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl sm:rounded-2xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#E2E8F0] sm:hidden" />
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">Invite Staff / Merchant</h3>
                <p className="text-xs text-[#64748B]">Provision branch studio access in SQLite</p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                aria-label="Close invite modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F172A]">Full Name</label>
                <input
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="e.g., Selamawit Tadesse"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                  Login Phone or Email
                </label>
                <input
                  value={invIdentifier}
                  onChange={(e) => setInvIdentifier(e.target.value)}
                  placeholder="09... or staff@belika.et"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0F172A]">PIN (4+ chars)</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="password"
                      value={invPin}
                      onChange={(e) => setInvPin(e.target.value)}
                      placeholder="••••"
                      required
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-8 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0F172A]">Job Title</label>
                  <input
                    value={invJobTitle}
                    onChange={(e) => setInvJobTitle(e.target.value)}
                    placeholder="Branch Merchant"
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0F172A]">Department</label>
                  <select
                    value={invDept}
                    onChange={(e) => setInvDept(e.target.value as StaffDepartment)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                  >
                    {STAFF_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                    Assigned Branch
                  </label>
                  <select
                    value={invBranch}
                    onChange={(e) => setInvBranch(e.target.value as Department)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                  >
                    <option value="Women">Belika Women</option>
                    <option value="Men">Belika Man</option>
                    <option value="Kids">Belika Kids</option>
                    <option value="All">All Shops</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex gap-2 border-t border-[#E2E8F0] p-4">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 text-xs font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={inviteSubmitting}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-xs font-semibold text-white hover:bg-[#4F46E5] disabled:opacity-50"
              >
                {inviteSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Send Invite & Activate</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bottom Sheet: Edit Role / Reassign Branch & Department */}
      {editingMember && isOwner && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setEditingMember(null)}
        >
          <form
            onSubmit={handleSaveMemberChanges}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl sm:rounded-2xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#E2E8F0] sm:hidden" />
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {editMode === 'reassign' ? 'Reassign Department & Branch' : 'Edit Staff Role'}
                </h3>
                <p className="text-xs text-[#64748B]">{editingMember.identifier}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="Close edit modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {editMode === 'role' && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#0F172A]">Full Name</label>
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#0F172A]">Job Title</label>
                      <input
                        value={editJobTitle}
                        onChange={(e) => setEditJobTitle(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#0F172A]">Email</label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        placeholder="staff@belika.et"
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#0F172A]">Phone</label>
                      <input
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="+251 9..."
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0F172A]">Department</label>
                  <select
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value as StaffDepartment)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                  >
                    {STAFF_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0F172A]">Branch Scope</label>
                  <select
                    value={editBranch}
                    onChange={(e) => setEditBranch(e.target.value as Department)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                  >
                    <option value="Women">Belika Women</option>
                    <option value="Men">Belika Man</option>
                    <option value="Kids">Belika Kids</option>
                    <option value="All">All Shops</option>
                  </select>
                </div>
              </div>

              {editMode === 'role' && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                    Reset PIN (optional, 4+ chars)
                  </label>
                  <input
                    type="password"
                    value={editPin}
                    onChange={(e) => setEditPin(e.target.value)}
                    placeholder="Leave blank to keep existing PIN"
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-2 border-t border-[#E2E8F0] p-4">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 text-xs font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-xs font-semibold text-white hover:bg-[#4F46E5] disabled:opacity-50"
              >
                {editSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Assignment</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
