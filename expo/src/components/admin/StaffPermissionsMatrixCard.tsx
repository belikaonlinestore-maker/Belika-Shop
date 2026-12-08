import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import {
  DEFAULT_DEPARTMENT_PERMISSIONS,
  ROLE_PERMISSION_DEPARTMENTS,
  STAFF_ROLE_PRESETS,
  type DomainStaffDepartment,
  type Language,
  type StaffPermissionKey,
  type StaffPermissionMatrix,
} from '../../domain';
import { safeFetchJson } from '../../proxyApi';

const PERMISSION_LABELS: Array<{ key: StaffPermissionKey; en: string; am: string }> = [
  { key: 'approve_products', en: 'Approve & Edit Products', am: 'ምርቶችን ማጽደቅ እና ማስተካከል' },
  { key: 'verify_payments', en: 'Verify Bank / Transfer Proofs', am: 'የባንክ ክፍያ ማረጋገጫዎችን ማየት' },
  { key: 'manage_orders', en: 'Manage Orders & Returns', am: 'ትዕዛዞችንና ተመላሾችን ማስተዳደር' },
  { key: 'adjust_stock', en: 'Adjust Stock & Transfers', am: 'ክምችት እና ዝውውር ማስተካከል' },
  { key: 'manage_promos', en: 'Manage Promos & Campaigns', am: 'ቅናሾችንና ዘመቻዎችን ማስተዳደር' },
  { key: 'reply_support', en: 'Reply Customer Support', am: 'ለደንበኞች መልስ መስጠት' },
  { key: 'manage_staff', en: 'Manage Staff Directory', am: 'ሰራተኞችን ማስተዳደር' },
];

type StaffPermissionsMatrixCardProps = {
  apiBaseUrl: string;
  authToken: string | null;
  language: Language;
};

export function StaffPermissionsMatrixCard({
  apiBaseUrl,
  authToken,
  language,
}: StaffPermissionsMatrixCardProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [matrix, setMatrix] = useState<Record<DomainStaffDepartment, StaffPermissionMatrix>>(
    DEFAULT_DEPARTMENT_PERMISSIONS,
  );
  const [selectedDept, setSelectedDept] = useState<DomainStaffDepartment>('Operations');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPermissions = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{
        departmentPermissions?: Record<DomainStaffDepartment, StaffPermissionMatrix>;
      }>(`${base}/api/admin/role-permissions`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (data?.departmentPermissions) {
        setMatrix(data.departmentPermissions);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load role permissions.');
    } finally {
      setLoading(false);
    }
  }, [authToken, base]);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  const togglePermission = (key: StaffPermissionKey) => {
    setMatrix((prev) => ({
      ...prev,
      [selectedDept]: {
        ...prev[selectedDept],
        [key]: !prev[selectedDept]?.[key],
      },
    }));
    setFeedback(null);
  };

  const applyPreset = (presetKey: (typeof STAFF_ROLE_PRESETS)[number]['key']) => {
    const preset = STAFF_ROLE_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    setMatrix((prev) => ({
      ...prev,
      [selectedDept]: { ...preset.permissions },
    }));
    setFeedback(
      isEn
        ? `Applied ${preset.label} preset to ${selectedDept}. Tap Save to publish.`
        : `የ${preset.label} መደብ ተተግብሯል። ለማስቀመጥ Save ይጫኑ።`,
    );
  };

  const handleSave = async () => {
    if (!authToken) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await safeFetchJson<{
        departmentPermissions?: Record<DomainStaffDepartment, StaffPermissionMatrix>;
      }>(`${base}/api/admin/role-permissions`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ departmentPermissions: matrix }),
      });
      if (res?.departmentPermissions) {
        setMatrix(res.departmentPermissions);
      }
      setFeedback(
        isEn
          ? 'Department role permissions saved to server.'
          : 'የክፍል ፈቃዶች በሰርቨር ተቀምጠዋል።',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save permissions.');
    } finally {
      setSaving(false);
    }
  };

  if (!authToken) return null;

  const activeMatrix = matrix[selectedDept] ?? DEFAULT_DEPARTMENT_PERMISSIONS.Operations;

  return (
    <View
      style={{
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#ECE8E2',
        borderRadius: 12,
        padding: 13,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: '#24242C' }}>
            {isEn ? 'Role Permissions Matrix' : 'የሰራተኞች የፈቃድ ማውጫ'}
          </Text>
          <Text style={{ fontSize: 11, color: '#71717A', marginTop: 2 }}>
            {isEn
              ? 'Control default permissions for each staff department.'
              : 'ለእያንዳንዱ የስራ ክፍል የሚፈቀዱ ተግባራትን ይወስኑ።'}
          </Text>
        </View>
        {loading && <ActivityIndicator size="small" color="#24242C" />}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {ROLE_PERMISSION_DEPARTMENTS.map((dept) => {
          const active = selectedDept === dept;
          return (
            <TouchableOpacity
              key={`perm-dept-${dept}`}
              onPress={() => setSelectedDept(dept)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: active ? '#24242C' : '#E4E4E7',
                backgroundColor: active ? '#24242C' : '#FAF8F5',
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : '#24242C' }}>
                {dept}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Quick role presets */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#71717A' }}>
          {isEn ? 'Preset:' : 'ቅድመ-ዝግጁ፡'}
        </Text>
        {STAFF_ROLE_PRESETS.map((preset) => (
          <TouchableOpacity
            key={`preset-${preset.key}`}
            onPress={() => applyPreset(preset.key)}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 7,
              borderWidth: 1,
              borderColor: '#D9741F',
              backgroundColor: '#FAF8F5',
            }}
          >
            <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#D9741F' }}>
              {preset.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {errorMsg && (
        <View style={{ backgroundColor: '#FEF2F2', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#FECACA' }}>
          <Text style={{ fontSize: 11, color: '#B91C1C', fontWeight: '600' }}>{errorMsg}</Text>
        </View>
      )}
      {feedback && (
        <View style={{ backgroundColor: '#ECFDF5', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#BBF7D0' }}>
          <Text style={{ fontSize: 11, color: '#1F7A4D', fontWeight: '600' }}>{feedback}</Text>
        </View>
      )}

      <View style={{ gap: 6 }}>
        {PERMISSION_LABELS.map((item) => {
          const enabled = Boolean(activeMatrix[item.key]);
          return (
            <TouchableOpacity
              key={`perm-${selectedDept}-${item.key}`}
              onPress={() => togglePermission(item.key)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 10,
                paddingVertical: 9,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: enabled ? '#BBF7D0' : '#ECE8E2',
                backgroundColor: enabled ? '#ECFDF5' : '#FAF8F5',
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#24242C', flex: 1 }}>
                {isEn ? item.en : item.am}
              </Text>
              <View
                style={{
                  backgroundColor: enabled ? '#1F7A4D' : '#E4E4E7',
                  borderRadius: 6,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: enabled ? '#FFFFFF' : '#52525B' }}>
                  {enabled ? (isEn ? 'ON' : 'በርቷል') : (isEn ? 'OFF' : 'ጠፍቷል')}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        disabled={saving}
        onPress={() => void handleSave()}
        style={{
          backgroundColor: '#24242C',
          borderRadius: 10,
          paddingVertical: 11,
          alignItems: 'center',
          opacity: saving ? 0.6 : 1,
        }}
      >
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
          {saving
            ? isEn ? 'Saving Matrix…' : 'በማስቀመጥ ላይ…'
            : isEn ? 'Save Role Permissions' : 'የፈቃድ ማውጫውን አስቀምጥ'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
