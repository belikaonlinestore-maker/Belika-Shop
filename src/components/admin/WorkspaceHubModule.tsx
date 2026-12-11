import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AuthUser,
  Department,
  Language,
  STAFF_DEPARTMENTS,
  StaffDepartment,
  StockMovement,
  WorkspaceActivityItem,
  WorkspaceTask,
  WorkspaceTaskPriority,
  WorkspaceTaskStatus,
} from '../../data/belikaCatalog';
import { safeReadJsonResponse } from '../../utils/imageHelper';

export interface WorkspaceHubModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  movements: StockMovement[];
  onToast: (type: 'info' | 'error', text: string) => void;
}

type TeamSummary = {
  id: string;
  name: string;
  role: AuthUser['role'];
  assignedBranch: Department;
  department: StaffDepartment;
  jobTitle: string;
  active: boolean;
  lastSeenAt?: string;
};

type TaskSegment = 'all' | 'urgent' | 'in_progress' | 'completed';

const PRIORITY_STYLE: Record<WorkspaceTaskPriority, string> = {
  urgent: 'bg-[#FEF2F2] text-[#DC2626]',
  high: 'bg-[#FEF3C7] text-[#92400E]',
  medium: 'bg-accent-soft text-accent-strong',
  low: 'bg-[#F4F4F5] text-[#52525B]',
};

const STATUS_STYLE: Record<WorkspaceTaskStatus, string> = {
  urgent: 'bg-[#FEF2F2] text-[#DC2626]',
  in_progress: 'bg-[#FEF3C7] text-[#92400E]',
  todo: 'bg-[#F4F4F5] text-charcoal',
  completed: 'bg-[#DCFCE7] text-success',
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

function formatShortTime(iso?: string): string {
  if (!iso) return 'No due date';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function WorkspaceHubModule({
  language,
  currentUser,
  authToken,
  movements,
  onToast,
}: WorkspaceHubModuleProps) {
  const isOwner = currentUser.role === 'owner';
  const isBranchScoped =
    !isOwner &&
    (currentUser.assignedBranch === 'Men' ||
      currentUser.assignedBranch === 'Women' ||
      currentUser.assignedBranch === 'Kids');

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [audit, setAudit] = useState<WorkspaceActivityItem[]>([]);
  const [team, setTeam] = useState<TeamSummary[]>([]);

  const [segment, setSegment] = useState<TaskSegment>('all');
  const [deptFilter, setDeptFilter] = useState<'All' | StaffDepartment>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [auditOpen, setAuditOpen] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);

  // Bottom-sheet task creator state
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDepartment, setFormDepartment] = useState<StaffDepartment>(
    currentUser.department ?? 'Operations',
  );
  const [formPriority, setFormPriority] = useState<WorkspaceTaskPriority>('medium');
  const [formAssigneeId, setFormAssigneeId] = useState<string>('');
  const [formBranch, setFormBranch] = useState<Department>(
    isBranchScoped ? currentUser.assignedBranch : 'All',
  );
  const [formDueAt, setFormDueAt] = useState('');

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

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/workspace/overview', {
        credentials: 'include',
        headers: buildHeaders(false),
      });
      const parsed = await safeReadJsonResponse<{
        tasks?: WorkspaceTask[];
        audit?: WorkspaceActivityItem[];
        team?: TeamSummary[];
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Could not load workspace.');
        return;
      }
      setTasks(Array.isArray(parsed.data.tasks) ? parsed.data.tasks : []);
      setAudit(Array.isArray(parsed.data.audit) ? parsed.data.audit : []);
      setTeam(Array.isArray(parsed.data.team) ? parsed.data.team : []);
    } catch {
      onToast('error', 'Network error loading workspace hub.');
    } finally {
      setLoading(false);
    }
  }, [buildHeaders, onToast]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const teamMap = useMemo(() => {
    const map = new Map<string, TeamSummary>();
    for (const m of team) map.set(m.id, m);
    return map;
  }, [team]);

  const deptScopedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (deptFilter !== 'All' && task.department !== deptFilter) return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        (task.description ?? '').toLowerCase().includes(q) ||
        (task.assigneeName ?? '').toLowerCase().includes(q) ||
        task.department.toLowerCase().includes(q)
      );
    });
  }, [tasks, deptFilter, searchQuery]);

  const segmentCounts = useMemo(() => {
    let urgent = 0;
    let inProgress = 0;
    let completed = 0;
    for (const task of deptScopedTasks) {
      if (task.status === 'completed') {
        completed += 1;
      } else {
        if (task.status === 'urgent' || task.priority === 'urgent') urgent += 1;
        if (task.status === 'in_progress' || task.status === 'todo') inProgress += 1;
      }
    }
    return { all: deptScopedTasks.length, urgent, inProgress, completed };
  }, [deptScopedTasks]);

  const visibleTasks = useMemo(() => {
    const list = deptScopedTasks.filter((task) => {
      if (segment === 'all') return true;
      if (segment === 'completed') return task.status === 'completed';
      if (segment === 'urgent') {
        return task.status !== 'completed' && (task.status === 'urgent' || task.priority === 'urgent');
      }
      return task.status === 'in_progress' || task.status === 'todo';
    });
    return [...list].sort((a, b) => {
      const rank = (t: WorkspaceTask) => {
        if (t.status === 'completed') return 3;
        if (t.status === 'urgent' || t.priority === 'urgent') return 0;
        if (t.status === 'in_progress') return 1;
        return 2;
      };
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [deptScopedTasks, segment]);

  const chronologicalFeed = useMemo(() => {
    const stockItems: WorkspaceActivityItem[] = movements.slice(0, 15).map((m) => ({
      id: `mov-${m.id}`,
      actorName: m.staffLabel || 'Inventory Desk',
      department: 'Inventory',
      action: `${m.kind === 'restock' ? 'Restocked' : m.kind === 'sale' ? 'Walk-in sale' : m.kind === 'return' ? 'Returned' : 'Reserved'} ${Math.abs(m.quantity)} unit(s)`,
      detail: m.reason || `Product ${m.productId}`,
      targetId: m.productId,
      createdAt: m.createdAt,
    }));
    return [...audit, ...stockItems]
      .filter((item) => deptFilter === 'All' || item.department === deptFilter)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 30);
  }, [audit, movements, deptFilter]);

  const handleUpdateTaskStatus = async (task: WorkspaceTask, nextStatus: WorkspaceTaskStatus) => {
    setBusyTaskId(task.id);
    try {
      const res = await fetch(`/api/workspace/tasks/${task.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ status: nextStatus }),
      });
      const parsed = await safeReadJsonResponse<{ task?: WorkspaceTask; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.task) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Could not update task.');
        return;
      }
      await loadWorkspace();
      onToast('info', `Task "${task.title}" moved to ${nextStatus.replace('_', ' ')}.`);
    } catch {
      onToast('error', 'Network error updating task.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteTask = async (task: WorkspaceTask) => {
    setBusyTaskId(task.id);
    try {
      const res = await fetch(`/api/workspace/tasks/${task.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildHeaders(false),
      });
      const parsed = await safeReadJsonResponse<{ ok?: boolean; error?: string }>(res);
      if (!parsed.ok) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Could not delete task.');
        return;
      }
      await loadWorkspace();
      onToast('info', `Removed task "${task.title}".`);
    } catch {
      onToast('error', 'Network error deleting task.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      onToast('error', 'Please enter a task title.');
      return;
    }
    let normalizedDueAt: string | undefined;
    if (formDueAt) {
      const parsedDue = new Date(formDueAt);
      if (Number.isNaN(parsedDue.getTime())) {
        onToast('error', 'Please enter a valid due date and time.');
        return;
      }
      normalizedDueAt = parsedDue.toISOString();
    }
    setSubmitting(true);
    try {
      const status: WorkspaceTaskStatus = formPriority === 'urgent' ? 'urgent' : 'todo';
      const res = await fetch('/api/workspace/tasks', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({
          title: formTitle.trim(),
          description: formDescription.trim() || undefined,
          department: formDepartment,
          priority: formPriority,
          status,
          assigneeId: formAssigneeId || undefined,
          branch: formBranch,
          dueAt: normalizedDueAt,
        }),
      });
      const parsed = await safeReadJsonResponse<{ task?: WorkspaceTask; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.task) {
        onToast('error', parsed.data?.error || parsed.errorText || 'Failed to create task.');
        return;
      }
      setFormTitle('');
      setFormDescription('');
      setFormPriority('medium');
      setFormAssigneeId('');
      setFormDueAt('');
      setCreatorOpen(false);
      await loadWorkspace();
      onToast('info', `Task "${parsed.data.task.title}" created.`);
    } catch {
      onToast('error', 'Network error creating task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24 text-charcoal">
      {/* Sticky Workspace Header */}
      <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-charcoal" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-strong">
                  {language === 'en' ? 'Workspace Hub' : 'የስራ ማዕከል'}
                </span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-charcoal sm:text-xl">
                {language === 'en' ? 'Team Tasks & Audit Feed' : 'የቡድን ተግባራት እና መዝገብ'}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Toggle task search"
                className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                  searchOpen
                    ? 'border-accent-strong bg-accent-soft text-accent-strong'
                    : 'border-[#E5E7EB] bg-white text-charcoal'
                }`}
              >
                <Search className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                disabled={loading}
                aria-label="Refresh workspace"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-charcoal disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setCreatorOpen(true)}
                className="hidden min-h-[44px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong sm:inline-flex"
              >
                <Plus className="h-4 w-4" />
                <span>{language === 'en' ? 'New Task' : 'አዲስ ተግባር'}</span>
              </button>
            </div>
          </div>

          {searchOpen && (
            <div className="mt-2.5 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, assignees, or departments…"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background py-2 pr-9 pl-9 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#71717A]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Horizontal Department Filter Strip */}
          <div className="scrollbar-none -mx-4 mt-3 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
            {(['All', ...STAFF_DEPARTMENTS] as const).map((dept) => {
              const active = deptFilter === dept;
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setDeptFilter(dept)}
                  className={`min-h-[36px] shrink-0 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-charcoal bg-charcoal text-white'
                      : 'border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
                  }`}
                >
                  {dept}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 pt-4 sm:px-6">
        {/* Segmented Task Board Selector */}
        <section aria-label="Task segments" className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-1.5 shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none sm:grid sm:grid-cols-4">
            {(
              [
                { id: 'all', label: 'All', count: segmentCounts.all },
                { id: 'urgent', label: 'Urgent', count: segmentCounts.urgent },
                { id: 'in_progress', label: 'In Progress', count: segmentCounts.inProgress },
                { id: 'completed', label: 'Completed', count: segmentCounts.completed },
              ] as const
            ).map((tab) => {
              const active = segment === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSegment(tab.id)}
                  className={`flex min-h-[44px] shrink-0 whitespace-nowrap flex-col items-center justify-center rounded-xl px-2 py-1.5 text-center transition-colors sm:flex-row sm:gap-1.5 ${
                    active
                      ? 'bg-charcoal text-white'
                      : 'text-[#52525B] hover:bg-background hover:text-charcoal'
                  }`}
                >
                  <span className="text-[11px] font-bold whitespace-nowrap shrink-0 sm:text-xs">{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-charcoal text-white'
                        : tab.id === 'urgent' && tab.count > 0
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'bg-[#F4F4F5] text-[#52525B]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main Split Layout: Task Board + Chronological Audit Feed */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Task Board List */}
          <section className="space-y-3 lg:col-span-7">
            {loading && tasks.length === 0 ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-white py-12 text-xs text-[#71717A]">
                <Loader2 className="h-4 w-4 animate-spin text-accent-strong" />
                <span>Loading workspace tasks…</span>
              </div>
            ) : visibleTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white px-5 py-10 text-center">
                <Layers className="mx-auto h-7 w-7 text-[#A1A1AA]" />
                <p className="mt-2 text-sm font-bold text-charcoal">No tasks in this view</p>
                <p className="mt-1 text-xs text-[#71717A]">
                  Tap the + button to assign a shift task, restock run, or transfer check.
                </p>
                <button
                  type="button"
                  onClick={() => setCreatorOpen(true)}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create First Task</span>
                </button>
              </div>
            ) : (
              visibleTasks.map((task) => {
                const assignee = task.assigneeId ? teamMap.get(task.assigneeId) : undefined;
                const online = isRecentlyOnline(assignee?.lastSeenAt, assignee?.active ?? true);
                const overdue =
                  task.status !== 'completed' &&
                  Boolean(task.dueAt) &&
                  new Date(task.dueAt as string).getTime() < Date.now();
                const isBusy = busyTaskId === task.id;
                const canDelete = isOwner || task.createdById === currentUser.id;

                return (
                  <article
                    key={task.id}
                    className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(36,36,44,0.04)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {/* Assignee Avatar + Online Dot */}
                        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-charcoal text-xs font-bold text-white">
                          {getInitials(task.assigneeName || assignee?.name || task.createdByName)}
                          {assignee && (
                            <span
                              title={online ? 'Online recently' : 'Offline'}
                              className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white ${
                                online ? 'bg-[#16A34A]' : 'bg-[#A1A1AA]'
                              }`}
                            />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-strong">
                              {task.department}
                            </span>
                            {task.branch && task.branch !== 'All' && (
                              <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-semibold text-[#52525B]">
                                {task.branch}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                PRIORITY_STYLE[task.priority]
                              }`}
                            >
                              {task.priority}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                                STATUS_STYLE[task.status]
                              }`}
                            >
                              {task.status.replace('_', ' ')}
                            </span>
                          </div>
                          <h3
                            className={`mt-1.5 text-sm font-bold ${
                              task.status === 'completed'
                                ? 'text-[#71717A] line-through'
                                : 'text-charcoal'
                            }`}
                          >
                            {task.title}
                          </h3>
                          {task.description && (
                            <p className="mt-1 text-xs text-[#52525B]">{task.description}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Meta row: Assignee + Due Time */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 text-[11px] text-[#71717A]">
                      <span className="inline-flex items-center gap-1 font-medium text-charcoal">
                        <UserCheck className="h-3.5 w-3.5 text-accent-strong" />
                        <span>{task.assigneeName || 'Unassigned'}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                          overdue ? 'font-bold text-[#DC2626]' : 'text-[#71717A]'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>{formatShortTime(task.dueAt)}</span>
                      </span>
                    </div>

                    {/* Touch-friendly Action Strip */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {task.status !== 'completed' ? (
                        <>
                          {task.status !== 'in_progress' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUpdateTaskStatus(task, 'in_progress')}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                            >
                              <Play className="h-3.5 w-3.5 text-accent-strong" />
                              <span>Start</span>
                            </button>
                          )}
                          {task.status !== 'urgent' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUpdateTaskStatus(task, 'urgent')}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] disabled:opacity-50"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>Urgent</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateTaskStatus(task, 'completed')}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-charcoal px-3 text-xs font-semibold text-white hover:bg-success disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Complete</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUpdateTaskStatus(task, 'in_progress')}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reopen</span>
                        </button>
                      )}
                      {canDelete && (confirmDeleteTaskId === task.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button type="button" disabled={isBusy} onClick={() => { setConfirmDeleteTaskId(null); void handleDeleteTask(task); }} className="inline-flex h-10 items-center justify-center rounded-xl bg-[#DC2626] px-2.5 text-[11px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50">Confirm</button>
                          <button type="button" disabled={isBusy} onClick={() => setConfirmDeleteTaskId(null)} className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-2 text-[11px] font-semibold text-[#52525B]">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" disabled={isBusy} onClick={() => setConfirmDeleteTaskId(task.id)} aria-label={'Delete task ' + task.title} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                      ))}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* Chronological Staff Activity & Audit Feed */}
          <section className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
              <button
                type="button"
                onClick={() => setAuditOpen((v) => !v)}
                className="flex min-h-[54px] w-full items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3 text-left"
              >
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-accent-strong" />
                  <div>
                    <h2 className="text-sm font-bold text-charcoal">
                      Staff Activity & Audit Feed
                    </h2>
                    <p className="text-[11px] text-[#71717A] tabular-nums">
                      {chronologicalFeed.length} chronological events
                    </p>
                  </div>
                </div>
                {auditOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#71717A]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#71717A]" />
                )}
              </button>

              {auditOpen && (
                <div className="max-h-[620px] divide-y divide-[#E5E7EB] overflow-y-auto">
                  {chronologicalFeed.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[#71717A]">
                      No workspace activity recorded yet.
                    </p>
                  ) : (
                    chronologicalFeed.map((item) => (
                      <div key={item.id} className="flex items-start gap-3 px-4 py-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F4F4F5] text-[11px] font-bold text-charcoal">
                          {getInitials(item.actorName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="truncate text-xs font-bold text-charcoal">
                              {item.actorName}
                            </span>
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-strong">
                              {item.department}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-charcoal">{item.action}</p>
                          {item.detail && (
                            <p className="mt-0.5 text-[11px] text-[#71717A]">{item.detail}</p>
                          )}
                          <p className="mt-1 font-mono text-[10px] text-[#A1A1AA] tabular-nums">
                            {new Date(item.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Floating + Action Button (Mobile-First, cleared above Admin bottom nav) */}
      <button
        type="button"
        onClick={() => setCreatorOpen(true)}
        aria-label="Create workspace task"
        className="fixed right-5 bottom-20 z-40 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-charcoal text-white shadow-xl transition-transform hover:scale-105 hover:bg-accent-strong active:scale-95 sm:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Bottom-Sheet Task Creator */}
      {creatorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setCreatorOpen(false)}
        >
          <form
            onSubmit={handleCreateTask}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl sm:rounded-2xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#E5E7EB] sm:hidden" />
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-charcoal">Create Shift Task</h3>
                <p className="text-xs text-[#71717A]">Assign work across Belika departments</p>
              </div>
              <button
                type="button"
                onClick={() => setCreatorOpen(false)}
                aria-label="Close task creator"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#52525B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-charcoal">Task Title</label>
                <input
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g., Restock Kemis M/L or verify BOA slip"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-charcoal">
                  Notes / Instructions
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Optional checklist or branch floor detail…"
                  className="w-full rounded-xl border border-[#E5E7EB] bg-background p-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">Department</label>
                  <select
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value as StaffDepartment)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                  >
                    {STAFF_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as WorkspaceTaskPriority)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">Assignee</label>
                  <select
                    value={formAssigneeId}
                    onChange={(e) => setFormAssigneeId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {team
                      .filter((m) => m.active)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.department})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-charcoal">Shop Branch</label>
                  <select
                    value={formBranch}
                    disabled={isBranchScoped}
                    onChange={(e) => setFormBranch(e.target.value as Department)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none disabled:opacity-60"
                  >
                    <option value="All">All Shops</option>
                    <option value="Women">Belika Women</option>
                    <option value="Men">Belika Man</option>
                    <option value="Kids">Belika Kids</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-charcoal">
                  <CalendarClock className="h-3.5 w-3.5 text-accent-strong" />
                  <span>Due Time (optional)</span>
                </label>
                <input
                  type="datetime-local"
                  value={formDueAt}
                  onChange={(e) => setFormDueAt(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2 border-t border-[#E5E7EB] p-4">
              <button
                type="button"
                onClick={() => setCreatorOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#E5E7EB] px-4 text-xs font-semibold text-[#52525B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Publish Task</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
