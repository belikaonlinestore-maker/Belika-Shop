import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import type { ActiveSessionInfo, Language } from '../domain';
import { safeFetchJson } from '../proxyApi';
import { HUB_COLORS, hubFormatDateTime } from '../themeAndCopy';

type ActiveSessionsCardProps = {
  apiBaseUrl: string;
  authToken: string | null;
  language: Language;
  onRevokedCurrent: () => void;
};

export function ActiveSessionsCard({
  apiBaseUrl,
  authToken,
  language,
  onRevokedCurrent,
}: ActiveSessionsCardProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    if (!authToken) {
      setSessions([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{ sessions?: ActiveSessionInfo[] }>(
        `${base}/api/auth/sessions`,
        {
          headers: { Authorization: `Bearer ${authToken}` },
        },
      );
      setSessions(Array.isArray(data?.sessions) ? data.sessions : []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not inspect active sessions.'
            : 'ክፍት መሳሪያዎችን ማምጣት አልተቻለም።',
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, base, isEn]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const revokeSession = async (sessionId: string) => {
    if (!authToken) return;
    setBusyId(sessionId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const data = await safeFetchJson<{
        ok?: boolean;
        revokedCurrent?: boolean;
        sessions?: ActiveSessionInfo[];
      }>(`${base}/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (data?.revokedCurrent) {
        onRevokedCurrent();
        return;
      }
      if (Array.isArray(data?.sessions)) {
        setSessions(data.sessions);
      } else {
        await loadSessions();
      }
      setFeedback(isEn ? 'Session signed out remotely.' : 'መሳሪያው ከመለያው ወጥቷል።');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not revoke session.'
            : 'መሳሪያውን ማስወጣት አልተቻለም።',
      );
    } finally {
      setBusyId(null);
    }
  };

  const revokeOtherSessions = async () => {
    if (!authToken) return;
    setRevokingOthers(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const data = await safeFetchJson<{
        ok?: boolean;
        revokedCount?: number;
        sessions?: ActiveSessionInfo[];
      }>(`${base}/api/auth/sessions/revoke-others`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (Array.isArray(data?.sessions)) {
        setSessions(data.sessions);
      } else {
        await loadSessions();
      }
      const count = data?.revokedCount ?? 0;
      setFeedback(
        isEn
          ? `Signed out ${count} other device session(s).`
          : `${count} ሌሎች መሳሪያዎች ከመለያው ወጥተዋል።`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not sign out other devices.'
            : 'ሌሎች መሳሪያዎችን ማስወጣት አልተቻለም።',
      );
    } finally {
      setRevokingOthers(false);
    }
  };

  if (!authToken) return null;

  const hasOthers = sessions.some((s) => !s.isCurrent);

  return (
    <View
      style={{
        backgroundColor: HUB_COLORS.card,
        borderWidth: 1,
        borderColor: HUB_COLORS.border,
        borderRadius: 16,
        padding: 15,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14.5, fontWeight: '800', color: HUB_COLORS.ink }}>
            {isEn ? 'Active Devices & Sessions' : 'ክፍት መሳሪያዎች'}
          </Text>
          <Text style={{ fontSize: 11, color: HUB_COLORS.muted, marginTop: 2 }}>
            {isEn
              ? 'Review phones and browsers currently signed into your account.'
              : 'በመለያዎ የገቡ ስልኮችንና ብራውዘሮችን ያስተዳድሩ።'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => void loadSessions()}
          style={{
            borderWidth: 1,
            borderColor: '#E4E4E7',
            borderRadius: 8,
            paddingHorizontal: 9,
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#24242C' }}>
            {isEn ? 'Refresh' : 'አድስ'}
          </Text>
        </TouchableOpacity>
      </View>

      {errorMsg && (
        <View style={{ backgroundColor: '#FEF2F2', borderRadius: 10, padding: 9, borderWidth: 1, borderColor: '#FECACA' }}>
          <Text style={{ fontSize: 11.5, color: '#B91C1C', fontWeight: '600' }}>{errorMsg}</Text>
        </View>
      )}
      {feedback && (
        <View style={{ backgroundColor: '#ECFDF5', borderRadius: 10, padding: 9, borderWidth: 1, borderColor: '#BBF7D0' }}>
          <Text style={{ fontSize: 11.5, color: '#1F7A4D', fontWeight: '600' }}>{feedback}</Text>
        </View>
      )}

      {loading && sessions.length === 0 ? (
        <View style={{ paddingVertical: 12, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={HUB_COLORS.wine} />
        </View>
      ) : sessions.length === 0 ? (
        <Text style={{ fontSize: 11.5, color: HUB_COLORS.muted }}>
          {isEn ? 'No active sessions found.' : 'ምንም ክፍት መሳሪያ አልተገኘም።'}
        </Text>
      ) : (
        <View style={{ gap: 8 }}>
          {sessions.map((sess) => {
            const isBusy = busyId === sess.id;
            return (
              <View
                key={sess.id}
                style={{
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: sess.isCurrent ? '#BBF7D0' : '#ECE8E2',
                  backgroundColor: sess.isCurrent ? '#ECFDF5' : '#FAF8F5',
                  padding: 11,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#24242C' }}>
                      {sess.deviceLabel || (isEn ? 'Belika Session' : 'ቤሊካ መሳሪያ')}
                    </Text>
                    {sess.isCurrent && (
                      <View
                        style={{
                          backgroundColor: '#1F7A4D',
                          borderRadius: 6,
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '700' }}>
                          {isEn ? 'This device' : 'ይህ ስልክ'}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 11, color: '#52525B' }}>
                    {isEn ? 'Signed in:' : 'የገባበት፡'} {hubFormatDateTime(sess.createdAt)}
                  </Text>
                  {sess.lastSeenAt ? (
                    <Text style={{ fontSize: 10.5, color: '#71717A' }}>
                      {isEn ? 'Last active:' : 'የመጨረሻ እንቅስቃሴ፡'} {hubFormatDateTime(sess.lastSeenAt)}
                    </Text>
                  ) : null}
                </View>

                <TouchableOpacity
                  disabled={isBusy}
                  onPress={() => void revokeSession(sess.id)}
                  style={{
                    borderWidth: 1,
                    borderColor: '#FECACA',
                    backgroundColor: '#FFFFFF',
                    borderRadius: 9,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    opacity: isBusy ? 0.6 : 1,
                  }}
                >
                  <Text style={{ color: '#B91C1C', fontSize: 11, fontWeight: '700' }}>
                    {isBusy
                      ? '…'
                      : sess.isCurrent
                        ? isEn ? 'Sign Out' : 'ውጣ'
                        : isEn ? 'Revoke' : 'አውጣ'}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}

      {hasOthers && (
        <TouchableOpacity
          disabled={revokingOthers}
          onPress={() => void revokeOtherSessions()}
          style={{
            borderWidth: 1,
            borderColor: '#D9741F',
            backgroundColor: '#FAF8F5',
            borderRadius: 11,
            paddingVertical: 10,
            alignItems: 'center',
            opacity: revokingOthers ? 0.6 : 1,
          }}
        >
          <Text style={{ color: '#D9741F', fontSize: 12, fontWeight: '800' }}>
            {revokingOthers
              ? isEn ? 'Signing out others…' : 'በማስወጣት ላይ…'
              : isEn ? 'Sign Out All Other Devices' : 'ሁሉንም ሌሎች መሳሪያዎች አውጣ'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
