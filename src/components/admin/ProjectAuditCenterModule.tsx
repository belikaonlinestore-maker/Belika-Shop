import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Layers,
  ShieldAlert,
  Smartphone,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { AuthUser, Language } from '../../data/belikaCatalog';
import type {
  BelikaAuditReportData,
  FeatureImplementationStatus,
} from '../../../shared/belikaAuditReport';

export interface ProjectAuditCenterModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  onToast: (type: 'info' | 'error', text: string) => void;
  onBackToStore?: () => void;
}

type AuditSectionTab =
  | 'scorecard'
  | 'inventory'
  | 'gaps'
  | 'customer'
  | 'parity'
  | 'technical'
  | 'discovered'
  | 'roadmap'
  | 'testing';

export function ProjectAuditCenterModule({
  language,
  currentUser,
  authToken,
  onToast,
  onBackToStore,
}: ProjectAuditCenterModuleProps) {
  const isOwner = currentUser.role === 'owner';
  const [report, setReport] = useState<BelikaAuditReportData | null>(null);
  const [loadingReport, setLoadingReport] = useState<boolean>(isOwner);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [section, setSection] = useState<AuditSectionTab>('scorecard');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | FeatureImplementationStatus>('all');
  const [expandedPhases, setExpandedPhases] = useState<Record<number, boolean>>({ 1: true, 2: true });
  const [downloadingFormat, setDownloadingFormat] = useState<'md' | 'pdf' | null>(null);

  const loadAuditReport = useCallback(async () => {
    if (!isOwner) return;
    setLoadingReport(true);
    setLoadError(null);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/audit-report', {
        credentials: 'include',
        cache: 'no-store',
        headers,
      });
      if (res.status === 401 || res.status === 403) {
        setLoadError('Owner Admin authentication is required to view the audit report.');
        setReport(null);
        return;
      }
      if (!res.ok) {
        setLoadError(`Could not load audit report (HTTP ${res.status}).`);
        return;
      }
      const data = (await res.json()) as { report?: BelikaAuditReportData };
      if (data?.report) {
        setReport(data.report);
      } else {
        setLoadError('Audit report payload was empty.');
      }
    } catch {
      setLoadError('Network error while loading Owner audit report.');
    } finally {
      setLoadingReport(false);
    }
  }, [authToken, isOwner]);

  useEffect(() => {
    void loadAuditReport();
  }, [loadAuditReport]);

  // Strict Owner-only guard: never render audit report to non-owners
  if (!isOwner) {
    return null;
  }

  if (loadingReport && !report) {
    return (
      <div className="rounded-2xl border border-border bg-white p-8 text-center shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
        <p className="text-sm font-semibold text-charcoal">
          {language === 'en' ? 'Loading Owner Audit Report…' : 'የባለቤት ኦዲት ሪፖርት በመጫን ላይ…'}
        </p>
        <p className="mt-1 text-xs text-[#71717A]">
          {language === 'en'
            ? 'Fetched directly from the authenticated Owner API.'
            : 'ከተረጋገጠው የባለቤት API በቀጥታ ይመጣል።'}
        </p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="rounded-2xl border border-accent-border bg-white p-8 text-center shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
        <ShieldAlert className="mx-auto h-8 w-8 text-accent-strong" />
        <p className="mt-3 text-sm font-semibold text-charcoal">
          {loadError || 'Audit report unavailable.'}
        </p>
        <button
          type="button"
          onClick={() => void loadAuditReport()}
          className="mt-4 min-h-[40px] rounded-[2px] bg-charcoal px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-strong"
        >
          {language === 'en' ? 'Retry' : 'እንደገና ሞክር'}
        </button>
      </div>
    );
  }

  const togglePhase = (phaseNumber: number) => {
    setExpandedPhases((prev) => ({ ...prev, [phaseNumber]: !prev[phaseNumber] }));
  };

  const triggerDownload = async (format: 'md' | 'pdf') => {
    setDownloadingFormat(format);
    const filename =
      format === 'md'
        ? 'belika-project-audit-upgrade-report.md'
        : 'belika-project-audit-upgrade-report.pdf';
    const endpoint =
      format === 'md' ? '/api/admin/audit-report.md' : '/api/admin/audit-report.pdf';

    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch(endpoint, {
        credentials: 'include',
        cache: 'no-store',
        headers,
      });

      if (res.status === 401 || res.status === 403) {
        onToast('error', language === 'en' ? 'Owner Admin authentication is required to download this report.' : 'ሪፖርቱን ለማውረድ የባለቤት ማረጋገጫ ያስፈልጋል።');
        return;
      }
      if (!res.ok) {
        onToast('error', `Could not download ${filename} (HTTP ${res.status}).`);
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onToast(
        'info',
        language === 'en'
          ? `Downloaded ${filename}`
          : `${filename} በተሳካ ሁኔታ ወርዷል።`,
      );
    } catch {
      onToast(
        'error',
        language === 'en'
          ? `Network error downloading ${filename}. Please retry.`
          : `${filename} ማውረድ አልተቻለም። እባክዎ እንደገና ይሞክሩ።`,
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const severityBadgeClass = (severity: 'Critical' | 'High' | 'Medium' | 'Low') => {
    switch (severity) {
      case 'Critical':
        return 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]';
      case 'High':
        return 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]';
      case 'Medium':
        return 'border-[#FDE68A] bg-[#FEFCE8] text-[#A16207]';
      default:
        return 'border-[#E5E7EB] bg-background text-[#52525B]';
    }
  };

  const scoreToneClass = (score: number) => {
    if (score >= 78) return 'bg-[#DCFCE7] text-success';
    if (score >= 60) return 'bg-[#FFFBEB] text-[#B45309]';
    return 'bg-[#FEF2F2] text-[#DC2626]';
  };

  const statusBadgeClass = (status: FeatureImplementationStatus) => {
    switch (status) {
      case 'Fully implemented and verified':
        return 'bg-[#DCFCE7] text-success';
      case 'Partially implemented':
        return 'bg-[#FEF3C7] text-[#92400E]';
      case 'UI present but functionality incomplete':
        return 'bg-[#FFFBEB] text-[#B45309]';
      case 'Missing entirely':
        return 'bg-[#FEF2F2] text-[#DC2626]';
      default:
        return 'bg-[#F4F4F5] text-[#52525B]';
    }
  };

  const filteredInventory =
    inventoryFilter === 'all'
      ? report.featureInventory
      : report.featureInventory.filter((item) => item.status === inventoryFilter);

  const isAm = language === 'am';

  const statusLabel = (st: FeatureImplementationStatus) => {
    if (!isAm) return st;
    switch (st) {
      case 'Fully implemented and verified':
        return 'ሙሉ በሙሉ የተተገበረ እና የተረጋገጠ';
      case 'Partially implemented':
        return 'በከፊል የተተገበረ';
      case 'UI present but functionality incomplete':
        return 'ገጽታው አለ ግን ተግባሩ አልተጠናቀቀም';
      case 'Missing entirely':
        return 'ሙሉ በሙሉ የሌለ';
      default:
        return 'ከአሁኑ አካባቢ ማረጋገጥ ያልተቻለ';
    }
  };

  const navTabs: Array<{ id: AuditSectionTab; label: string; count?: number }> = [
    { id: 'scorecard', label: isAm ? 'ውጤት ሰሌዳ' : 'Scorecard', count: report.scorecard.length },
    { id: 'inventory', label: isAm ? 'የባህሪ ዝርዝር' : 'Feature Inventory', count: report.featureInventory.length },
    { id: 'gaps', label: isAm ? 'ክፍተቶች እና ማሻሻያ' : 'Missing & Gaps', count: report.missingAndGapReport.length },
    { id: 'customer', label: isAm ? 'የደንበኛ መገለጫ እቅድ' : 'Customer Profile Spec', count: report.customerProfileSpec.capabilities.length },
    { id: 'parity', label: isAm ? 'ድር እና ኤክስፖ' : 'Web vs Expo', count: report.webVsExpoComparison.rows.length },
    { id: 'technical', label: isAm ? 'ደህንነት እና ቴክኒክ' : 'Security & Tech', count: report.technicalFindings.length },
    { id: 'discovered', label: isAm ? 'ተጨማሪ እድሎች' : 'Discovered Features', count: report.discoveredFeatures.length },
    { id: 'roadmap', label: isAm ? 'የማሻሻያ ፍኖተ ካርታ' : 'Upgrade Roadmap', count: report.upgradeRoadmap.length },
    { id: 'testing', label: isAm ? 'ሙከራዎች እና ገደቦች' : 'Tests & Limits' },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-5">
      {/* Back to Store Settings navigation button */}
      {onBackToStore && (
        <div>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold text-charcoal shadow-sm transition-colors hover:border-charcoal hover:bg-background"
          >
            <ArrowLeft className="h-4 w-4 text-accent-strong" />
            <span>{language === 'en' ? 'Back to Store Settings' : 'ወደ ሱቅ ቅንብሮች ተመለስ'}</span>
          </button>
        </div>
      )}

      {/* Header Card */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(36,36,44,0.04)] sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="w-full min-w-0 lg:flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-charcoal px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                <ShieldAlert className="h-3 w-3 text-accent" />
                {language === 'en' ? 'Owner-Only Confidential' : 'ለባለቤት ብቻ የተወሰነ'}
              </span>
              <span className="rounded-full border border-[#E5E7EB] bg-background px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#52525B]">
                {report.version} · {report.auditDate}
              </span>
              <span className="rounded-full border border-accent-border bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold uppercase text-accent-strong">
                Stage: {report.maturityStage}
              </span>
            </div>
            <h1 className="mt-2 text-lg font-extrabold tracking-tight text-charcoal sm:text-2xl">
              {report.reportTitle}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] sm:text-sm">
              {report.executiveSummary}
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between lg:w-auto lg:shrink-0 lg:flex-col lg:items-end">
            <div className="w-full rounded-2xl border border-[#E5E7EB] bg-background p-3 text-left sm:w-auto sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                {language === 'en' ? 'Overall Readiness Score' : 'አጠቃላይ የዝግጁነት ደረጃ'}
              </p>
              <div className="flex items-baseline gap-1 sm:justify-end">
                <p className="font-mono text-2xl font-extrabold text-charcoal tabular-nums">
                  {report.overallScore}
                </p>
                <span className="text-sm font-semibold text-[#71717A]">/100</span>
              </div>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap">
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => void triggerDownload('md')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-charcoal transition-colors hover:border-charcoal disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-accent-strong" />
                <span>{downloadingFormat === 'md' ? (language === 'en' ? 'Preparing…' : 'በማዘጋጀት ላይ…') : language === 'en' ? 'Download .md' : '.md አውርድ'}</span>
              </button>
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => void triggerDownload('pdf')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-charcoal px-3.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{downloadingFormat === 'pdf' ? (language === 'en' ? 'Building PDF…' : 'PDF በመገንባት ላይ…') : language === 'en' ? 'Download .pdf' : '.pdf አውርድ'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="scrollbar-none -mx-1 mt-5 flex gap-1.5 overflow-x-auto border-t border-[#E5E7EB] px-1 pt-3.5 sm:flex-wrap sm:overflow-visible">
          {navTabs.map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-charcoal text-white'
                    : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:border-charcoal hover:text-charcoal'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E5E7EB] text-charcoal'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. Scorecard */}
      {section === 'scorecard' && (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {report.scorecard.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(36,36,44,0.03)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-charcoal">{item.category}</h2>
                  <span className="mt-1 inline-block rounded-full border border-[#E5E7EB] bg-background px-2 py-0.5 text-[10px] font-semibold text-[#52525B]">
                    {item.status}
                  </span>
                </div>
                <span
                  className={`rounded-xl px-2.5 py-1 font-mono text-sm font-extrabold tabular-nums ${scoreToneClass(
                    item.score,
                  )}`}
                >
                  {item.score}/100
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F4F4F5]">
                <div
                  className="h-full rounded-full bg-charcoal"
                  style={{ width: `${item.score}%` }}
                />
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#52525B]">{item.evidence}</p>
              {item.unverifiedNotes && (
                <p className="mt-2 rounded-lg border border-[#FDE68A] bg-[#FEFCE8] px-2.5 py-1.5 text-[11px] text-[#854D0E]">
                  <strong>Unverified scope:</strong> {item.unverifiedNotes}
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {/* 2. Feature Inventory */}
      {section === 'inventory' && (
        <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <h2 className="text-sm font-bold text-charcoal">
              {isAm ? 'ሙሉ የነባር ባህሪያት ዝርዝር' : 'Complete Existing Feature Inventory'}
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  'all',
                  'Fully implemented and verified',
                  'Partially implemented',
                  'UI present but functionality incomplete',
                  'Missing entirely',
                  'Not verifiable from available code/environment',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setInventoryFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    inventoryFilter === st
                      ? 'bg-charcoal text-white'
                      : 'border border-[#E5E7EB] bg-background text-[#52525B]'
                  }`}
                >
                  {st === 'all' ? (isAm ? 'ሁሉም' : 'All') : statusLabel(st)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredInventory.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#E5E7EB] bg-background p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusBadgeClass(
                        item.status,
                      )}`}
                    >
                      {item.status}
                    </span>
                    <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10px] font-semibold text-charcoal">
                      {item.area}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] font-semibold text-[#71717A]">
                    {item.platforms}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-bold text-charcoal">{item.feature}</p>
                <p className="mt-1 font-mono text-[11px] text-[#52525B]">
                  Evidence: {item.evidence}
                </p>
                {item.gapNote && (
                  <p className="mt-1 text-[11px] font-medium text-accent-strong">
                    Note: {item.gapNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Missing & Gap Report */}
      {section === 'gaps' && (
        <section className="space-y-3">
          {report.missingAndGapReport.map((gap) => (
            <div
              key={gap.id}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(36,36,44,0.03)]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(
                    gap.severity,
                  )}`}
                >
                  {gap.severity}
                </span>
                <span className="text-xs font-semibold text-[#71717A]">{gap.domain}</span>
              </div>
              <h2 className="mt-2 text-sm font-bold text-charcoal">{gap.title}</h2>
              <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
                <div className="rounded-xl border border-[#E5E7EB] bg-background p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                    Observed State
                  </p>
                  <p className="mt-1 leading-relaxed text-[#52525B]">{gap.currentState}</p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-background p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                    Business / Risk Impact
                  </p>
                  <p className="mt-1 leading-relaxed text-[#52525B]">{gap.impact}</p>
                </div>
                <div className="rounded-xl border border-accent-border bg-accent-soft p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-accent-strong">
                    Recommended Fix
                  </p>
                  <p className="mt-1 leading-relaxed text-charcoal">{gap.recommendedFix}</p>
                </div>
              </div>
              <p className="mt-2.5 font-mono text-[11px] text-[#71717A]">
                Affected files: {gap.files.join(', ')}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* 4. Customer Profile Specification */}
      {section === 'customer' && (
        <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-start gap-3 border-b border-[#E5E7EB] pb-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
              <UserCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-charcoal">
                {isAm ? 'የደንበኛ መገለጫ ሙሉነት እና የልቀት ክፍፍል' : 'Customer Profile Completeness & Release Split'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                {report.customerProfileSpec.summary}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {report.customerProfileSpec.capabilities.map((cap, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#E5E7EB] bg-background p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-charcoal sm:text-sm">
                    {cap.capability}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-charcoal px-2.5 py-0.5 text-[10px] font-bold text-white">
                      {cap.releaseTarget}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(
                        cap.currentState,
                      )}`}
                    >
                      {cap.currentState}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">
                  {cap.specification}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#71717A]">
                  <span>
                    Value: <strong className="text-charcoal">{cap.businessValue}</strong>
                  </span>
                  <span>
                    Cost: <strong className="text-charcoal">{cap.implementationCost}</strong>
                  </span>
                  <span>Dependencies: {cap.dependencies}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. Web vs Expo Comparison */}
      {section === 'parity' && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                <Smartphone className="h-4 w-4" />
              </div>
              <div className="space-y-2 text-xs leading-relaxed text-[#52525B]">
                <h2 className="text-sm font-bold text-charcoal">
                  {isAm ? 'የድር እና ኤክስፖ ንጽጽር እና ዘላቂ አርክቴክቸር' : 'Web vs Expo Comparison & Maintainable Architecture'}
                </h2>
                <p>{report.webVsExpoComparison.summary}</p>
                <p>
                  <strong className="text-charcoal">Shared Logic Reality: </strong>
                  {report.webVsExpoComparison.sharedLogicAnalysis}
                </p>
                <p className="rounded-xl border border-accent-border bg-accent-soft p-3 text-charcoal">
                  <strong>Recommended Cross-Platform Architecture: </strong>
                  {report.webVsExpoComparison.architectureRecommendation}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {report.webVsExpoComparison.rows.map((row) => (
              <div
                key={row.area}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-charcoal sm:text-sm">{row.area}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      row.parityStatus === 'Matched'
                        ? 'bg-[#DCFCE7] text-success'
                        : row.parityStatus === 'Expo Ahead'
                          ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                          : 'bg-accent-soft text-accent-strong'
                    }`}
                  >
                    {row.parityStatus}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 text-xs md:grid-cols-3">
                  <div className="rounded-xl border border-[#E5E7EB] bg-background p-2.5">
                    <p className="text-[10px] font-bold uppercase text-[#71717A]">Web</p>
                    <p className="mt-1 text-[#52525B]">{row.webState}</p>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-background p-2.5">
                    <p className="text-[10px] font-bold uppercase text-[#71717A]">Expo Mobile</p>
                    <p className="mt-1 text-[#52525B]">{row.expoState}</p>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-background p-2.5">
                    <p className="text-[10px] font-bold uppercase text-[#71717A]">Recommendation</p>
                    <p className="mt-1 text-charcoal">{row.recommendation}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. Technical, Security & Performance Findings */}
      {section === 'technical' && (
        <section className="space-y-3">
          {report.technicalFindings.map((tf) => (
            <div
              key={tf.id}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(
                    tf.severity,
                  )}`}
                >
                  {tf.severity}
                </span>
                <span className="rounded-full border border-[#E5E7EB] bg-background px-2.5 py-0.5 text-[10px] font-semibold text-[#52525B]">
                  {tf.category}
                </span>
                <span className="font-mono text-[11px] text-[#71717A]">{tf.location}</span>
              </div>
              <h2 className="mt-2 text-sm font-bold text-charcoal">{tf.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">
                <strong className="text-charcoal">Root Cause:</strong> {tf.rootCause}
              </p>
              <p className="mt-1.5 rounded-xl border border-[#E5E7EB] bg-background p-3 text-xs leading-relaxed text-charcoal">
                <strong>Remediation:</strong> {tf.remediation}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* 7. Discovered Additional Features */}
      {section === 'discovered' && (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {report.discoveredFeatures.map((df) => (
            <div
              key={df.id}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold uppercase text-accent-strong">
                  <Sparkles className="h-3 w-3" />
                  {df.tier}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(
                    df.priority,
                  )}`}
                >
                  Priority: {df.priority}
                </span>
              </div>
              <h2 className="mt-2 text-sm font-bold text-charcoal">{df.title}</h2>
              <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
                <strong className="text-charcoal">Problem Solved:</strong> {df.problemSolved}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">
                <strong className="text-charcoal">Why BELIKA Needs It:</strong> {df.whyBelikaNeedsIt}
              </p>
              <p className="mt-2 font-mono text-[11px] text-[#71717A]">
                Dependencies: {df.dependencies}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* 8. Master Phased Upgrade Roadmap */}
      {section === 'roadmap' && (
        <section className="space-y-3">
          {report.upgradeRoadmap.map((phase) => {
            const expanded = Boolean(expandedPhases[phase.phaseNumber]);
            return (
              <div
                key={phase.phaseNumber}
                className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white"
              >
                <button
                  type="button"
                  onClick={() => togglePhase(phase.phaseNumber)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-background"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-charcoal px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        Phase {phase.phaseNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(
                          phase.priority,
                        )}`}
                      >
                        {phase.priority}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A]">
                        <Layers className="h-3 w-3" />
                        {phase.layers.join(' · ')}
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-sm font-bold text-charcoal sm:text-base">
                      {phase.title}
                    </h2>
                  </div>
                  {expanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[#71717A]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#71717A]" />
                  )}
                </button>

                {expanded && (
                  <div className="space-y-3 border-t border-[#E5E7EB] bg-background px-5 py-4 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                        Objective
                      </p>
                      <p className="mt-1 leading-relaxed text-charcoal">{phase.objective}</p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-[#E5E7EB] bg-white p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                          Problems Solved
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#52525B]">
                          {phase.problemsSolved.map((p, idx) => (
                            <li key={idx}>{p}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-xl border border-[#E5E7EB] bg-white p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                          Testable Acceptance Criteria
                        </p>
                        <ul className="mt-1.5 space-y-1 text-charcoal">
                          {phase.acceptanceCriteria.map((ac, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                              <span>{ac}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-[11px] text-[#52525B]">
                      <span>
                        <strong className="text-charcoal">Dependencies:</strong>{' '}
                        {phase.dependencies}
                      </span>
                      <span>
                        <strong className="text-charcoal">Affected Modules:</strong>{' '}
                        <span className="font-mono">{phase.affectedModules.join(', ')}</span>
                      </span>
                    </div>
                    <p className="rounded-xl border border-[#FDE68A] bg-[#FEFCE8] px-3 py-2 text-[11px] text-[#854D0E]">
                      <strong>Risks & Compatibility:</strong> {phase.risksAndCompatibility}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 9. Tests & Inspection Limitations */}
      {section === 'testing' && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
            <h2 className="text-sm font-bold text-charcoal">
              {isAm ? 'የተፈጸሙ ሙከራዎች እና የተረጋገጡ ፍተሻዎች' : 'Executed Commands & Verified Checks'}
            </h2>
            <div className="mt-3 space-y-2">
              {report.testResultsAndLimitations.verifiedCommands.map((vc, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-3 text-xs"
                >
                  <p className="font-mono font-bold text-success">{vc.command}</p>
                  <p className="mt-0.5 font-semibold text-charcoal">{vc.result}</p>
                  <p className="mt-0.5 text-[#52525B]">{vc.scope}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#B45309]" />
              <h2 className="text-sm font-bold text-charcoal">
                {isAm ? 'ከአሁኑ አካባቢ ማረጋገጥ ያልተቻሉ' : 'Not Verifiable From Available Environment'}
              </h2>
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#52525B]">
              {report.testResultsAndLimitations.unverifiableAreas.map((area, idx) => (
                <li key={idx}>{area}</li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
