import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { Language, OrderTimelineEvent } from '../domain';
import { safeFetchJson } from '../proxyApi';
import { COLORS, hubFormatDateTime } from '../themeAndCopy';

type ExpoOrderTimelineProps = {
  apiBaseUrl: string;
  authToken: string | null;
  orderId: string;
  language: Language;
};

type LinkedSupportItem = {
  id: string;
  topic: string;
  message: string;
  reply?: string;
  status: string;
};

export function ExpoOrderTimeline({
  apiBaseUrl,
  authToken,
  orderId,
  language,
}: ExpoOrderTimelineProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [events, setEvents] = useState<OrderTimelineEvent[]>([]);
  const [supportMessages, setSupportMessages] = useState<LinkedSupportItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authToken || !orderId) return;
    let active = true;
    setLoading(true);
    safeFetchJson<{
      events?: OrderTimelineEvent[];
      supportMessages?: LinkedSupportItem[];
    }>(`${base}/api/orders/${encodeURIComponent(orderId)}/timeline`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((data) => {
        if (!active || !data) return;
        setEvents(Array.isArray(data.events) ? data.events : []);
        setSupportMessages(Array.isArray(data.supportMessages) ? data.supportMessages : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authToken, base, orderId]);

  if (!authToken) return null;
  if (loading && events.length === 0) {
    return (
      <View style={{ paddingVertical: 10, alignItems: 'center' }}>
        <ActivityIndicator size="small" color={COLORS.ink} />
      </View>
    );
  }
  if (events.length === 0) return null;

  return (
    <View
      style={{
        marginTop: 12,
        borderWidth: 1,
        borderColor: COLORS.line,
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        padding: 11,
        gap: 8,
      }}
    >
      <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.ink }}>
        {isEn ? 'Order Activity Timeline' : 'የትዕዛዝ ዝርዝር ሂደት'}
      </Text>
      {events.map((ev, idx) => {
        const dotColor =
          ev.status === 'done'
            ? '#1F7A4D'
            : ev.status === 'active'
              ? '#D9741F'
              : ev.status === 'warning'
                ? '#B91C1C'
                : '#A1A1AA';
        return (
          <View
            key={ev.id}
            style={{
              flexDirection: 'row',
              gap: 9,
              alignItems: 'flex-start',
              paddingBottom: idx === events.length - 1 ? 0 : 6,
            }}
          >
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: dotColor,
                marginTop: 4,
              }}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.ink }}>
                {isEn ? ev.title : ev.titleAm || ev.title}
              </Text>
              {ev.detail ? (
                <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 1 }}>{ev.detail}</Text>
              ) : null}
              {ev.timestamp ? (
                <Text style={{ fontSize: 10, color: '#71717A', marginTop: 1 }}>
                  {hubFormatDateTime(ev.timestamp)}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}

      {supportMessages.length > 0 && (
        <View style={{ borderTopWidth: 1, borderTopColor: COLORS.line, paddingTop: 8, gap: 5 }}>
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: COLORS.ink }}>
            {isEn ? 'Linked Support Messages' : 'የተገናኙ የድጋፍ መልዕክቶች'} ({supportMessages.length})
          </Text>
          {supportMessages.map((msg) => (
            <View
              key={msg.id}
              style={{
                backgroundColor: COLORS.sand,
                borderRadius: 6,
                padding: 7,
                gap: 2,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.ink }}>
                {msg.topic} · {msg.status.toUpperCase()}
              </Text>
              <Text style={{ fontSize: 11, color: COLORS.muted }}>{msg.message}</Text>
              {msg.reply ? (
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#1F7A4D' }}>
                  {isEn ? 'Reply:' : 'መልስ፡'} {msg.reply}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
