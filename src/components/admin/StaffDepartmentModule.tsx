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
  STAFF_ROLE_PRESETS,
  StaffDepartment,
  StaffPermissionKey,
  StaffPermissionMatrix,
  StaffRolePresetKey,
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

const PERMISSION_LABELS: Array<{
  key: StaffPermissionKey;
  label: string;
  labelAm: string;
  hint: string;
  hintAm: string;
}> = [
  {
    key: 'approve_products',
    label: 'Approve Products',
    labelAm: 'ምርቶችን አጽድቅ',
    hint: 'Publish & verify branch drops',
    hintAm: 'አዲስ ምርቶችን አረጋግጥ እና አትም',
  },
  {
    key: 'verify_payments',
    label: 'Verify Transfers',
    labelAm: 'ክፍያዎችን አረጋግጥ',
    hint: 'Review BOA / CBE / Telebirr slips',
    hintAm: 'የባንክ እና የቴሌብር ደረሰኞችን አረጋግጥ',
  },
  {
    key: 'manage_orders',
    label: 'Manage Orders',
    labelAm: 'ትዕዛዞችን አስተዳድር',
    hint: 'Confirm, assign rider & complete',
    hintAm: 'ትዕዛዝ አረጋግጥ፣ መላላኪያ መድብ እና አጠናቅቅ',
  },
  {
    key: 'adjust_stock',
    label: 'Adjust Stock',
    labelAm: 'ክምችት አስተካክል',
    hint: 'Edit sizes, colors & restock counts',
    hintAm: 'መጠን፣ ቀለም እና የክምችት ብዛት አስተካክል',
  },
  {
    key: 'manage_promos',
    label: 'Manage Promos',
    labelAm: 'ቅናሾችን አስተዳድር',
    hint: 'Create & toggle discount codes',
    hintAm: 'የቅናሽ ኮዶችን ፍጠር እና አንቃ',
  },
  {
    key: 'reply_support',
    label: 'Reply Support',
    labelAm: 'ድጋፍ መልስ',
    hint: 'Resolve customer order chats',
    hintAm: 'የደንበኛ መልዕክቶችን መልስ',
  },
  {
    key: 'manage_staff',
    label: 'Manage Staff',
    labelAm: 'ሰራተኞችን አስተዳድር',
    hint: 'Invite or suspend branch staff',
    hintAm: 'የቅርንጫፍ ሰራተኞችን ጋብዝ ወይም አግድ',
  },
];

const STAFF_DEPT_AM: Record<StaffDepartment, string> = {
  Operations: 'ኦፕሬሽን',
  Support: 'ድጋፍ',
  Inventory: 'ክምችት',
  Finance: 'ፋይናንስ',
  Marketing: 'ማርኬቲንግ',
};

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
  const isEn = language === 'en';
  const deptLabel = (dept: StaffDepartment) => (isEn ? dept : STAFF_DEPT_AM[dept] ?? dept);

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
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);

  // Invite Staff Bottom Sheet
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [invName, setInvName] = useState('');
  const [invIdentifier, setInvIdentifier] = useState('');
  const [invPin, setInvPin] = useState('');
  const [invJobTitle, setInvJobTitle] = useState('Branch Merchant');
  const [invDept, setInvDept] = useState<StaffDepartment>('Operations');
  const [invBranch, setInvBranch] = useState<Department>('Women');
  const [invPerms, setInvPerms] = useState<StaffPermissionMatrix>(() => ({
    ...DEFAULT_DEPARTMENT_PERMISSIONS.Operations,
  }));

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
  const [editPerms, setEditPerms] = useState<StaffPermissionMatrix>(() => ({
    ...DEFAULT_DEPARTMENT_PERMISSIONS.Operations,
  }));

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
    const resolvedDept: StaffDepartment = member.department ?? 'Operations';
    const baseDeptPerms =
      deptPerms[resolvedDept] ?? DEFAULT_DEPARTMENT_PERMISSIONS[resolvedDept];
    setEditName(member.name);
    setEditEmail(member.email ?? '');
    setEditPhone(member.phone ?? '');
    setEditJobTitle(member.jobTitle || (member.role === 'owner' ? 'Store Owner' : 'Branch Merchant'));
    setEditDept(resolvedDept);
    setEditBranch(member.assignedBranch);
    setEditPin('');
    setEditPerms({
      ...baseDeptPerms,
      ...(member.permissions ?? {}),
    });
  };

  const matchActivePreset = (matrix: StaffPermissionMatrix): StaffRolePresetKey | null => {
    for (const preset of STAFF_ROLE_PRESETS) {
      const same = PERMISSION_LABELS.every(
        (p) => Boolean(matrix[p.key]) === Boolean(preset.permissions[p.key]),
      );
      if (same) return preset.key;
    }
    return null;
  };

  const handleSaveMemberChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !isOwner) return;
    const trimmedPin = editPin.trim();
    const minPinLen = editingMember.role === 'owner' ? 10 : 6;
    if (trimmedPin.length > 0 && trimmedPin.length < minPinLen) {
      onToast(
        'error',
        editingMember.role === 'owner'
          ? 'Owner password must be at least 10 characters.'
          : 'Staff PIN must be at least 6 characters.',
      );
      return;
    }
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
      if (editMode === 'role' && editingMember.role !== 'owner') {
        payload.permissions = editPerms;
      }
      if (trimmedPin.length >= minPinLen) {
        payload.pin = trimmedPin;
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
      onToast(
        'info',
        trimmedPin.length >= minPinLen && editingMember.role !== 'owner'
          ? `Updated ${parsed.data.staff.name}. They will be asked to change their temporary PIN at next login.`
          : `Updated ${parsed.data.staff.name} (${editDept} · ${editBranch}).`,
      );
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
    if (!invName.trim() || !invIdentifier.trim() || invPin.trim().length < 6) {
      onToast('error', 'Name, login phone/email, and temporary PIN (6+ characters) are required.');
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
          permissions: invPerms,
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
      setInvPerms({ ...(deptPerms.Operations ?? DEFAULT_DEPARTMENT_PERMISSIONS.Operations) });
      setInviteOpen(false);
      await loadData();
      onStaffChanged?.();
      onToast(
        'info',
        `Added ${parsed.data.staff.name} to ${invDept}. They must change their temporary PIN at first login.`,
      );
    } catch {
      onToast('error', 'Network error inviting staff.');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const persistDepartmentPermissions = async (
    nextMatrix: Record<StaffDepartment, StaffPermissionMatrix>,
    successMsg: string,
  ) => {
    const previous = deptPerms;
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
      onToast('info', successMsg);
    } catch {
      setDeptPerms(previous);
      onToast('error', 'Network error updating permissions.');
    } finally {
      setSavingMatrix(false);
    }
  };

  const handleTogglePermission = async (dept: StaffDepartment, key: StaffPermissionKey) => {
    if (!isOwner) {
      onToast('error', 'Only Owner Admin can modify department permissions.');
      return;
    }
    const nextMatrix: Record<StaffDepartment, StaffPermissionMatrix> = {
      ...deptPerms,
      [dept]: {
        ...deptPerms[dept],
        [key]: !deptPerms[dept]?.[key],
      },
    };
    await persistDepartmentPermissions(nextMatrix, `Updated ${dept} permissions.`);
  };

  const handleApplyDeptPreset = async (dept: StaffDepartment, presetKey: StaffRolePresetKey) => {
    if (!isOwner) {
      onToast('error', 'Only Owner Admin can apply role presets.');
      return;
    }
    const preset = STAFF_ROLE_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    const nextMatrix: Record<StaffDepartment, StaffPermissionMatrix> = {
      ...deptPerms,
      [dept]: { ...preset.permissions },
    };
    await persistDepartmentPermissions(
      nextMatrix,
      `Applied ${preset.label} preset to ${dept}. You can still toggle individual permissions.`,
    );
  };

  const totalActiveStaff = useMemo(() => staffList.filter((m) => m.active).length, [staffList]);
  const coveredDeptCount = useMemo(
    () => departmentSummaries.filter((d) => d.covered).length,
    [departmentSummaries],
  );
  const totalOpenTasks = useMemo(
    () => departmentSummaries.reduce((sum, d) => sum + d.openTasks, 0),
    [departmentSummaries],
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-24 text-charcoal">
      {/* Compact Single-Row Header */}
      <header className="border-b border-border bg-[#FFFFFF] px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-bold uppercase tracking-[0.1em] text-accent-strong">
                {isEn ? 'Staff & Departments' : 'ሰራተኞች እና ክፍሎች'}
              </span>
              <h1 className="truncate text-base font-bold tracking-tight text-charcoal sm:text-xl">
                {isEn ? 'Team & Permissions' : 'የቡድን እና ፍቃዶች'}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                aria-label={isEn ? 'Refresh staff directory' : 'ዝርዝሩን አድስ'}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-charcoal transition-colors hover:border-charcoal disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-charcoal px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-strong"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>{isEn ? 'Invite Staff' : 'ሰራተኛ ጋብዝ'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-4 px-4 pt-4 sm:px-6">
        {/* Signature Charcoal Team Snapshot */}
        <section className="rounded-2xl bg-charcoal p-4 text-white sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                {isEn ? 'Team Overview' : 'የቡድን አጠቃላይ እይታ'}
              </p>
              <p className="mt-1 text-sm font-bold text-white sm:text-base">
                {isEn
                  ? `${totalActiveStaff} active · ${coveredDeptCount}/${STAFF_DEPARTMENTS.length} teams covered`
                  : `${totalActiveStaff} ንቁ · ${coveredDeptCount}/${STAFF_DEPARTMENTS.length} ክፍሎች ተሸፍነዋል`}
              </p>
            </div>

            <div className="grid w-full grid-cols-3 divide-x divide-white/10 rounded-xl bg-white/5 py-2 text-center sm:w-auto sm:min-w-[260px]">
              <div className="px-2">
                <p className="text-[10px] font-medium text-white/65">
                  {isEn ? 'Active' : 'ንቁ'}
                </p>
                <p className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  {totalActiveStaff}
                  <span className="text-xs font-normal text-white/55">/{staffList.length}</span>
                </p>
              </div>
              <div className="px-2">
                <p className="text-[10px] font-medium text-white/65">
                  {isEn ? 'Teams' : 'ክፍሎች'}
                </p>
                <p className="mt-0.5 font-mono text-base font-bold text-accent tabular-nums">
                  {coveredDeptCount}/{STAFF_DEPARTMENTS.length}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[10px] font-medium text-white/65">
                  {isEn ? 'Open Tasks' : 'ተግባራት'}
                </p>
                <p className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  {totalOpenTasks}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Horizontal Swipeable Department Summary Cards */}
        <section aria-label="Department summary cards" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#52525B]">
              {isEn ? `Departments (${STAFF_DEPARTMENTS.length})` : `ክፍሎች (${STAFF_DEPARTMENTS.length})`}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedDept('All')}
              className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                selectedDept === 'All'
                  ? 'border-charcoal bg-charcoal text-white'
                  : 'border-border bg-white text-[#52525B] hover:text-charcoal'
              }`}
            >
              <span>{isEn ? 'All Staff' : 'ሁሉም'}</span>
              <span className="font-mono text-[11px] opacity-80 tabular-nums">{staffList.length}</span>
            </button>
          </div>
          <div className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
            {departmentSummaries.map((card) => {
              const selected = selectedDept === card.dept;
              return (
                <button
                  key={card.dept}
                  type="button"
                  onClick={() => setSelectedDept(selected ? 'All' : card.dept)}
                  className={`w-[152px] shrink-0 snap-start rounded-2xl border p-3.5 text-left transition-colors sm:w-auto ${
                    selected
                      ? 'border-charcoal bg-charcoal text-white'
                      : 'border-border bg-[#FFFFFF] text-charcoal hover:border-accent-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-xs font-bold">{deptLabel(card.dept)}</span>
                    <span
                      className={`shrink-0 text-[10px] font-bold ${
                        selected
                          ? card.covered
                            ? 'text-[#6EE7B7]'
                            : 'text-accent'
                          : card.covered
                            ? 'text-success'
                            : 'text-accent-strong'
                      }`}
                    >
                      {card.covered ? (isEn ? 'Active' : 'ንቁ') : isEn ? 'Needs' : 'ባዶ'}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-xl font-bold tabular-nums">
                    {card.activeCount}
                    <span className={`text-xs font-medium ${selected ? 'text-white/60' : 'text-[#71717A]'}`}>
                      /{card.total}
                    </span>
                  </p>
                  <p className={`mt-1 truncate text-[11px] tabular-nums ${selected ? 'text-white/75' : 'text-[#71717A]'}`}>
                    {isEn
                      ? `${card.openTasks} open task${card.openTasks === 1 ? '' : 's'}`
                      : `${card.openTasks} ክፍት ስራ`}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Search Bar + Staff Directory */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#52525B]">
              {isEn
                ? `Staff Directory (${filteredStaff.length})`
                : `የሰራተኞች ማውጫ (${filteredStaff.length})`}
            </h2>
            {!isOwner && (
              <span className="text-[11px] font-semibold text-accent-strong">
                {isEn ? 'Read-only view (Owner only)' : 'ለማየት ብቻ (ባለቤት ብቻ ያስተካክላል)'}
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? 'Search by name, phone/email, role, or branch…'
                  : 'በስም፣ ስልክ/ኢሜይል፣ ሚና ወይም ቅርንጫፍ ይፈልጉ…'
              }
              className="min-h-[44px] w-full rounded-xl border border-border bg-[#FFFFFF] py-2 pr-10 pl-10 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={isEn ? 'Clear staff search' : 'ፍለጋን አጽዳ'}
                className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#71717A]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {loading && staffList.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-white py-12 text-xs text-[#71717A]">
              <Loader2 className="h-4 w-4 animate-spin text-accent-strong" />
              <span>{isEn ? 'Loading staff roster…' : 'የሰራተኞች ዝርዝር በመጫን ላይ…'}</span>
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="rounded-2xl border border-border bg-white px-5 py-10 text-center">
              <Users className="mx-auto h-7 w-7 text-[#A1A1AA]" />
              <p className="mt-2 text-sm font-bold text-charcoal">
                {isEn ? 'No matching staff accounts' : 'ተመሳሳይ ሰራተኛ አልተገኘም'}
              </p>
              <p className="mt-1 text-xs text-[#71717A]">
                {isEn
                  ? 'Adjust department filters or invite a new branch merchant.'
                  : 'የክፍል ማጣሪያውን ይቀይሩ ወይም አዲስ ሰራተኛ ይጋብዙ።'}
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
                    className="relative rounded-2xl border border-border bg-[#FFFFFF] p-4"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {/* Avatar + Status Dot */}
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-charcoal text-xs font-bold text-white">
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
                                ? isEn
                                  ? 'Suspended'
                                  : 'ታግዷል'
                                : online
                                  ? isEn
                                    ? 'Online'
                                    : 'ኦንላይን'
                                  : isEn
                                    ? 'Offline'
                                    : 'ከመስመር ውጭ'
                            }
                            className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white ${
                              !member.active
                                ? 'bg-[#DC2626]'
                                : online
                                  ? 'bg-[#16A34A]'
                                  : 'bg-[#A1A1AA]'
                            }`}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <h3 className="truncate text-sm font-bold text-charcoal">
                              {member.name}
                            </h3>
                            <span
                              className={`text-[11px] font-semibold ${
                                !member.active
                                  ? 'text-[#DC2626]'
                                  : member.role === 'owner'
                                    ? 'text-accent-strong'
                                    : 'text-success'
                              }`}
                            >
                              · {member.role === 'owner' ? (isEn ? 'Owner' : 'ባለቤት') : isEn ? 'Merchant' : 'ነጋዴ'} ·{' '}
                              {member.active
                                ? online
                                  ? isEn
                                    ? 'Online'
                                    : 'ኦንላይን'
                                  : isEn
                                    ? 'Active'
                                    : 'ንቁ'
                                : isEn
                                  ? 'Suspended'
                                  : 'ታግዷል'}
                            </span>
                          </div>

                          <p className="mt-0.5 truncate text-xs text-[#52525B]">
                            {member.jobTitle ||
                              (member.role === 'owner'
                                ? isEn
                                  ? 'Store Owner'
                                  : 'የመደብሩ ባለቤት'
                                : isEn
                                  ? 'Branch Merchant'
                                  : 'የቅርንጫፍ ሰራተኛ')}
                          </p>
                          {member.identifier && (
                            <p className="mt-0.5 truncate font-mono text-[11px] text-[#71717A]">
                              {member.identifier}
                            </p>
                          )}

                          <p className="mt-1.5 truncate text-[11px] font-medium text-[#52525B]">
                            {deptLabel(dept)} · {isEn ? 'Branch' : 'ቅርንጫፍ'}: {member.assignedBranch}
                          </p>
                        </div>
                      </div>

                      {isOwner && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setOpenMenuId(menuOpen ? null : member.id)}
                          aria-label={`Quick actions for ${member.name}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-charcoal transition-colors hover:border-accent-strong"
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
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <button
                          type="button"
                          onClick={() => openEditorForMember(member, 'role')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-charcoal px-3 text-xs font-semibold text-white"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-accent" />
                          <span>{isEn ? 'Edit Role' : 'ሚና አስተካክል'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditorForMember(member, 'reassign')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5 text-accent-strong" />
                          <span>{isEn ? 'Reassign' : 'ክፍል ቀይር'}</span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void handleToggleSuspend(member)}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-semibold ${
                              member.active
                                ? 'bg-[#FEF2F2] text-[#DC2626]'
                                : 'bg-[#DCFCE7] text-success'
                            }`}
                          >
                            {member.active ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>{isEn ? 'Suspend' : 'አግድ'}</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>{isEn ? 'Reactivate' : 'መልስ'}</span>
                              </>
                            )}
                          </button>
                        )}
                        {member.role !== 'owner' && (confirmDeleteMemberId === member.id ? (
                          <div className="flex items-center gap-1.5">
                            <button type="button" disabled={busyMemberId === member.id} onClick={() => { setConfirmDeleteMemberId(null); void handleDeleteStaff(member); }} className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /><span>{isEn ? 'Confirm Remove' : 'አረጋግጥ'}</span></button>
                            <button type="button" onClick={() => setConfirmDeleteMemberId(null)} className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-xl border border-border bg-white px-2.5 text-xs font-semibold text-charcoal">{isEn ? 'Cancel' : 'ተው'}</button>
                          </div>
                        ) : (
                          <button type="button" disabled={busyMemberId === member.id} onClick={() => setConfirmDeleteMemberId(member.id)} className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-[#FECACA] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /><span>{isEn ? 'Remove' : 'አስወግድ'}</span></button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Expandable Role & Permission Toggle Matrix */}
        <section className="overflow-hidden rounded-2xl border border-border bg-[#FFFFFF]">
          <button
            type="button"
            onClick={() => setMatrixExpanded((v) => !v)}
            className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background/60"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-charcoal">
                  {isEn ? 'Permissions' : 'ፍቃዶች'}
                </h2>
                <p className="truncate text-[11px] text-[#71717A]">
                  {isEn
                    ? `Configure permissions per department (${STAFF_DEPARTMENTS.length} teams)`
                    : `በእያንዳንዱ ክፍል ፍቃዶችን ያስተካክሉ (${STAFF_DEPARTMENTS.length} ክፍሎች)`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {savingMatrix && <Loader2 className="h-4 w-4 animate-spin text-accent-strong" />}
              {matrixExpanded ? (
                <ChevronUp className="h-4 w-4 text-[#71717A]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#71717A]" />
              )}
            </div>
          </button>

          {matrixExpanded && (
            <div className="border-t border-border p-4">
              {/* Mobile Department Switcher for Clean Touch Toggles */}
              <div className="scrollbar-none -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                {STAFF_DEPARTMENTS.map((dept) => {
                  const active = matrixDept === dept;
                  return (
                    <button
                      key={`mx-${dept}`}
                      type="button"
                      onClick={() => setMatrixDept(dept)}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                        active
                          ? 'border-charcoal bg-charcoal text-white'
                          : 'border-border bg-background text-[#52525B]'
                      }`}
                    >
                      {deptLabel(dept)}
                    </button>
                  );
                })}
              </div>

              {/* Role Presets */}
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
                <span className="text-[11px] font-bold text-[#52525B]">
                  {isEn ? 'Role presets:' : 'ዝግጁ ሚናዎች:'}
                </span>
                {STAFF_ROLE_PRESETS.map((preset) => {
                  const isActivePreset =
                    matchActivePreset(
                      deptPerms[matrixDept] ?? DEFAULT_DEPARTMENT_PERMISSIONS[matrixDept],
                    ) === preset.key;
                  return (
                    <button
                      key={`mx-preset-${preset.key}`}
                      type="button"
                      disabled={!isOwner || savingMatrix}
                      onClick={() => void handleApplyDeptPreset(matrixDept, preset.key)}
                      title={preset.description}
                      className={`min-h-[34px] whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                        isActivePreset
                          ? 'border-accent-strong bg-accent-soft text-accent-strong'
                          : 'border-border bg-white text-charcoal hover:border-accent-strong'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <span className="text-[10px] text-[#71717A]">
                  {isEn
                    ? 'Applies preset toggles; adjust any switch below manually.'
                    : 'ዝግጁ ፍቃዶችን ይተገብራል፤ ከታች ማስተካከል ይችላሉ።'}
                </span>
              </div>

              <div className="divide-y divide-border rounded-xl border border-border">
                {PERMISSION_LABELS.map((perm) => {
                  const enabled = Boolean(deptPerms[matrixDept]?.[perm.key]);
                  return (
                    <div
                      key={perm.key}
                      className="flex items-center justify-between gap-3 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-charcoal">
                          {isEn ? perm.label : perm.labelAm}
                        </p>
                        <p className="text-[11px] text-[#71717A]">
                          {isEn ? perm.hint : perm.hintAm}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`${perm.label} for ${matrixDept}`}
                        disabled={!isOwner || savingMatrix}
                        onClick={() => void handleTogglePermission(matrixDept, perm.key)}
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                          enabled ? 'bg-charcoal' : 'bg-[#D4D4D8]'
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setInviteOpen(false)}
        >
          <form
            onSubmit={handleInviteStaff}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl sm:rounded-2xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#E5E7EB] sm:hidden" />
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-charcoal">
                  {isEn ? 'Invite Staff / Merchant' : 'አዲስ ሰራተኛ ጋብዝ'}
                </h3>
                <p className="text-xs text-[#71717A]">
                  {isEn ? 'Provision branch studio access' : 'የቅርንጫፍ መግቢያ ፍቃድ ይስጡ'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                aria-label={isEn ? 'Close invite modal' : 'ዝጋ'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border text-[#52525B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-charcoal">
                  {isEn ? 'Full Name' : 'ሙሉ ስም'}
                </label>
                <input
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="e.g., Selamawit Tadesse"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-charcoal">
                  {isEn ? 'Login Phone or Email' : 'የመግቢያ ስልክ ወይም ኢሜይል'}
                </label>
                <input
                  value={invIdentifier}
                  onChange={(e) => setInvIdentifier(e.target.value)}
                  placeholder="09... or staff@belika.et"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    {isEn ? 'Temporary PIN (6+)' : 'ጊዜያዊ PIN (6+)'}
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                    <input
                      type="password"
                      value={invPin}
                      onChange={(e) => setInvPin(e.target.value)}
                      minLength={6}
                      placeholder="••••••"
                      required
                      className="min-h-[44px] w-full rounded-xl border border-border bg-background py-2 pr-3 pl-8 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-[#71717A]">
                    {isEn ? 'Changed at first login.' : 'በመጀመሪያ መግቢያ ይቀየራል።'}
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    {isEn ? 'Job Title' : 'የስራ መደብ'}
                  </label>
                  <input
                    value={invJobTitle}
                    onChange={(e) => setInvJobTitle(e.target.value)}
                    placeholder="Branch Merchant"
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    {isEn ? 'Department' : 'ክፍል'}
                  </label>
                  <select
                    value={invDept}
                    onChange={(e) => {
                      const nextDept = e.target.value as StaffDepartment;
                      setInvDept(nextDept);
                      setInvPerms({ ...(deptPerms[nextDept] ?? DEFAULT_DEPARTMENT_PERMISSIONS[nextDept]) });
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                  >
                    {STAFF_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {deptLabel(d)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    {isEn ? 'Assigned Branch' : 'ቅርንጫፍ'}
                  </label>
                  <select
                    value={invBranch}
                    onChange={(e) => setInvBranch(e.target.value as Department)}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                  >
                    <option value="Women">Belika Women</option>
                    <option value="Men">Belika Men</option>
                    <option value="Kids">Belika Kids</option>
                    <option value="All">{isEn ? 'All Shops' : 'ሁሉም ሱቆች'}</option>
                  </select>
                </div>
              </div>

              {/* Permissions & Role Presets */}
              <div className="space-y-2 rounded-xl border border-border bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-charcoal">
                    {isEn ? 'Permissions' : 'ፍቃዶች'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {STAFF_ROLE_PRESETS.map((preset) => {
                      const active = matchActivePreset(invPerms) === preset.key;
                      return (
                        <button
                          key={`inv-preset-${preset.key}`}
                          type="button"
                          onClick={() => {
                            setInvPerms({ ...preset.permissions });
                            setInvDept(preset.defaultDepartment);
                            setInvJobTitle(preset.defaultJobTitle);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            active
                              ? 'border-accent-strong bg-accent-soft text-accent-strong'
                              : 'border-border bg-white text-charcoal hover:border-accent-strong'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="divide-y divide-border rounded-lg border border-border bg-white">
                  {PERMISSION_LABELS.map((perm) => {
                    const enabled = Boolean(invPerms[perm.key]);
                    return (
                      <div key={`inv-${perm.key}`} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="text-[11px] font-semibold text-charcoal">
                          {isEn ? perm.label : perm.labelAm}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={perm.label}
                          onClick={() =>
                            setInvPerms((prev) => ({ ...prev, [perm.key]: !prev[perm.key] }))
                          }
                          className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                            enabled ? 'bg-charcoal' : 'bg-[#D4D4D8]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex gap-2 border-t border-border p-4">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="min-h-[44px] rounded-xl border border-border px-4 text-xs font-semibold text-[#52525B]"
              >
                {isEn ? 'Cancel' : 'ተው'}
              </button>
              <button
                type="submit"
                disabled={inviteSubmitting}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
              >
                {inviteSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isEn ? 'Send Invite & Activate' : 'ጋብዝ እና አንቃ'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bottom Sheet: Edit Role / Reassign Branch & Department */}
      {editingMember && isOwner && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setEditingMember(null)}
        >
          <form
            onSubmit={handleSaveMemberChanges}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl sm:rounded-2xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#E5E7EB] sm:hidden" />
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-charcoal">
                  {editMode === 'reassign'
                    ? isEn
                      ? 'Reassign Department & Branch'
                      : 'ክፍል እና ቅርንጫፍ ቀይር'
                    : isEn
                      ? 'Edit Staff Role'
                      : 'የሰራተኛ ሚና አስተካክል'}
                </h3>
                <p className="text-xs text-[#71717A]">{editingMember.identifier}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label={isEn ? 'Close edit modal' : 'ዝጋ'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border text-[#52525B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {editMode === 'role' && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-charcoal">
                        {isEn ? 'Full Name' : 'ሙሉ ስም'}
                      </label>
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-charcoal">
                        {isEn ? 'Job Title' : 'የስራ መደብ'}
                      </label>
                      <input
                        value={editJobTitle}
                        onChange={(e) => setEditJobTitle(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-charcoal">
                        {isEn ? 'Email' : 'ኢሜይል'}
                      </label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        placeholder="staff@belika.et"
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-charcoal">
                        {isEn ? 'Phone' : 'ስልክ'}
                      </label>
                      <input
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="+251 9..."
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    {isEn ? 'Department' : 'ክፍል'}
                  </label>
                  <select
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value as StaffDepartment)}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                  >
                    {STAFF_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {deptLabel(d)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    {isEn ? 'Branch Scope' : 'ቅርንጫፍ'}
                  </label>
                  <select
                    value={editBranch}
                    onChange={(e) => setEditBranch(e.target.value as Department)}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                  >
                    <option value="Women">Belika Women</option>
                    <option value="Men">Belika Men</option>
                    <option value="Kids">Belika Kids</option>
                    <option value="All">{isEn ? 'All Shops' : 'ሁሉም ሱቆች'}</option>
                  </select>
                </div>
              </div>

              {editMode === 'role' && editingMember.role !== 'owner' && (
                <div className="space-y-2 rounded-xl border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-charcoal">
                      {isEn ? 'Permissions' : 'ፍቃዶች'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {STAFF_ROLE_PRESETS.map((preset) => {
                        const active = matchActivePreset(editPerms) === preset.key;
                        return (
                          <button
                            key={`edit-preset-${preset.key}`}
                            type="button"
                            onClick={() => setEditPerms({ ...preset.permissions })}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              active
                                ? 'border-accent-strong bg-accent-soft text-accent-strong'
                                : 'border-border bg-white text-charcoal hover:border-accent-strong'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="divide-y divide-border rounded-lg border border-border bg-white">
                    {PERMISSION_LABELS.map((perm) => {
                      const enabled = Boolean(editPerms[perm.key]);
                      return (
                        <div key={`edit-${perm.key}`} className="flex items-center justify-between gap-2 px-3 py-2">
                          <span className="text-[11px] font-semibold text-charcoal">
                            {isEn ? perm.label : perm.labelAm}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={perm.label}
                            onClick={() =>
                              setEditPerms((prev) => ({ ...prev, [perm.key]: !prev[perm.key] }))
                            }
                            className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                              enabled ? 'bg-charcoal' : 'bg-[#D4D4D8]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                enabled ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {editMode === 'role' && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    {editingMember.role === 'owner'
                      ? isEn
                        ? 'Reset Password (optional, 10+ chars)'
                        : 'የይለፍ ቃል ቀይር (አማራጭ፣ 10+)'
                      : isEn
                        ? 'Reset Temporary PIN (optional, 6+ chars)'
                        : 'ጊዜያዊ PIN ቀይር (አማራጭ፣ 6+)'}
                  </label>
                  <input
                    type="password"
                    value={editPin}
                    onChange={(e) => setEditPin(e.target.value)}
                    placeholder={isEn ? 'Leave blank to keep existing' : 'ባለበት ለመተው ባዶ ይተዉ'}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                  {editingMember.role !== 'owner' && (
                    <p className="mt-1 text-[10px] text-[#71717A]">
                      {isEn
                        ? 'Resetting requires the staff member to choose a new PIN on next login.'
                        : 'ሲቀየር ሰራተኛው በሚቀጥለው መግቢያ አዲስ PIN ይመርጣል።'}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-2 border-t border-border p-4">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="min-h-[44px] rounded-xl border border-border px-4 text-xs font-semibold text-[#52525B]"
              >
                {isEn ? 'Cancel' : 'ተው'}
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
              >
                {editSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isEn ? 'Save Assignment' : 'ምደባን አስቀምጥ'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
