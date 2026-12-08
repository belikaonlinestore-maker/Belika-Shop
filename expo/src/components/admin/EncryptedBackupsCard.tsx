import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, TouchableOpacity, View } from 'react-native';
import type { Language } from '../../domain';
import { safeFetchJson } from '../../proxyApi';
import { hubFormatDateTime } from '../../themeAndCopy';

type BackupEntry = {
  fileName: string;
  backupId: string;
  createdAt: string;
  sizeBytes: number;
  keyFingerprint: string | null;
  reason: string;
  counts: { accounts: number; orders: number; products: number } | null;
};

type EncryptedBackupsCardProps = {
  apiBaseUrl: string;
  authToken: string | null;
  language: Language;
};

export function EncryptedBackupsCard({
  apiBaseUrl,
  authToken,
  language,
}: EncryptedBackupsCardProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [keyFingerprint, setKeyFingerprint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBackups = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{
        keyConfigured?: boolean;
        keyFingerprint?: string | null;
        backups?: BackupEntry[];
      }>(`${base}/api/admin/backups`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      setKeyConfigured(Boolean(data?.keyConfigured));
      setKeyFingerprint(data?.keyFingerprint ?? null);
      setBackups(Array.isArray(data?.backups) ? data.backups : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load database backups.');
    } finally {
      setLoading(false);
    }
  }, [authToken, base]);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const createBackup = async () => {
    if (!authToken) return;
    setCreating(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await safeFetchJson<{
        ok?: boolean;
        backup?: BackupEntry & { verified?: boolean };
      }>(`${base}/api/admin/backups/create`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res?.backup) {
        setFeedback(
          isEn
            ? `Encrypted backup ${res.backup.fileName} created & ${res.backup.verified ? 'verified' : 'saved'}.`
            : `የተመሰጠረ ቅጂ ${res.backup.fileName} ተፈጥሯል።`,
        );
      }
      await loadBackups();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create backup.');
    } finally {
      setCreating(false);
    }
  };

  const verifyBackup = async (fileName: string) => {
    if (!authToken) return;
    setBusyFile(fileName);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await safeFetchJson<{
        ok?: boolean;
        valid?: boolean;
        counts?: { accounts: number; orders: number; products: number };
      }>(`${base}/api/admin/backups/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ fileName }),
      });
      setFeedback(
        res?.valid
          ? isEn
            ? `Verified ${fileName} (${res.counts?.products ?? 0} products, ${res.counts?.orders ?? 0} orders).`
            : `${fileName} ትክክለኛነቱ ተረጋግጧል።`
          : isEn
            ? `Backup ${fileName} verification returned invalid.`
            : `${fileName} ማረጋገጥ አልተቻለም።`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backup verification failed.');
    } finally {
      setBusyFile(null);
    }
  };

  const downloadBackup = async (fileName: string) => {
    if (!authToken) return;
    setBusyFile(fileName);
    setErrorMsg(null);
    try {
      const ticketRes = await safeFetchJson<{ ticket: string }>(
        `${base}/api/export/ticket`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ kind: 'db-backup' }),
        },
      );
      const url = `${base}/api/admin/backups/download/${encodeURIComponent(fileName)}?ticket=${encodeURIComponent(ticketRes.ticket)}`;
      await Linking.openURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not download backup.');
    } finally {
      setBusyFile(null);
    }
  };

  if (!authToken) return null;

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
            {isEn ? 'Encrypted SQLite Backups' : 'የተመሰጠሩ የዳታቤዝ ቅጂዎች'}
          </Text>
          <Text style={{ fontSize: 11, color: '#71717A', marginTop: 2 }}>
            {keyConfigured
              ? isEn
                ? `AES-256-GCM key active (${keyFingerprint ?? 'configured'})`
                : `የAES-256-GCM ቁልፍ ዝግጁ ነው (${keyFingerprint ?? ''})`
              : isEn
                ? 'Server backup key not configured yet'
                : 'የሰርቨር ቅጂ ቁልፍ አልተዘጋጀም'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => void loadBackups()}
          style={{
            borderWidth: 1,
            borderColor: '#E4E4E7',
            borderRadius: 8,
            paddingHorizontal: 9,
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#24242C' }}>
            {isEn ? '↻ Refresh' : '↻ አድስ'}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        disabled={creating}
        onPress={() => void createBackup()}
        style={{
          backgroundColor: '#24242C',
          borderRadius: 10,
          paddingVertical: 11,
          alignItems: 'center',
          opacity: creating ? 0.6 : 1,
        }}
      >
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
          {creating
            ? isEn ? 'Creating Encrypted Snapshot…' : 'ቅጂ በመፍጠር ላይ…'
            : isEn ? '+ Create Encrypted Backup Now' : '+ አዲስ የዳታቤዝ ቅጂ ፍጠር'}
        </Text>
      </TouchableOpacity>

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

      {loading && backups.length === 0 ? (
        <View style={{ paddingVertical: 12, alignItems: 'center' }}>
          <ActivityIndicator size="small" color="#24242C" />
        </View>
      ) : backups.length === 0 ? (
        <Text style={{ fontSize: 11.5, color: '#71717A' }}>
          {isEn ? 'No encrypted backups stored on disk yet.' : 'እስካሁን የተቀመጠ ቅጂ የለም።'}
        </Text>
      ) : (
        <View style={{ gap: 8 }}>
          {backups.slice(0, 12).map((b) => {
            const busy = busyFile === b.fileName;
            return (
              <View
                key={b.fileName}
                style={{
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#ECE8E2',
                  backgroundColor: '#FAF8F5',
                  padding: 10,
                  gap: 5,
                }}
              >
                <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '800', color: '#24242C' }}>
                  {b.fileName}
                </Text>
                <Text style={{ fontSize: 10.5, color: '#52525B' }}>
                  {hubFormatDateTime(b.createdAt)} · {(b.sizeBytes / 1024).toFixed(1)} KB
                </Text>
                {b.counts && (
                  <Text style={{ fontSize: 10.5, color: '#71717A' }}>
                    {b.counts.products} products · {b.counts.orders} orders · {b.counts.accounts} accounts
                  </Text>
                )}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => void verifyBackup(b.fileName)}
                    style={{
                      borderWidth: 1,
                      borderColor: '#1F7A4D',
                      backgroundColor: '#FFFFFF',
                      borderRadius: 7,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#1F7A4D' }}>
                      {isEn ? 'Verify' : 'አረጋግጥ'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => void downloadBackup(b.fileName)}
                    style={{
                      borderWidth: 1,
                      borderColor: '#24242C',
                      backgroundColor: '#FFFFFF',
                      borderRadius: 7,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#24242C' }}>
                      {isEn ? '↓ Download' : '↓ አውርድ'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
