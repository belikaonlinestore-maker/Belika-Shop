import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  MessageSquare,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react';
import {
  Language,
  LoyaltyAccountSummary,
  OrderTimelineEvent,
  REFERRAL_BONUS_REFEREE,
  REFERRAL_BONUS_REFERRER,
} from '../data/belikaCatalog';

interface CustomerLoyaltyPanelProps {
  language: Language;
  authToken?: string | null;
}

export function CustomerLoyaltyPanel({ language, authToken }: CustomerLoyaltyPanelProps) {
  const isEn = language === 'en';
  const [summary, setSummary] = useState<LoyaltyAccountSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [refInput, setRefInput] = useState('');
  const [applyingRef, setApplyingRef] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const loadLoyalty = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/customer/loyalty', {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        setSummary((await res.json()) as LoyaltyAccountSummary);
      }
    } catch {
      // ignore offline
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    loadLoyalty();
  }, [loadLoyalty]);

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1600);
  };

  const handleRedeem = async (rewardId: string) => {
    setRedeemingId(rewardId);
    setFeedback(null);
    try {
      const res = await fetch('/api/customer/loyalty/redeem', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({ rewardId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Could not redeem reward.' });
        return;
      }
      if (data.loyalty) setSummary(data.loyalty as LoyaltyAccountSummary);
      setFeedback({
        type: 'ok',
        text: isEn
          ? `Voucher ${data.voucher?.code} created! Apply it at checkout.`
          : `ቫውቸር ${data.voucher?.code} ተፈጥሯል! በክፍያ ጊዜ ይጠቀሙበት።`,
      });
    } catch {
      setFeedback({ type: 'err', text: isEn ? 'Network error.' : 'የኔትወርክ ስህተት።' });
    } finally {
      setRedeemingId(null);
    }
  };

  const handleApplyReferral = async () => {
    const code = refInput.trim().toUpperCase();
    if (!code) return;
    setApplyingRef(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/customer/referral/apply', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Invalid referral code.' });
        return;
      }
      if (data.loyalty) setSummary(data.loyalty as LoyaltyAccountSummary);
      setRefInput('');
      setFeedback({
        type: 'ok',
        text: isEn
          ? `Bonus credited! +${data.bonusPoints ?? REFERRAL_BONUS_REFEREE} reward points added.`
          : `ጉርሻ ተጨምሯል! +${data.bonusPoints ?? REFERRAL_BONUS_REFEREE} የሽልማት ነጥብ አግኝተዋል።`,
      });
    } catch {
      setFeedback({ type: 'err', text: isEn ? 'Network error.' : 'የኔትወርክ ስህተት።' });
    } finally {
      setApplyingRef(false);
    }
  };

  if (loading) {
    return (
      <div className="animate-pulse rounded-[4px] border border-[#ECE8E2] bg-white p-4">
        <div className="h-4 w-36 rounded bg-[#ECE8E2]" />
        <div className="mt-3 h-14 rounded bg-[#FAF8F5]" />
      </div>
    );
  }
  if (!summary) return null;

  return (
    <div className="rounded-[4px] border border-[#ECE8E2] bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECE8E2] pb-3">
        <div>
          <div className="flex items-center gap-1.5">
            <Award className="h-4 w-4 text-[#D9741F]" />
            <span className="text-[11px] font-bold tracking-wider text-[#D9741F] uppercase">
              {isEn ? 'BELIKA REWARDS' : 'የቤሊካ ሽልማት'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-[#24242C]">
              {summary.points.toLocaleString('en-US')}
            </span>
            <span className="text-xs font-medium text-[#52525B]">
              {isEn ? 'available pts' : 'ያሉ ነጥቦች'}
            </span>
            <span className="rounded-[2px] bg-[#24242C] px-2 py-0.5 text-[10px] font-bold text-white uppercase">
              {isEn ? summary.tier.name : summary.tier.nameAm} · {summary.tier.earnMultiplier}×
            </span>
          </div>
          <p className="mt-1 text-xs text-[#52525B]">
            {isEn ? summary.tier.perk : summary.tier.perkAm}
          </p>
        </div>

        <div className="text-right">
          <p className="text-[11px] text-[#52525B]">
            {isEn ? 'Lifetime' : 'ጠቅላላ'}: {summary.lifetimePoints.toLocaleString('en-US')} pts
          </p>
          <p className="text-[11px] text-[#1F7A4D]">
            <Users className="mr-1 inline h-3 w-3" />
            {summary.referralsCount} {isEn ? 'referrals' : 'ግብዣዎች'}
          </p>
        </div>
      </div>

      {/* Tier Progress */}
      {summary.nextTier && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] text-[#52525B]">
            <span>{isEn ? summary.tier.name : summary.tier.nameAm}</span>
            <span>
              {summary.pointsToNext.toLocaleString('en-US')}{' '}
              {isEn
                ? `pts to ${summary.nextTier.name}`
                : `ነጥብ ወደ ${summary.nextTier.nameAm}`}
            </span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#ECE8E2]">
            <div
              className="h-full rounded-full bg-[#D9741F] transition-all duration-300"
              style={{ width: `${summary.progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`mt-3 rounded-[3px] border px-3 py-2 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#1F7A4D]/30 bg-[#1F7A4D]/10 text-[#1F7A4D]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Personal Active Vouchers */}
      {summary.personalVouchers.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="flex items-center gap-1 text-[11px] font-bold text-[#24242C] uppercase">
            <Tag className="h-3 w-3 text-[#D9741F]" />
            {isEn ? 'Your Personal Vouchers' : 'የእርስዎ ልዩ ቫውቸሮች'}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {summary.personalVouchers.map((v) => (
              <div
                key={v.code}
                className="flex items-center justify-between gap-2 rounded-[3px] border border-dashed border-[#D9741F] bg-[#FAF8F5] px-2.5 py-2"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-[#24242C]">{v.code}</p>
                  <p className="truncate text-[11px] text-[#52525B]">
                    {isEn ? v.label : v.labelAm}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(v.code)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[#ECE8E2] bg-white px-2 py-1 text-[11px] font-semibold text-[#24242C] hover:border-[#D9741F]"
                >
                  {copiedCode === v.code ? <Check className="h-3 w-3 text-[#1F7A4D]" /> : <Copy className="h-3 w-3" />}
                  {copiedCode === v.code ? (isEn ? 'Copied' : 'ተቀድቷል') : isEn ? 'Copy' : 'ቅዳ'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Redeem Points */}
      <div className="mt-4">
        <p className="flex items-center gap-1 text-[11px] font-bold text-[#24242C] uppercase">
          <Gift className="h-3 w-3 text-[#D9741F]" />
          {isEn ? 'Redeem Reward Vouchers' : 'ነጥቦችን ወደ ቫውቸር ይለውጡ'}
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {summary.rewardOptions.map((opt) => {
            const canAfford = summary.points >= opt.pointsCost;
            return (
              <div
                key={opt.id}
                className="flex flex-col justify-between rounded-[3px] border border-[#ECE8E2] bg-[#FAF8F5] p-2.5"
              >
                <div>
                  <p className="text-xs font-bold text-[#24242C]">{opt.pointsCost} pts</p>
                  <p className="mt-0.5 text-[11px] text-[#52525B]">
                    {isEn ? opt.label : opt.labelAm}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canAfford || redeemingId === opt.id}
                  onClick={() => handleRedeem(opt.id)}
                  className={`mt-2 w-full rounded-[2px] px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    canAfford
                      ? 'bg-[#24242C] text-white hover:bg-[#D9741F]'
                      : 'cursor-not-allowed bg-[#ECE8E2] text-[#71717A]'
                  }`}
                >
                  {redeemingId === opt.id
                    ? isEn
                      ? 'Redeeming…'
                      : 'በመለወጥ ላይ…'
                    : canAfford
                      ? isEn
                        ? 'Redeem'
                        : 'ለውጥ'
                      : isEn
                        ? `Need ${opt.pointsCost - summary.points} more`
                        : `${opt.pointsCost - summary.points} ይቀራል`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Referral Box */}
      <div className="mt-4 grid gap-3 border-t border-[#ECE8E2] pt-3 sm:grid-cols-2">
        <div className="rounded-[3px] border border-[#ECE8E2] bg-[#FAF8F5] p-2.5">
          <p className="text-[11px] font-bold text-[#24242C]">
            {isEn
              ? `Invite Friends (+${REFERRAL_BONUS_REFERRER} pts)`
              : `ጓደኛ ይጋብዙ (+${REFERRAL_BONUS_REFERRER} ነጥብ)`}
          </p>
          <p className="mt-0.5 text-[11px] text-[#52525B]">
            {isEn
              ? `Friends also get +${REFERRAL_BONUS_REFEREE} pts instantly.`
              : `ጓደኛዎም +${REFERRAL_BONUS_REFEREE} ነጥብ ያገኛሉ።`}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 truncate rounded-[2px] border border-[#ECE8E2] bg-white px-2 py-1 font-mono text-xs font-bold text-[#24242C]">
              {summary.referralCode}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(summary.referralCode)}
              className="inline-flex items-center gap-1 rounded-[2px] bg-[#24242C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#D9741F]"
            >
              {copiedCode === summary.referralCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedCode === summary.referralCode ? (isEn ? 'Copied' : 'ተቀድቷል') : isEn ? 'Copy' : 'ቅዳ'}
            </button>
          </div>
        </div>

        {!summary.referredByApplied ? (
          <div className="rounded-[3px] border border-[#ECE8E2] bg-[#FAF8F5] p-2.5">
            <p className="text-[11px] font-bold text-[#24242C]">
              {isEn ? 'Have a friend’s referral code?' : 'የጓደኛ ግብዣ ኮድ አለዎት?'}
            </p>
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={refInput}
                onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                placeholder="BEL-A1B2C3"
                className="min-w-0 flex-1 rounded-[2px] border border-[#ECE8E2] bg-white px-2 py-1 font-mono text-xs text-[#24242C] focus:border-[#D9741F] focus:outline-none"
              />
              <button
                type="button"
                disabled={applyingRef || refInput.trim().length < 5}
                onClick={handleApplyReferral}
                className="shrink-0 rounded-[2px] bg-[#D9741F] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
              >
                {applyingRef ? '…' : isEn ? 'Apply' : 'ተግብር'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-[3px] border border-[#1F7A4D]/25 bg-[#1F7A4D]/5 p-2.5 text-xs text-[#1F7A4D]">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              {isEn ? 'Referral welcome bonus applied!' : 'የግብዣ እንኳን ደህና መጡ ጉርሻ ተተግብሯል!'}
            </span>
          </div>
        )}
      </div>

      {/* Points History Toggle */}
      {summary.history.length > 0 && (
        <div className="mt-3 border-t border-[#ECE8E2] pt-2.5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="text-xs font-semibold text-[#D9741F] hover:underline"
          >
            {showHistory
              ? isEn
                ? 'Hide points history'
                : 'የነጥብ ታሪክ ደብቅ'
              : isEn
                ? `View points history (${summary.history.length})`
                : `የነጥብ ታሪክ ይመልከቱ (${summary.history.length})`}
          </button>
          {showHistory && (
            <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
              {summary.history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-[2px] bg-[#FAF8F5] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#24242C]">
                      {isEn ? entry.description : entry.descriptionAm}
                    </p>
                    <p className="text-[10px] text-[#71717A]">
                      {new Date(entry.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-bold ${
                      entry.pointsDelta >= 0 ? 'text-[#1F7A4D]' : 'text-[#D9741F]'
                    }`}
                  >
                    {entry.pointsDelta >= 0 ? `+${entry.pointsDelta}` : entry.pointsDelta} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface OrderTimelineWidgetProps {
  orderId: string;
  language: Language;
  authToken?: string | null;
  onMessageSupport?: (orderId: string) => void;
}

export function OrderTimelineWidget({
  orderId,
  language,
  authToken,
  onMessageSupport,
}: OrderTimelineWidgetProps) {
  const isEn = language === 'en';
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [events, setEvents] = useState<OrderTimelineEvent[]>([]);
  const [supportCount, setSupportCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    fetch(`/api/orders/${encodeURIComponent(orderId)}/timeline`, {
      headers,
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setEvents(Array.isArray(data.events) ? data.events : []);
        setSupportCount(Array.isArray(data.supportMessages) ? data.supportMessages.length : 0);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, orderId, authToken]);

  return (
    <div className="mt-2 border-t border-[#ECE8E2] pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D9741F] hover:underline"
        >
          <Clock className="h-3 w-3" />
          {open
            ? isEn
              ? 'Hide detailed timeline'
              : 'ዝርዝር የጊዜ መስመር ደብቅ'
            : isEn
              ? 'View visual tracking timeline'
              : 'ዝርዝር የትዕዛዝ ጉዞ ይመልከቱ'}
        </button>
        {onMessageSupport && (
          <button
            type="button"
            onClick={() => onMessageSupport(orderId)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#24242C] hover:text-[#D9741F]"
          >
            <MessageSquare className="h-3 w-3" />
            {isEn ? 'Order help' : 'ድጋፍ'}
            {supportCount > 0 ? ` (${supportCount})` : ''}
          </button>
        )}
      </div>

      {open && (
        <div className="mt-2.5 space-y-2 rounded-[3px] border border-[#ECE8E2] bg-[#FAF8F5] p-3">
          {loading ? (
            <p className="text-[11px] text-[#52525B]">
              {isEn ? 'Loading tracking history…' : 'ታሪክ በመጫን ላይ…'}
            </p>
          ) : (
            <ol className="relative space-y-2.5 border-l-2 border-[#ECE8E2] pl-4">
              {events.map((ev) => (
                <li key={ev.id} className="relative">
                  <span
                    className={`absolute top-0.5 -left-[22px] flex h-3.5 w-3.5 items-center justify-center rounded-full border bg-white ${
                      ev.status === 'done'
                        ? 'border-[#1F7A4D] text-[#1F7A4D]'
                        : ev.status === 'warning'
                          ? 'border-red-600 text-red-600'
                          : ev.status === 'active'
                            ? 'border-[#D9741F] text-[#D9741F]'
                            : 'border-[#A1A1AA] text-[#A1A1AA]'
                    }`}
                  >
                    {ev.status === 'done' ? (
                      <CheckCircle2 className="h-2.5 w-2.5" />
                    ) : ev.status === 'warning' ? (
                      <AlertTriangle className="h-2.5 w-2.5" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    )}
                  </span>
                  <div className="flex flex-wrap items-baseline justify-between gap-1">
                    <p
                      className={`text-xs font-semibold ${
                        ev.status === 'pending' ? 'text-[#71717A]' : 'text-[#24242C]'
                      }`}
                    >
                      {isEn ? ev.title : ev.titleAm}
                    </p>
                    {ev.timestamp && (
                      <span className="text-[10px] text-[#71717A]">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    )}
                  </div>
                  {ev.detail && <p className="text-[11px] text-[#52525B]">{ev.detail}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
