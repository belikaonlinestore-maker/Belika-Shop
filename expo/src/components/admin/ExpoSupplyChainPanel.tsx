import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type {
  BranchDepartment,
  Department,
  Language,
  Product,
  PurchaseOrderRecord,
  StockTransferRecord,
  SupplierRecord,
} from '../../domain';
import { safeFetchJson } from '../../proxyApi';

type InventoryRisk = 'out' | 'critical' | 'low' | 'healthy' | 'slow_mover';

type InventoryForecastItem = {
  productId: string;
  variantId: string;
  productName: string;
  department: string;
  category: string;
  color: string;
  size: string;
  currentStock: number;
  lowStockLimit: number;
  sold30d: number;
  avgDailyVelocity: number;
  daysOfStockLeft: number | null;
  suggestedReorderQty: number;
  risk: InventoryRisk;
  unitPrice: number;
};

type InventoryIntelligenceResponse = {
  lookbackDays: number;
  counts: {
    totalVariants: number;
    outOfStock: number;
    critical: number;
    low: number;
    slowMovers: number;
    healthy: number;
  };
  forecasts: InventoryForecastItem[];
};

type DraftPoLine = {
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  quantity: number;
  unitCostEtb: number;
};

type Props = {
  mode: 'intel' | 'supply';
  apiBaseUrl: string;
  authToken: string;
  language: Language;
  products: Product[];
  staffBranch: Department;
  onProductsUpdated?: (rawProducts: any[]) => void;
  onRefreshCatalog?: () => Promise<void> | void;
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

export default function ExpoSupplyChainPanel({
  mode,
  apiBaseUrl,
  authToken,
  language,
  products,
  staffBranch,
  onProductsUpdated,
  onRefreshCatalog,
  onNotify,
}: Props) {
  const isEn = language === 'en';

  // Intelligence state
  const [intel, setIntel] = useState<InventoryIntelligenceResponse | null>(null);
  const [riskFilter, setRiskFilter] = useState<'all' | InventoryRisk>('all');
  const [intelLoading, setIntelLoading] = useState(false);

  // Supply Chain sub-tab state
  const [supplyTab, setSupplyTab] = useState<'transfers' | 'suppliers' | 'pos'>('transfers');
  const [supplyLoading, setSupplyLoading] = useState(false);
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New Transfer Form
  const [showNewTransfer, setShowNewTransfer] = useState(false);
  const [trProdQuery, setTrProdQuery] = useState('');
  const [trProdId, setTrProdId] = useState('');
  const [trVariantId, setTrVariantId] = useState('');
  const [trFromBranch, setTrFromBranch] = useState<BranchDepartment>(
    staffBranch !== 'All' ? (staffBranch as BranchDepartment) : 'Women',
  );
  const [trToBranch, setTrToBranch] = useState<BranchDepartment>('Men');
  const [trQty, setTrQty] = useState('1');
  const [trNote, setTrNote] = useState('');
  const [submittingTransfer, setSubmittingTransfer] = useState(false);

  // New Supplier Form
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCity, setSupCity] = useState('Addis Ababa');
  const [supLeadDays, setSupLeadDays] = useState('7');
  const [submittingSupplier, setSubmittingSupplier] = useState(false);

  // New Purchase Order Form
  const [showNewPo, setShowNewPo] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poBranch, setPoBranch] = useState<BranchDepartment>(
    staffBranch !== 'All' ? (staffBranch as BranchDepartment) : 'Women',
  );
  const [poPickProdId, setPoPickProdId] = useState('');
  const [poPickVarId, setPoPickVarId] = useState('');
  const [poLineQty, setPoLineQty] = useState('5');
  const [poLineCost, setPoLineCost] = useState('900');
  const [poDraftLines, setPoDraftLines] = useState<DraftPoLine[]>([]);
  const [poNote, setPoNote] = useState('');
  const [submittingPo, setSubmittingPo] = useState(false);

  const loadIntel = useCallback(async () => {
    if (!apiBaseUrl || !authToken) return;
    setIntelLoading(true);
    setErrorMsg(null);
    try {
      const res = await safeFetchJson<InventoryIntelligenceResponse>(
        `${apiBaseUrl}/api/admin/inventory/intelligence`,
        { headers: { Authorization: `Bearer ${authToken}` } },
      );
      setIntel(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load stock intelligence.');
    } finally {
      setIntelLoading(false);
    }
  }, [apiBaseUrl, authToken]);

  const loadSupplyChain = useCallback(async () => {
    if (!apiBaseUrl || !authToken) return;
    setSupplyLoading(true);
    setErrorMsg(null);
    try {
      const headers = { Authorization: `Bearer ${authToken}` };
      const [trRes, supRes, poRes] = await Promise.all([
        safeFetchJson<{ transfers?: StockTransferRecord[] }>(`${apiBaseUrl}/api/admin/transfers`, { headers }),
        safeFetchJson<{ suppliers?: SupplierRecord[] }>(`${apiBaseUrl}/api/admin/suppliers`, { headers }),
        safeFetchJson<{ purchaseOrders?: PurchaseOrderRecord[] }>(
          `${apiBaseUrl}/api/admin/purchase-orders`,
          { headers },
        ),
      ]);
      setTransfers(trRes.transfers ?? []);
      const nextSuppliers = supRes.suppliers ?? [];
      setSuppliers(nextSuppliers);
      if (!poSupplierId && nextSuppliers.length > 0) {
        setPoSupplierId(nextSuppliers[0].id);
      }
      setPurchaseOrders(poRes.purchaseOrders ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load supply chain records.');
    } finally {
      setSupplyLoading(false);
    }
  }, [apiBaseUrl, authToken, poSupplierId]);

  useEffect(() => {
    if (mode === 'intel') {
      void loadIntel();
    } else {
      void loadSupplyChain();
    }
  }, [mode, loadIntel, loadSupplyChain]);

  const searchableProducts = useMemo(() => {
    const q = trProdQuery.trim().toLowerCase();
    return products
      .filter((p) => (p.variants ?? []).length > 0)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      .slice(0, 24);
  }, [products, trProdQuery]);

  const selectedTransferProduct = products.find((p) => p.id === trProdId) ?? null;
  const selectedPoProduct = products.find((p) => p.id === poPickProdId) ?? null;

  const submitTransfer = async () => {
    if (!trProdId || !trVariantId) {
      onNotify?.(isEn ? 'Select a product and variant first.' : 'ምርት እና መጠን ይምረጡ።', 'error');
      return;
    }
    if (trFromBranch === trToBranch) {
      onNotify?.(isEn ? 'Source and destination branches must differ.' : 'ሁለት የተለያዩ ቅርንጫፎች ይምረጡ።', 'error');
      return;
    }
    const qty = Math.floor(Number(trQty) || 0);
    if (qty < 1) {
      onNotify?.(isEn ? 'Quantity must be at least 1.' : 'ብዛት ቢያንስ 1 መሆን አለበት።', 'error');
      return;
    }
    setSubmittingTransfer(true);
    try {
      await safeFetchJson(`${apiBaseUrl}/api/admin/transfers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          productId: trProdId,
          variantId: trVariantId,
          fromBranch: trFromBranch,
          toBranch: trToBranch,
          quantity: qty,
          note: trNote.trim() || undefined,
        }),
      });
      onNotify?.(isEn ? 'Stock transfer requested.' : 'የክምችት ዝውውር ተመዝግቧል።', 'info');
      setShowNewTransfer(false);
      setTrNote('');
      await loadSupplyChain();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Transfer creation failed.', 'error');
    } finally {
      setSubmittingTransfer(false);
    }
  };

  const updateTransferStatus = async (id: string, status: 'in_transit' | 'completed' | 'cancelled') => {
    try {
      await safeFetchJson(`${apiBaseUrl}/api/admin/transfers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });
      onNotify?.(isEn ? `Transfer updated to ${status}.` : `ዝውውር ወደ ${status} ተቀይሯል።`, 'info');
      await loadSupplyChain();
      if (status === 'completed') {
        await onRefreshCatalog?.();
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update transfer.', 'error');
    }
  };

  const submitSupplier = async () => {
    if (supName.trim().length < 2) {
      onNotify?.(isEn ? 'Enter supplier name (2+ chars).' : 'የአቅራቢ ስም ያስገቡ።', 'error');
      return;
    }
    setSubmittingSupplier(true);
    try {
      const res = await safeFetchJson<{ supplier: SupplierRecord }>(`${apiBaseUrl}/api/admin/suppliers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: supName.trim(),
          contactName: supContact.trim() || undefined,
          phone: supPhone.trim() || undefined,
          city: supCity.trim() || undefined,
          leadTimeDays: Math.max(1, Number(supLeadDays) || 7),
        }),
      });
      onNotify?.(isEn ? 'Supplier saved.' : 'አቅራቢ ተመዝግቧል።', 'info');
      setSupName('');
      setSupContact('');
      setSupPhone('');
      setShowNewSupplier(false);
      if (res.supplier?.id) setPoSupplierId(res.supplier.id);
      await loadSupplyChain();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not save supplier.', 'error');
    } finally {
      setSubmittingSupplier(false);
    }
  };

  const toggleSupplierActive = async (sup: SupplierRecord) => {
    try {
      await safeFetchJson(`${apiBaseUrl}/api/admin/suppliers/${encodeURIComponent(sup.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ active: !sup.active }),
      });
      await loadSupplyChain();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update supplier.', 'error');
    }
  };

  const addDraftPoLine = () => {
    if (!selectedPoProduct || !poPickVarId) return;
    const v = (selectedPoProduct.variants ?? []).find((x) => x.id === poPickVarId);
    if (!v) return;
    const quantity = Math.max(1, Math.floor(Number(poLineQty) || 1));
    const unitCostEtb = Math.max(0, Math.round(Number(poLineCost) || 0));
    setPoDraftLines((prev) => [
      ...prev.filter((l) => !(l.productId === selectedPoProduct.id && l.variantId === v.id)),
      {
        productId: selectedPoProduct.id,
        variantId: v.id,
        productName: selectedPoProduct.name,
        variantLabel: `${v.color} / ${v.size}`,
        quantity,
        unitCostEtb,
      },
    ]);
  };

  const submitPurchaseOrder = async () => {
    if (!poSupplierId) {
      onNotify?.(isEn ? 'Select a supplier first.' : 'አቅራቢ ይምረጡ።', 'error');
      return;
    }
    if (poDraftLines.length === 0) {
      onNotify?.(isEn ? 'Add at least one item line to the PO.' : 'ቢያንስ አንድ ዕቃ ይጨምሩ።', 'error');
      return;
    }
    setSubmittingPo(true);
    try {
      await safeFetchJson(`${apiBaseUrl}/api/admin/purchase-orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          supplierId: poSupplierId,
          branch: poBranch,
          status: 'ordered',
          items: poDraftLines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            quantity: l.quantity,
            unitCostEtb: l.unitCostEtb,
          })),
          note: poNote.trim() || undefined,
        }),
      });
      onNotify?.(isEn ? 'Purchase order created.' : 'የግዢ ትዕዛዝ ተፈጥሯል።', 'info');
      setPoDraftLines([]);
      setPoNote('');
      setShowNewPo(false);
      await loadSupplyChain();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Purchase order creation failed.', 'error');
    } finally {
      setSubmittingPo(false);
    }
  };

  const updatePoStatus = async (id: string, status: 'ordered' | 'received' | 'cancelled') => {
    try {
      const res = await safeFetchJson<{ products?: any[] }>(
        `${apiBaseUrl}/api/admin/purchase-orders/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ status }),
        },
      );
      if (status === 'received' && Array.isArray(res.products)) {
        onProductsUpdated?.(res.products);
      }
      onNotify?.(
        status === 'received'
          ? isEn
            ? 'PO received & variant inventory restocked!'
            : 'ዕቃዎቹ ገብተዋል፤ ክምችት ተጨምሯል!'
          : isEn
            ? `PO marked as ${status}.`
            : `PO ወደ ${status} ተቀይሯል።`,
        'info',
      );
      await loadSupplyChain();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update purchase order.', 'error');
    }
  };

  const riskBadgeStyle = (risk: InventoryRisk) => {
    if (risk === 'out') return { bg: '#FEE2E2', fg: PALETTE.danger, label: 'OUT' };
    if (risk === 'critical') return { bg: '#FFEDD5', fg: '#9A3412', label: 'CRITICAL' };
    if (risk === 'low') return { bg: '#FEF3C7', fg: '#92400E', label: 'LOW' };
    if (risk === 'slow_mover') return { bg: '#F4F4F5', fg: '#3F3F46', label: 'SLOW' };
    return { bg: '#ECFDF5', fg: PALETTE.success, label: 'HEALTHY' };
  };

  if (mode === 'intel') {
    const filteredForecasts = (intel?.forecasts ?? []).filter(
      (f) => riskFilter === 'all' || f.risk === riskFilter,
    );

    return (
      <View style={{ gap: 10 }}>
        <View
          style={{
            backgroundColor: PALETTE.card,
            borderWidth: 1,
            borderColor: PALETTE.border,
            borderRadius: 12,
            padding: 13,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '800', color: PALETTE.charcoal }}>
                {isEn ? 'Inventory Restock Intelligence' : 'የክምችት ትንበያ እና መሙያ'}
              </Text>
              <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                {isEn
                  ? '30-day velocity, days of cover remaining & suggested reorder qty'
                  : 'የ30 ቀን ሽያጭ ፍጥነት እና የሚያስፈልግ መሙያ ብዛት'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => void loadIntel()}
              style={{
                borderWidth: 1,
                borderColor: PALETTE.border,
                borderRadius: 8,
                paddingHorizontal: 9,
                paddingVertical: 6,
                backgroundColor: PALETTE.bg,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.charcoal }}>
                {intelLoading ? '…' : isEn ? 'Refresh' : 'አድስ'}
              </Text>
            </TouchableOpacity>
          </View>

          {intel && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(
                [
                  { id: 'all', label: `All (${intel.counts.totalVariants})` },
                  { id: 'out', label: `Out (${intel.counts.outOfStock})` },
                  { id: 'critical', label: `Critical (${intel.counts.critical})` },
                  { id: 'low', label: `Low (${intel.counts.low})` },
                  { id: 'slow_mover', label: `Slow (${intel.counts.slowMovers})` },
                ] as const
              ).map((chip) => {
                const active = riskFilter === chip.id;
                return (
                  <TouchableOpacity
                    key={`rf-${chip.id}`}
                    onPress={() => setRiskFilter(chip.id)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: active ? PALETTE.charcoal : PALETTE.border,
                      backgroundColor: active ? PALETTE.charcoal : PALETTE.bg,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? '#FFFFFF' : PALETTE.charcoal }}>
                      {chip.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {errorMsg && <Text style={{ color: PALETTE.danger, fontSize: 12 }}>{errorMsg}</Text>}
        {intelLoading && !intel && <ActivityIndicator color={PALETTE.plum} />}

        {filteredForecasts.slice(0, 50).map((item) => {
          const badge = riskBadgeStyle(item.risk);
          return (
            <View
              key={`fc-${item.productId}-${item.variantId}`}
              style={{
                backgroundColor: PALETTE.card,
                borderWidth: 1,
                borderColor: PALETTE.border,
                borderRadius: 10,
                padding: 11,
                gap: 4,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, fontWeight: '800', color: PALETTE.charcoal }}>
                  {item.productName}
                </Text>
                <View style={{ backgroundColor: badge.bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: badge.fg }}>{badge.label}</Text>
                </View>
              </View>
              <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                {item.department} · {item.color} / {item.size} · Stock: {item.currentStock} · 30d sold: {item.sold30d}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.charcoal }}>
                {item.daysOfStockLeft !== null
                  ? `${item.daysOfStockLeft}d cover left`
                  : isEn
                    ? 'No recent sales'
                    : 'የቅርብ ሽያጭ የለም'}{' '}
                {item.suggestedReorderQty > 0
                  ? `· Suggested Reorder: +${item.suggestedReorderQty}`
                  : ''}
              </Text>
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      {/* Supply Sub-Navigation */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: PALETTE.card,
          borderWidth: 1,
          borderColor: PALETTE.border,
          borderRadius: 10,
          padding: 4,
          gap: 4,
        }}
      >
        {(
          [
            { id: 'transfers', label: isEn ? `Transfers (${transfers.length})` : `ዝውውር (${transfers.length})` },
            { id: 'suppliers', label: isEn ? `Suppliers (${suppliers.length})` : `አቅራቢዎች (${suppliers.length})` },
            { id: 'pos', label: isEn ? `POs (${purchaseOrders.length})` : `ግዢዎች (${purchaseOrders.length})` },
          ] as const
        ).map((tab) => {
          const active = supplyTab === tab.id;
          return (
            <TouchableOpacity
              key={`sup-t-${tab.id}`}
              onPress={() => setSupplyTab(tab.id)}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 7,
                backgroundColor: active ? PALETTE.charcoal : 'transparent',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFFFFF' : PALETTE.charcoal }}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {errorMsg && <Text style={{ color: PALETTE.danger, fontSize: 12 }}>{errorMsg}</Text>}
      {supplyLoading && <ActivityIndicator color={PALETTE.plum} />}

      {/* 1. TRANSFERS */}
      {supplyTab === 'transfers' && (
        <View style={{ gap: 9 }}>
          <TouchableOpacity
            onPress={() => setShowNewTransfer((v) => !v)}
            style={{
              backgroundColor: PALETTE.orangeStrong,
              borderRadius: 9,
              paddingVertical: 10,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
              {showNewTransfer
                ? isEn
                  ? 'Close Transfer Form'
                  : 'ዝጋ'
                : isEn
                  ? '+ Request Inter-Branch Transfer'
                  : '+ የቅርንጫፍ ክምችት ዝውውር'}
            </Text>
          </TouchableOpacity>

          {showNewTransfer && (
            <View
              style={{
                backgroundColor: PALETTE.card,
                borderWidth: 1,
                borderColor: PALETTE.border,
                borderRadius: 11,
                padding: 12,
                gap: 8,
              }}
            >
              <TextInput
                value={trProdQuery}
                onChangeText={setTrProdQuery}
                placeholder={isEn ? 'Filter products by name…' : 'ምርት ይፈልጉ…'}
                placeholderTextColor={PALETTE.muted}
                style={{
                  backgroundColor: PALETTE.bg,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  fontSize: 12,
                  color: PALETTE.charcoal,
                }}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {searchableProducts.map((p) => {
                  const active = trProdId === p.id;
                  return (
                    <TouchableOpacity
                      key={`tr-p-${p.id}`}
                      onPress={() => {
                        setTrProdId(p.id);
                        setTrVariantId(p.variants?.[0]?.id ?? '');
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? PALETTE.charcoal : PALETTE.border,
                        backgroundColor: active ? PALETTE.charcoal : PALETTE.bg,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? '#FFFFFF' : PALETTE.charcoal }}>
                        {p.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {selectedTransferProduct && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {(selectedTransferProduct.variants ?? []).map((v) => {
                    const active = trVariantId === v.id;
                    return (
                      <TouchableOpacity
                        key={`tr-v-${v.id}`}
                        onPress={() => setTrVariantId(v.id)}
                        style={{
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: 7,
                          borderWidth: 1,
                          borderColor: active ? PALETTE.plum : PALETTE.border,
                          backgroundColor: active ? PALETTE.plum : PALETTE.bg,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : PALETTE.charcoal }}>
                          {v.color} / {v.size} ({v.stock})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.muted }}>From</Text>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {BRANCHES.map((b) => (
                      <TouchableOpacity
                        key={`trf-${b}`}
                        onPress={() => setTrFromBranch(b)}
                        style={{
                          flex: 1,
                          paddingVertical: 6,
                          borderRadius: 6,
                          backgroundColor: trFromBranch === b ? PALETTE.charcoal : PALETTE.bg,
                          borderWidth: 1,
                          borderColor: PALETTE.border,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: '700', color: trFromBranch === b ? '#FFF' : PALETTE.charcoal }}>
                          {b}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.muted }}>To</Text>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {BRANCHES.map((b) => (
                      <TouchableOpacity
                        key={`trt-${b}`}
                        onPress={() => setTrToBranch(b)}
                        style={{
                          flex: 1,
                          paddingVertical: 6,
                          borderRadius: 6,
                          backgroundColor: trToBranch === b ? PALETTE.orangeStrong : PALETTE.bg,
                          borderWidth: 1,
                          borderColor: PALETTE.border,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: '700', color: trToBranch === b ? '#FFF' : PALETTE.charcoal }}>
                          {b}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput
                  value={trQty}
                  onChangeText={setTrQty}
                  keyboardType="numeric"
                  placeholder="Qty"
                  style={{
                    width: 72,
                    textAlign: 'center',
                    backgroundColor: PALETTE.bg,
                    borderWidth: 1,
                    borderColor: PALETTE.border,
                    borderRadius: 8,
                    paddingVertical: 7,
                    fontSize: 12.5,
                    color: PALETTE.charcoal,
                  }}
                />
                <TextInput
                  value={trNote}
                  onChangeText={setTrNote}
                  placeholder="Reason / note (optional)"
                  placeholderTextColor={PALETTE.muted}
                  style={{
                    flex: 1,
                    backgroundColor: PALETTE.bg,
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

              <TouchableOpacity
                onPress={() => void submitTransfer()}
                disabled={submittingTransfer}
                style={{
                  backgroundColor: PALETTE.charcoal,
                  borderRadius: 8,
                  paddingVertical: 9,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  {submittingTransfer ? 'Submitting…' : isEn ? 'Create Transfer' : 'ዝውውር ፍጠር'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {transfers.length === 0 ? (
            <Text style={{ fontSize: 12, color: PALETTE.muted }}>
              {isEn ? 'No stock transfers recorded yet.' : 'እስካሁን የተመዘገበ የክምችት ዝውውር የለም።'}
            </Text>
          ) : (
            transfers.map((tr) => (
              <View
                key={tr.id}
                style={{
                  backgroundColor: PALETTE.card,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 10,
                  padding: 11,
                  gap: 5,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, fontWeight: '800', color: PALETTE.charcoal }}>
                    {tr.quantity}× {tr.productName}
                  </Text>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: PALETTE.plum }}>
                    {tr.status.toUpperCase()}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                  {tr.variantLabel} · {tr.fromBranch} → {tr.toBranch} · {tr.requestedBy}
                </Text>
                {tr.note ? <Text style={{ fontSize: 11, color: PALETTE.charcoal }}>{tr.note}</Text> : null}
                {(tr.status === 'pending' || tr.status === 'in_transit') && (
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                    {tr.status === 'pending' && (
                      <TouchableOpacity
                        onPress={() => void updateTransferStatus(tr.id, 'in_transit')}
                        style={{
                          backgroundColor: PALETTE.bg,
                          borderWidth: 1,
                          borderColor: PALETTE.border,
                          borderRadius: 6,
                          paddingHorizontal: 9,
                          paddingVertical: 6,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.charcoal }}>In Transit</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => void updateTransferStatus(tr.id, 'completed')}
                      style={{
                        backgroundColor: PALETTE.success,
                        borderRadius: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>Complete</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void updateTransferStatus(tr.id, 'cancelled')}
                      style={{
                        backgroundColor: '#FEF2F2',
                        borderWidth: 1,
                        borderColor: '#FECACA',
                        borderRadius: 6,
                        paddingHorizontal: 9,
                        paddingVertical: 6,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.danger }}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </View>
      )}

      {/* 2. SUPPLIERS */}
      {supplyTab === 'suppliers' && (
        <View style={{ gap: 9 }}>
          <TouchableOpacity
            onPress={() => setShowNewSupplier((v) => !v)}
            style={{
              backgroundColor: PALETTE.orangeStrong,
              borderRadius: 9,
              paddingVertical: 10,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
              {showNewSupplier ? (isEn ? 'Close Form' : 'ዝጋ') : isEn ? '+ Add Supplier' : '+ አቅራቢ ጨምር'}
            </Text>
          </TouchableOpacity>

          {showNewSupplier && (
            <View
              style={{
                backgroundColor: PALETTE.card,
                borderWidth: 1,
                borderColor: PALETTE.border,
                borderRadius: 11,
                padding: 12,
                gap: 7,
              }}
            >
              <TextInput
                value={supName}
                onChangeText={setSupName}
                placeholder="Supplier / Vendor Name"
                placeholderTextColor={PALETTE.muted}
                style={{
                  backgroundColor: PALETTE.bg,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  fontSize: 12.5,
                  color: PALETTE.charcoal,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput
                  value={supContact}
                  onChangeText={setSupContact}
                  placeholder="Contact Person"
                  placeholderTextColor={PALETTE.muted}
                  style={{
                    flex: 1,
                    backgroundColor: PALETTE.bg,
                    borderWidth: 1,
                    borderColor: PALETTE.border,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                    color: PALETTE.charcoal,
                  }}
                />
                <TextInput
                  value={supPhone}
                  onChangeText={setSupPhone}
                  placeholder="Phone"
                  placeholderTextColor={PALETTE.muted}
                  style={{
                    flex: 1,
                    backgroundColor: PALETTE.bg,
                    borderWidth: 1,
                    borderColor: PALETTE.border,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                    color: PALETTE.charcoal,
                  }}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput
                  value={supCity}
                  onChangeText={setSupCity}
                  placeholder="City"
                  placeholderTextColor={PALETTE.muted}
                  style={{
                    flex: 1,
                    backgroundColor: PALETTE.bg,
                    borderWidth: 1,
                    borderColor: PALETTE.border,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                    color: PALETTE.charcoal,
                  }}
                />
                <TextInput
                  value={supLeadDays}
                  onChangeText={setSupLeadDays}
                  keyboardType="numeric"
                  placeholder="Lead days"
                  placeholderTextColor={PALETTE.muted}
                  style={{
                    width: 90,
                    backgroundColor: PALETTE.bg,
                    borderWidth: 1,
                    borderColor: PALETTE.border,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                    color: PALETTE.charcoal,
                  }}
                />
              </View>
              <TouchableOpacity
                onPress={() => void submitSupplier()}
                disabled={submittingSupplier}
                style={{
                  backgroundColor: PALETTE.charcoal,
                  borderRadius: 8,
                  paddingVertical: 9,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  {submittingSupplier ? 'Saving…' : isEn ? 'Save Supplier' : 'አቅራቢ አስቀምጥ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {suppliers.length === 0 ? (
            <Text style={{ fontSize: 12, color: PALETTE.muted }}>
              {isEn ? 'No suppliers registered yet.' : 'እስካሁን አቅራቢ አልተመዘገበም።'}
            </Text>
          ) : (
            suppliers.map((sup) => (
              <View
                key={sup.id}
                style={{
                  backgroundColor: PALETTE.card,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 10,
                  padding: 11,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: PALETTE.charcoal }}>{sup.name}</Text>
                  <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                    {[sup.contactName, sup.phone, sup.city, `${sup.leadTimeDays}d lead`]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => void toggleSupplierActive(sup)}
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                    borderRadius: 7,
                    borderWidth: 1,
                    borderColor: sup.active ? PALETTE.success : PALETTE.border,
                    backgroundColor: sup.active ? '#ECFDF5' : PALETTE.bg,
                  }}
                >
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: sup.active ? PALETTE.success : PALETTE.muted }}>
                    {sup.active ? 'Active' : 'Paused'}
                  </Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      )}

      {/* 3. PURCHASE ORDERS */}
      {supplyTab === 'pos' && (
        <View style={{ gap: 9 }}>
          <TouchableOpacity
            onPress={() => setShowNewPo((v) => !v)}
            style={{
              backgroundColor: PALETTE.orangeStrong,
              borderRadius: 9,
              paddingVertical: 10,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
              {showNewPo ? (isEn ? 'Close Form' : 'ዝጋ') : isEn ? '+ Create Purchase Order' : '+ የግዢ ትዕዛዝ ፍጠር'}
            </Text>
          </TouchableOpacity>

          {showNewPo && (
            <View
              style={{
                backgroundColor: PALETTE.card,
                borderWidth: 1,
                borderColor: PALETTE.border,
                borderRadius: 11,
                padding: 12,
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: PALETTE.charcoal }}>
                1) Supplier & Branch
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {suppliers.filter((s) => s.active).map((sup) => (
                  <TouchableOpacity
                    key={`po-s-${sup.id}`}
                    onPress={() => setPoSupplierId(sup.id)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: poSupplierId === sup.id ? PALETTE.charcoal : PALETTE.border,
                      backgroundColor: poSupplierId === sup.id ? PALETTE.charcoal : PALETTE.bg,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: poSupplierId === sup.id ? '#FFF' : PALETTE.charcoal }}>
                      {sup.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 6 }}>
                {BRANCHES.map((b) => (
                  <TouchableOpacity
                    key={`pob-${b}`}
                    onPress={() => setPoBranch(b)}
                    style={{
                      flex: 1,
                      paddingVertical: 6,
                      borderRadius: 7,
                      borderWidth: 1,
                      borderColor: poBranch === b ? PALETTE.orangeStrong : PALETTE.border,
                      backgroundColor: poBranch === b ? PALETTE.orangeStrong : PALETTE.bg,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: poBranch === b ? '#FFF' : PALETTE.charcoal }}>
                      {b}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={{ fontSize: 11.5, fontWeight: '700', color: PALETTE.charcoal }}>
                2) Add Product Line
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {products
                  .filter((p) => (p.variants ?? []).length > 0)
                  .slice(0, 20)
                  .map((p) => (
                    <TouchableOpacity
                      key={`po-p-${p.id}`}
                      onPress={() => {
                        setPoPickProdId(p.id);
                        setPoPickVarId(p.variants?.[0]?.id ?? '');
                      }}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 6,
                        borderRadius: 7,
                        borderWidth: 1,
                        borderColor: poPickProdId === p.id ? PALETTE.charcoal : PALETTE.border,
                        backgroundColor: poPickProdId === p.id ? PALETTE.charcoal : PALETTE.bg,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: poPickProdId === p.id ? '#FFF' : PALETTE.charcoal }}>
                        {p.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </ScrollView>

              {selectedPoProduct && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {(selectedPoProduct.variants ?? []).map((v) => (
                    <TouchableOpacity
                      key={`po-v-${v.id}`}
                      onPress={() => setPoPickVarId(v.id)}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 5,
                        borderRadius: 7,
                        borderWidth: 1,
                        borderColor: poPickVarId === v.id ? PALETTE.plum : PALETTE.border,
                        backgroundColor: poPickVarId === v.id ? PALETTE.plum : PALETTE.bg,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: poPickVarId === v.id ? '#FFF' : PALETTE.charcoal }}>
                        {v.color} / {v.size} ({v.stock})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <TextInput
                  value={poLineQty}
                  onChangeText={setPoLineQty}
                  keyboardType="numeric"
                  placeholder="Qty"
                  style={{
                    width: 64,
                    textAlign: 'center',
                    backgroundColor: PALETTE.bg,
                    borderWidth: 1,
                    borderColor: PALETTE.border,
                    borderRadius: 8,
                    paddingVertical: 7,
                    fontSize: 12,
                  }}
                />
                <TextInput
                  value={poLineCost}
                  onChangeText={setPoLineCost}
                  keyboardType="numeric"
                  placeholder="Unit Cost ETB"
                  style={{
                    flex: 1,
                    backgroundColor: PALETTE.bg,
                    borderWidth: 1,
                    borderColor: PALETTE.border,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    fontSize: 12,
                  }}
                />
                <TouchableOpacity
                  onPress={addDraftPoLine}
                  style={{
                    backgroundColor: PALETTE.plum,
                    borderRadius: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  <Text style={{ color: '#FFF', fontSize: 11.5, fontWeight: '800' }}>+ Line</Text>
                </TouchableOpacity>
              </View>

              {poDraftLines.length > 0 && (
                <View style={{ gap: 4 }}>
                  {poDraftLines.map((l) => (
                    <View
                      key={`dl-${l.productId}-${l.variantId}`}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Text style={{ fontSize: 11.5, color: PALETTE.charcoal }}>
                        {l.quantity}× {l.productName} ({l.variantLabel}) @ ETB {l.unitCostEtb}
                      </Text>
                      <TouchableOpacity
                        onPress={() =>
                          setPoDraftLines((prev) =>
                            prev.filter((x) => !(x.productId === l.productId && x.variantId === l.variantId)),
                          )
                        }
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.danger }}>×</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <TextInput
                value={poNote}
                onChangeText={setPoNote}
                placeholder="PO Note (optional)"
                placeholderTextColor={PALETTE.muted}
                style={{
                  backgroundColor: PALETTE.bg,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  fontSize: 12,
                }}
              />

              <TouchableOpacity
                onPress={() => void submitPurchaseOrder()}
                disabled={submittingPo}
                style={{
                  backgroundColor: PALETTE.charcoal,
                  borderRadius: 8,
                  paddingVertical: 9,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  {submittingPo ? 'Creating PO…' : isEn ? 'Submit Purchase Order' : 'የግዢ ትዕዛዝ ላክ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {purchaseOrders.length === 0 ? (
            <Text style={{ fontSize: 12, color: PALETTE.muted }}>
              {isEn ? 'No purchase orders created yet.' : 'እስካሁን የተፈጠረ የግዢ ትዕዛዝ የለም።'}
            </Text>
          ) : (
            purchaseOrders.map((po) => (
              <View
                key={po.id}
                style={{
                  backgroundColor: PALETTE.card,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 10,
                  padding: 11,
                  gap: 5,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, fontWeight: '800', color: PALETTE.charcoal }}>
                    {po.supplierName} · {po.branch}
                  </Text>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: PALETTE.plum }}>
                    {po.status.toUpperCase()}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                  {po.id} · Total ETB {po.totalCostEtb.toLocaleString('en-US')} · {po.items.length} line(s)
                </Text>
                {po.items.slice(0, 3).map((item, i) => (
                  <Text key={`poi-${po.id}-${i}`} style={{ fontSize: 11, color: PALETTE.charcoal }}>
                    • {item.quantity}× {item.productName} ({item.variantLabel})
                  </Text>
                ))}
                {(po.status === 'draft' || po.status === 'ordered') && (
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                    {po.status === 'draft' && (
                      <TouchableOpacity
                        onPress={() => void updatePoStatus(po.id, 'ordered')}
                        style={{
                          backgroundColor: PALETTE.bg,
                          borderWidth: 1,
                          borderColor: PALETTE.border,
                          borderRadius: 6,
                          paddingHorizontal: 9,
                          paddingVertical: 6,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.charcoal }}>Mark Ordered</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => void updatePoStatus(po.id, 'received')}
                      style={{
                        backgroundColor: PALETTE.success,
                        borderRadius: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>
                        Receive & Restock
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void updatePoStatus(po.id, 'cancelled')}
                      style={{
                        backgroundColor: '#FEF2F2',
                        borderWidth: 1,
                        borderColor: '#FECACA',
                        borderRadius: 6,
                        paddingHorizontal: 9,
                        paddingVertical: 6,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.danger }}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </View>
      )}
    </View>
  );
}
