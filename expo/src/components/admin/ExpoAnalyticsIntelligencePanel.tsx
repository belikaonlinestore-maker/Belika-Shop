import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { BranchDepartment, Department, Language } from '../../domain';
import { proxyFetch, safeFetchJson } from '../../proxyApi';

type AnalyticsOverviewResponse = {
  generatedAt: string;
  branchFilter: Department;
  summary: {
    grossRevenueEtb: number;
    onlineRevenueEtb: number;
    posRevenueEtb: number;
    estimatedCogsEtb: number;
    grossProfitEtb: number;
    profitMarginPct: number;
    totalDiscountsEtb: number;
    totalDeliveryFeesEtb: number;
    unitsSold: number;
    completedOrdersCount: number;
    activeOrdersCount: number;
    cancelledOrdersCount: number;
    avgOrderValueEtb: number;
    openReturns: number;
    refundedReturns: number;
    exactCostItemsCount: number;
    estimatedCostItemsCount: number;
    usesEstimatedMarginFallback: boolean;
  };
  retention: {
    registeredCustomers: number;
    totalBuyers: number;
    repeatBuyers: number;
    retained30d: number;
    repeatPurchaseRatePct: number;
    avgCustomerLtvEtb: number;
  };
  dailyTrend: Array<{
    date: string;
    onlineEtb: number;
    posEtb: number;
    totalEtb: number;
    orders: number;
  }>;
  topCategories: Array<{
    category: string;
    department: string;
    revenueEtb: number;
    profitEtb: number;
    units: number;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    department: string;
    category: string;
    revenueEtb: number;
    profitEtb: number;
    units: number;
    stockLeft: number;
  }>;
  branchComparison: Array<{
    branch: BranchDepartment;
    revenueEtb: number;
    monthRevenueEtb: number;
    profitEtb: number;
    ordersCount: number;
    posSalesCount: number;
    units: number;
    monthlyTargetEtb: number;
    targetProgressPct: number;
    activeProducts: number;
    lowStockVariants: number;
  }>;
  couponPerformance: Array<{
    code: string;
    label: string;
    source: string;
    branch: string;
    active: boolean;
    uses: number;
    discountEtb: number;
    revenueEtb: number;
  }>;
};

type BranchTargetDraft = {
  monthlyTargetEtb: string;
  tagline: string;
  taglineAm: string;
  featuredCategory: string;
};

type InventoryCountsSummary = {
  totalVariants: number;
  outOfStock: number;
  critical: number;
  low: number;
  slowMovers: number;
  healthy: number;
};

type Props = {
  apiBaseUrl: string;
  authToken: string;
  language: Language;
  isOwner: boolean;
  staffBranch: Department;
  onJumpToStockIntel?: () => void;
  onNotify?: (msg: string, tone?: 'info' | 'error') => void;
};

const PALETTE = {
  charcoal: '#24242C',
  orangeStrong: '#D9741F',
  bg: '#FAF8F5',
  card: '#FFFFFF',
  border: '#ECE8E2',
  success: '#1F7A4D',
  plum: '#D9741F',
  muted: '#6B6661',
  danger: '#B91C1C',
};

const BRANCHES: BranchDepartment[] = ['Women', 'Men', 'Kids'];

export default function ExpoAnalyticsIntelligencePanel({
  apiBaseUrl,
  authToken,
  language,
  isOwner,
  staffBranch,
  onJumpToStockIntel,
  onNotify,
}: Props) {
  const isEn = language === 'en';
  const [branchFilter, setBranchFilter] = useState<Department>(
    !isOwner && staffBranch !== 'All' ? staffBranch : 'All',
  );
  const [overview, setOverview] = useState<AnalyticsOverviewResponse | null>(null);
  const [stockCounts, setStockCounts] = useState<InventoryCountsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showTargetsEditor, setShowTargetsEditor] = useState(false);
  const [savingTargets, setSavingTargets] = useState(false);
  const [targetDrafts, setTargetDrafts] = useState<Record<BranchDepartment, BranchTargetDraft>>({
    Women: { monthlyTargetEtb: '250000', tagline: '', taglineAm: '', featuredCategory: '' },
    Men: { monthlyTargetEtb: '250000', tagline: '', taglineAm: '', featuredCategory: '' },
    Kids: { monthlyTargetEtb: '250000', tagline: '', taglineAm: '', featuredCategory: '' },
  });

  const loadAnalytics = useCallback(async () => {
    if (!apiBaseUrl || !authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = { Authorization: `Bearer ${authToken}` };
      const [ov, tgtRes, intelRes] = await Promise.all([
        safeFetchJson<AnalyticsOverviewResponse>(
          `${apiBaseUrl}/api/admin/analytics/overview?branch=${encodeURIComponent(branchFilter)}`,
          { headers },
        ),
        safeFetchJson<{
          targets?: Record<
            string,
            { monthlyTargetEtb?: number; tagline?: string; taglineAm?: string; featuredCategory?: string }
          >;
        }>(`${apiBaseUrl}/api/admin/branch-targets`, { headers }).catch(() => ({ targets: undefined })),
        safeFetchJson<{ counts?: InventoryCountsSummary }>(
          `${apiBaseUrl}/api/admin/inventory/intelligence`,
          { headers },
        ).catch(() => ({ counts: undefined })),
      ]);
      setOverview(ov);
      if (intelRes?.counts) setStockCounts(intelRes.counts);
      if (tgtRes?.targets) {
        setTargetDrafts((prev) => {
          const next = { ...prev };
          for (const b of BRANCHES) {
            const row = tgtRes.targets?.[b];
            if (!row) continue;
            next[b] = {
              monthlyTargetEtb: String(row.monthlyTargetEtb ?? 250000),
              tagline: row.tagline ?? '',
              taglineAm: row.taglineAm ?? '',
              featuredCategory: row.featuredCategory ?? '',
            };
          }
          return next;
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, authToken, branchFilter]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleExportCsv = async () => {
    if (!apiBaseUrl || !authToken || exportingCsv) return;
    setExportingCsv(true);
    try {
      const res = await proxyFetch(
        `${apiBaseUrl}/api/admin/analytics/financial-report.csv?branch=${encodeURIComponent(branchFilter)}`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        },
      );
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || `Export failed (HTTP ${res.status})`);
      }
      const csvText = await res.text();
      await Share.share({
        title: `Belika Financial Report (${branchFilter})`,
        message: csvText,
      });
      onNotify?.(isEn ? 'Financial CSV report ready to share.' : 'የፋይናንስ CSV ሪፖርት ተዘጋጅቷል።', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not export CSV report.';
      onNotify?.(msg, 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleSaveTargets = async () => {
    if (!isOwner || savingTargets) return;
    setSavingTargets(true);
    try {
      const payloadTargets: Record<
        BranchDepartment,
        { monthlyTargetEtb: number; tagline: string; taglineAm: string; featuredCategory: string }
      > = {
        Women: {
          monthlyTargetEtb: Math.max(0, Number(targetDrafts.Women.monthlyTargetEtb) || 0),
          tagline: targetDrafts.Women.tagline.trim(),
          taglineAm: targetDrafts.Women.taglineAm.trim(),
          featuredCategory: targetDrafts.Women.featuredCategory.trim(),
        },
        Men: {
          monthlyTargetEtb: Math.max(0, Number(targetDrafts.Men.monthlyTargetEtb) || 0),
          tagline: targetDrafts.Men.tagline.trim(),
          taglineAm: targetDrafts.Men.taglineAm.trim(),
          featuredCategory: targetDrafts.Men.featuredCategory.trim(),
        },
        Kids: {
          monthlyTargetEtb: Math.max(0, Number(targetDrafts.Kids.monthlyTargetEtb) || 0),
          tagline: targetDrafts.Kids.tagline.trim(),
          taglineAm: targetDrafts.Kids.taglineAm.trim(),
          featuredCategory: targetDrafts.Kids.featuredCategory.trim(),
        },
      };
      await safeFetchJson(`${apiBaseUrl}/api/admin/branch-targets`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ targets: payloadTargets }),
      });
      onNotify?.(
        isEn ? 'Branch monthly sales targets updated.' : 'የቅርንጫፍ ወርሃዊ ግቦች ተዘምነዋል።',
        'info',
      );
      setShowTargetsEditor(false);
      await loadAnalytics();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update branch targets.', 'error');
    } finally {
      setSavingTargets(false);
    }
  };

  const maxDailyRev = overview
    ? Math.max(1, ...overview.dailyTrend.map((d) => d.totalEtb))
    : 1;

  return (
    <View style={{ gap: 12 }}>
      {/* Header & Branch Filter */}
      <View
        style={{
          backgroundColor: PALETTE.card,
          borderWidth: 1,
          borderColor: PALETTE.border,
          borderRadius: 12,
          padding: 13,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: PALETTE.charcoal }}>
              {isEn ? 'Executive Analytics & Targets' : 'የንግድ ትንተና እና ግቦች'}
            </Text>
            <Text style={{ fontSize: 11, color: PALETTE.muted, marginTop: 2 }}>
              {isEn
                ? 'Revenue, margin, 14-day trend, branch goals & CSV export'
                : 'ገቢ፣ ትርፍ፣ የ14 ቀን ሽያጭ፣ የቅርንጫፍ ግቦች እና CSV'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => void loadAnalytics()}
            disabled={loading}
            style={{
              backgroundColor: PALETTE.bg,
              borderWidth: 1,
              borderColor: PALETTE.border,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 7,
            }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: PALETTE.charcoal }}>
              {loading ? '…' : isEn ? 'Refresh' : 'አድስ'}
            </Text>
          </TouchableOpacity>
        </View>

        {isOwner && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => {
              const active = branchFilter === dep;
              return (
                <TouchableOpacity
                  key={`ana-br-${dep}`}
                  onPress={() => setBranchFilter(dep)}
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: active ? PALETTE.charcoal : PALETTE.border,
                    backgroundColor: active ? PALETTE.charcoal : PALETTE.bg,
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? '#FFFFFF' : PALETTE.charcoal }}>
                    {dep}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            onPress={() => void handleExportCsv()}
            disabled={exportingCsv}
            style={{
              flex: 1,
              backgroundColor: PALETTE.plum,
              borderRadius: 8,
              paddingVertical: 9,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
              {exportingCsv
                ? isEn
                  ? 'Preparing CSV…'
                  : 'CSV በማዘጋጀት ላይ…'
                : isEn
                  ? 'Export Financial CSV'
                  : 'የፋይናንስ CSV ላክ'}
            </Text>
          </TouchableOpacity>
          {onJumpToStockIntel && (
            <TouchableOpacity
              onPress={onJumpToStockIntel}
              style={{
                flex: 1,
                backgroundColor: PALETTE.bg,
                borderWidth: 1,
                borderColor: PALETTE.orangeStrong,
                borderRadius: 8,
                paddingVertical: 9,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: PALETTE.orangeStrong, fontSize: 12, fontWeight: '800' }}>
                {stockCounts
                  ? isEn
                    ? `Restock AI (${stockCounts.outOfStock + stockCounts.critical})`
                    : `የክምችት ትንተና (${stockCounts.outOfStock + stockCounts.critical})`
                  : isEn
                    ? 'Open Restock AI'
                    : 'የክምችት ትንተና'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {errorMsg && (
        <View
          style={{
            backgroundColor: '#FEF2F2',
            borderWidth: 1,
            borderColor: '#FECACA',
            borderRadius: 10,
            padding: 12,
          }}
        >
          <Text style={{ fontSize: 12, color: PALETTE.danger }}>{errorMsg}</Text>
        </View>
      )}

      {loading && !overview && (
        <View style={{ padding: 24, alignItems: 'center' }}>
          <ActivityIndicator color={PALETTE.plum} />
        </View>
      )}

      {overview && (
        <>
          {/* Core Financial KPI Grid */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[
              {
                label: isEn ? 'Gross Revenue' : 'ጠቅላላ ገቢ',
                val: `ETB ${overview.summary.grossRevenueEtb.toLocaleString('en-US')}`,
                sub: `Onl ${overview.summary.onlineRevenueEtb.toLocaleString('en-US')} · POS ${overview.summary.posRevenueEtb.toLocaleString('en-US')}`,
                accent: PALETTE.charcoal,
              },
              {
                label: isEn ? 'Gross Profit' : 'ያልተጣራ ትርፍ',
                val: `ETB ${overview.summary.grossProfitEtb.toLocaleString('en-US')}`,
                sub: `${overview.summary.profitMarginPct}% margin · COGS ${overview.summary.estimatedCogsEtb.toLocaleString('en-US')}`,
                accent: PALETTE.success,
              },
              {
                label: isEn ? 'Avg Order Value' : 'አማካይ ትዕዛዝ',
                val: `ETB ${overview.summary.avgOrderValueEtb.toLocaleString('en-US')}`,
                sub: `${overview.summary.unitsSold} units · ${overview.summary.completedOrdersCount + overview.summary.activeOrdersCount} orders`,
                accent: PALETTE.orangeStrong,
              },
              {
                label: isEn ? 'Discounts & Returns' : 'ቅናሽ እና ተመላሽ',
                val: `ETB ${overview.summary.totalDiscountsEtb.toLocaleString('en-US')}`,
                sub: `${overview.summary.openReturns} open · ${overview.summary.refundedReturns} completed returns`,
                accent: PALETTE.plum,
              },
            ].map((kpi) => (
              <View
                key={kpi.label}
                style={{
                  width: '48.7%',
                  backgroundColor: PALETTE.card,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 10,
                  padding: 11,
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: PALETTE.muted }}>{kpi.label}</Text>
                <Text
                  numberOfLines={1}
                  style={{ fontSize: 15, fontWeight: '900', color: kpi.accent, marginTop: 4 }}
                >
                  {kpi.val}
                </Text>
                <Text style={{ fontSize: 10, color: PALETTE.muted, marginTop: 3 }}>{kpi.sub}</Text>
              </View>
            ))}
          </View>

          {overview.summary.usesEstimatedMarginFallback && (
            <View
              style={{
                backgroundColor: '#FFF7ED',
                borderWidth: 1,
                borderColor: '#FED7AA',
                borderRadius: 8,
                padding: 9,
              }}
            >
              <Text style={{ fontSize: 10.5, color: '#9A3412' }}>
                {isEn
                  ? `Cost note: ${overview.summary.exactCostItemsCount} item(s) use exact costPrice and ${overview.summary.estimatedCostItemsCount} use a 58% wholesale fallback.`
                  : `${overview.summary.exactCostItemsCount} ዕቃዎች ትክክለኛ የግዢ ዋጋ፣ ${overview.summary.estimatedCostItemsCount} ደግሞ ግምታዊ 58% ይጠቀማሉ።`}
              </Text>
            </View>
          )}

          {/* 14-Day Sales Trend Bar Chart */}
          <View
            style={{
              backgroundColor: PALETTE.card,
              borderWidth: 1,
              borderColor: PALETTE.border,
              borderRadius: 12,
              padding: 13,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
                {isEn ? '14-Day Revenue Trend' : 'የ14 ቀን የሽያጭ ሂደት'}
              </Text>
              <Text style={{ fontSize: 10.5, color: PALETTE.muted }}>
                {isEn ? 'Peak:' : 'ከፍተኛ:'} ETB {maxDailyRev.toLocaleString('en-US')}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 92, gap: 4, paddingTop: 8 }}>
              {overview.dailyTrend.map((d) => {
                const h = d.totalEtb > 0 ? Math.max(8, Math.round((d.totalEtb / maxDailyRev) * 76)) : 3;
                return (
                  <View key={d.date} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <View
                      style={{
                        width: '100%',
                        height: h,
                        borderRadius: 3,
                        backgroundColor: d.totalEtb > 0 ? PALETTE.orangeStrong : PALETTE.border,
                      }}
                    />
                    <Text style={{ fontSize: 8.5, color: PALETTE.muted, marginTop: 4 }}>
                      {d.date.slice(8)}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Branch Performance & Target Progress */}
          <View
            style={{
              backgroundColor: PALETTE.card,
              borderWidth: 1,
              borderColor: PALETTE.border,
              borderRadius: 12,
              padding: 13,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
                {isEn ? 'Branch Targets & Progress' : 'የቅርንጫፎች ግብ እና አፈጻጸም'}
              </Text>
              {isOwner && (
                <TouchableOpacity onPress={() => setShowTargetsEditor((v) => !v)}>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: PALETTE.orangeStrong }}>
                    {showTargetsEditor
                      ? isEn
                        ? 'Close Editor'
                        : 'ዝጋ'
                      : isEn
                        ? 'Edit Targets'
                        : 'ግብ አስተካክል'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {overview.branchComparison.map((bp) => (
              <View
                key={`bp-${bp.branch}`}
                style={{
                  backgroundColor: PALETTE.bg,
                  borderRadius: 9,
                  padding: 10,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  gap: 5,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: PALETTE.charcoal }}>
                    {bp.branch} {isEn ? 'Branch' : 'ቅርንጫፍ'}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.success }}>
                    {bp.targetProgressPct}% {isEn ? 'of goal' : 'ከግቡ'}
                  </Text>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: PALETTE.border, overflow: 'hidden' }}>
                  <View
                    style={{
                      width: `${Math.min(100, bp.targetProgressPct)}%`,
                      height: '100%',
                      backgroundColor: bp.targetProgressPct >= 80 ? PALETTE.success : PALETTE.orangeStrong,
                    }}
                  />
                </View>
                <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                  {isEn ? 'This month:' : 'የዚህ ወር:'} ETB {bp.monthRevenueEtb.toLocaleString('en-US')} /{' '}
                  {bp.monthlyTargetEtb.toLocaleString('en-US')} · {bp.units} units · {bp.lowStockVariants} low stock
                </Text>
              </View>
            ))}

            {isOwner && showTargetsEditor && (
              <View
                style={{
                  borderTopWidth: 1,
                  borderTopColor: PALETTE.border,
                  paddingTop: 10,
                  gap: 10,
                }}
              >
                {BRANCHES.map((b) => (
                  <View key={`edit-t-${b}`} style={{ gap: 5 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.charcoal }}>
                      {b} {isEn ? 'Monthly Goal (ETB) & Storefront Tagline' : 'ወርሃዊ ግብ (ብር) እና መግለጫ'}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        value={targetDrafts[b].monthlyTargetEtb}
                        onChangeText={(txt) =>
                          setTargetDrafts((prev) => ({
                            ...prev,
                            [b]: { ...prev[b], monthlyTargetEtb: txt },
                          }))
                        }
                        keyboardType="numeric"
                        placeholder="Target ETB"
                        placeholderTextColor={PALETTE.muted}
                        style={{
                          flex: 1,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: PALETTE.border,
                          borderRadius: 8,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          fontSize: 12.5,
                          color: PALETTE.charcoal,
                        }}
                      />
                      <TextInput
                        value={targetDrafts[b].featuredCategory}
                        onChangeText={(txt) =>
                          setTargetDrafts((prev) => ({
                            ...prev,
                            [b]: { ...prev[b], featuredCategory: txt },
                          }))
                        }
                        placeholder="Featured category"
                        placeholderTextColor={PALETTE.muted}
                        style={{
                          flex: 1,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: PALETTE.border,
                          borderRadius: 8,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          fontSize: 12.5,
                          color: PALETTE.charcoal,
                        }}
                      />
                    </View>
                    <TextInput
                      value={targetDrafts[b].tagline}
                      onChangeText={(txt) =>
                        setTargetDrafts((prev) => ({
                          ...prev,
                          [b]: { ...prev[b], tagline: txt },
                        }))
                      }
                      placeholder={`${b} English tagline (optional)`}
                      placeholderTextColor={PALETTE.muted}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: PALETTE.border,
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        fontSize: 12,
                        color: PALETTE.charcoal,
                      }}
                    />
                  </View>
                ))}
                <TouchableOpacity
                  onPress={() => void handleSaveTargets()}
                  disabled={savingTargets}
                  style={{
                    backgroundColor: PALETTE.charcoal,
                    borderRadius: 8,
                    paddingVertical: 10,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
                    {savingTargets ? (isEn ? 'Saving…' : 'በማስቀመጥ ላይ…') : isEn ? 'Save Branch Targets' : 'ግቦችን አስቀምጥ'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Customer Retention & LTV */}
          <View
            style={{
              backgroundColor: PALETTE.card,
              borderWidth: 1,
              borderColor: PALETTE.border,
              borderRadius: 12,
              padding: 13,
              gap: 6,
            }}
          >
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
              {isEn ? 'Customer Retention & LTV' : 'የደንበኛ ተመላሽ ግዢ እና ዋጋ'}
            </Text>
            <Text style={{ fontSize: 12, color: PALETTE.muted }}>
              {overview.retention.registeredCustomers} {isEn ? 'registered' : 'ተመዝግበዋል'} ·{' '}
              {overview.retention.totalBuyers} {isEn ? 'buyers' : 'ገዢዎች'} ·{' '}
              {overview.retention.repeatBuyers} {isEn ? 'repeat' : 'ተደጋጋሚ'} ({overview.retention.repeatPurchaseRatePct}%)
            </Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: PALETTE.charcoal }}>
              {isEn ? '30d Active:' : 'የ30 ቀን ንቁ:'} {overview.retention.retained30d} ·{' '}
              {isEn ? 'Avg Customer LTV:' : 'አማካይ ዋጋ:'} ETB {overview.retention.avgCustomerLtvEtb.toLocaleString('en-US')}
            </Text>
          </View>

          {/* Top Products & Coupon ROI */}
          {overview.topProducts.length > 0 && (
            <View
              style={{
                backgroundColor: PALETTE.card,
                borderWidth: 1,
                borderColor: PALETTE.border,
                borderRadius: 12,
                padding: 13,
                gap: 7,
              }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
                {isEn ? 'Top Performing Products' : 'ከፍተኛ ሽያጭ ያላቸው ምርቶች'}
              </Text>
              {overview.topProducts.slice(0, 6).map((p, idx) => (
                <View
                  key={`top-p-${p.productId}`}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: PALETTE.border,
                    paddingTop: idx === 0 ? 0 : 6,
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: PALETTE.charcoal }}>
                      {idx + 1}. {p.name}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: PALETTE.muted }}>
                      {p.department} · {p.units} sold · {p.stockLeft} left
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.charcoal }}>
                    ETB {Math.round(p.revenueEtb).toLocaleString('en-US')}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {overview.couponPerformance.length > 0 && (
            <View
              style={{
                backgroundColor: PALETTE.card,
                borderWidth: 1,
                borderColor: PALETTE.border,
                borderRadius: 12,
                padding: 13,
                gap: 7,
              }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
                {isEn ? 'Promo & Voucher ROI' : 'የቅናሽ ኮዶች አፈጻጸም'}
              </Text>
              {overview.couponPerformance.slice(0, 8).map((c) => (
                <View
                  key={`cp-${c.code}`}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.plum }}>
                      {c.code} · {c.uses} {isEn ? 'uses' : 'ጥቅም'}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: PALETTE.muted }}>
                      {c.source} · Discount ETB {Math.round(c.discountEtb).toLocaleString('en-US')}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.charcoal }}>
                    ETB {Math.round(c.revenueEtb).toLocaleString('en-US')}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}
