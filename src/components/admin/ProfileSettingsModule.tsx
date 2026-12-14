import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { AuthUser, Language } from '../../data/belikaCatalog';
import { fileToOptimizedDataUrl, safeReadJsonResponse } from '../../utils/imageHelper';

export interface ProfileSettingsModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken?: string | null;
  embedded?: boolean;
  onUpdateProfile: (
    updated: Partial<AuthUser> & { currentPassword?: string; newPassword?: string },
  ) => Promise<{ ok: boolean; message?: string }>;
  onUserUpdated?: (user: AuthUser) => void;
  onGoToStaff?: () => void;
  onBackToShop?: () => void;
  onSignOut?: () => void;
  onToast: (type: 'info' | 'error', text: string) => void;
}

function formatExecutiveTimestamp(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const datePart = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

function formatShortDate(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const OWNER_CAPABILITIES = [
  { key: 'branches', en: 'All branches (Men, Women, Kids)', am: 'ሁሉም ቅርንጫፎች (ወንድ፣ ሴት፣ ልጆች)' },
  { key: 'approvals', en: 'Approve & publish catalog items', am: 'እቃዎችን ማጽደቅ እና ማተም' },
  { key: 'payments', en: 'Verify bank, Telebirr & Chapa payments', am: 'የባንክ፣ ቴሌብር እና ቻፓ ክፍያ ማረጋገጥ' },
  { key: 'staff', en: 'Manage staff roles & permissions', am: 'የሰራተኞች ሚና እና ፈቃድ አስተዳደር' },
  { key: 'store', en: 'Configure store banks, hero & promos', am: 'የመደብር ባንኮች እና ቅናሾች ማስተካከያ' },
  { key: 'exports', en: 'Export CSV reports & audit downloads', am: 'CSV ሪፖርቶች እና የኦዲት ማውረጃ' },
] as const;

export function ProfileSettingsModule({
  language,
  currentUser,
  authToken,
  embedded = false,
  onUpdateProfile,
  onUserUpdated,
  onGoToStaff,
  onBackToShop,
  onSignOut,
  onToast,
}: ProfileSettingsModuleProps) {
  const isEn = language === 'en';
  const isOwner = currentUser.role === 'owner';
  const minPasswordLen = currentUser.role === 'merchant' ? 6 : 10;

  const [name, setName] = useState(currentUser.name);
  const [jobTitle, setJobTitle] = useState(
    currentUser.jobTitle || (isOwner ? 'Store Owner' : 'Branch Merchant'),
  );
  const [email, setEmail] = useState(currentUser.email ?? '');
  const [phone, setPhone] = useState(currentUser.phone ?? '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl ?? '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  const [savingAvatar, setSavingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Owner email verification state (non-blocking)
  const [verifySending, setVerifySending] = useState(false);
  const [verifyConfirming, setVerifyConfirming] = useState(false);
  const [verifyStepOpen, setVerifyStepOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyTargetEmail, setVerifyTargetEmail] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifyDevCode, setVerifyDevCode] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);

  useEffect(() => {
    setName(currentUser.name);
    setJobTitle(currentUser.jobTitle || (isOwner ? 'Store Owner' : 'Branch Merchant'));
    setEmail(currentUser.email ?? '');
    setPhone(currentUser.phone ?? '');
    setAvatarUrl(currentUser.avatarUrl ?? '');
  }, [
    currentUser.avatarUrl,
    currentUser.email,
    currentUser.jobTitle,
    currentUser.name,
    currentUser.phone,
    isOwner,
  ]);

  const initials = (name || currentUser.name || 'BL')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const lastLoginLabel = formatExecutiveTimestamp(currentUser.lastLoginAt);
  const createdLabel = formatShortDate(currentUser.createdAt);
  const avatarInputId = embedded ? 'embedded-exec-avatar-input' : 'admin-avatar-file-input';

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      onToast(
        'error',
        isEn ? 'Please select a JPG, PNG, or WebP photo.' : 'እባክዎ JPG፣ PNG ወይም WebP ፎቶ ይምረጡ።',
      );
      return;
    }
    const previous = avatarUrl;
    setSavingAvatar(true);
    setInlineError(null);
    try {
      const optimized = await fileToOptimizedDataUrl(file, 320, 0.85);
      setAvatarUrl(optimized);
      const res = await onUpdateProfile({ avatarUrl: optimized });
      if (res.ok) {
        onToast('info', isEn ? 'Profile photo updated.' : 'የመገለጫ ፎቶ ተቀይሯል።');
      } else {
        setAvatarUrl(previous);
        const msg = res.message || (isEn ? 'Could not save profile photo.' : 'ፎቶውን ማስቀመጥ አልተቻለም።');
        setInlineError(msg);
        onToast('error', msg);
      }
    } catch {
      setAvatarUrl(previous);
      onToast('error', isEn ? 'Could not process selected image.' : 'ፎቶውን ማዘጋጀት አልተቻለም።');
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    const previous = avatarUrl;
    setSavingAvatar(true);
    setInlineError(null);
    setAvatarUrl('');
    try {
      const res = await onUpdateProfile({ avatarUrl: '' });
      if (res.ok) {
        onToast('info', isEn ? 'Profile photo removed.' : 'የመገለጫ ፎቶ ተወግዷል።');
      } else {
        setAvatarUrl(previous);
        onToast('error', res.message || (isEn ? 'Could not remove photo.' : 'ፎቶውን ማስወገድ አልተቻለም።'));
      }
    } catch {
      setAvatarUrl(previous);
      onToast('error', isEn ? 'Network error removing photo.' : 'ፎቶውን ማስወገድ አልተቻለም።');
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    if (!name.trim()) {
      const msg = isEn ? 'Display name is required.' : 'ሙሉ ስም ያስፈልጋል።';
      setInlineError(msg);
      onToast('error', msg);
      return;
    }
    setSavingProfile(true);
    try {
      const res = await onUpdateProfile({
        name: name.trim(),
        jobTitle: jobTitle.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        avatarUrl,
      });
      if (res.ok) {
        onToast('info', isEn ? 'Profile details saved.' : 'የመገለጫ መረጃ ተቀምጧል።');
      } else {
        const msg = res.message || (isEn ? 'Could not update profile.' : 'መገለጫውን ማዘመን አልተቻለም።');
        setInlineError(msg);
        onToast('error', msg);
      }
    } catch {
      const msg = isEn ? 'Network error updating profile.' : 'መገለጫውን ማዘመን አልተቻለም።';
      setInlineError(msg);
      onToast('error', msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    if (!currentPassword) {
      const msg = isEn ? 'Enter your current password or PIN.' : 'የአሁኑን የይለፍ ቃል ያስገቡ።';
      setInlineError(msg);
      onToast('error', msg);
      return;
    }
    if (newPassword.length < minPasswordLen) {
      const msg = isEn
        ? `New password must be at least ${minPasswordLen} characters.`
        : `አዲሱ የይለፍ ቃል ቢያንስ ${minPasswordLen} ቁምፊ መሆን አለበት።`;
      setInlineError(msg);
      onToast('error', msg);
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = isEn
        ? 'New password and confirmation do not match.'
        : 'አዲሱ የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም።';
      setInlineError(msg);
      onToast('error', msg);
      return;
    }
    setSavingPassword(true);
    try {
      const res = await onUpdateProfile({
        currentPassword,
        newPassword,
      });
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        onToast('info', isEn ? 'Password updated successfully.' : 'የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል።');
      } else {
        const msg = res.message || (isEn ? 'Password update failed.' : 'የይለፍ ቃል መቀየር አልተቻለም።');
        setInlineError(msg);
        onToast('error', msg);
      }
    } catch {
      const msg = isEn ? 'Network error updating password.' : 'የይለፍ ቃል መቀየር አልተቻለም።';
      setInlineError(msg);
      onToast('error', msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendOwnerVerification = async () => {
    const targetEmail = (verifyTargetEmail || email || currentUser.email || (currentUser.identifier.includes('@') ? currentUser.identifier : '')).trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      const msg = isEn
        ? 'Enter a valid email address first.'
        : 'መጀመሪያ ትክክለኛ ኢሜይል ያስገቡ።';
      setInlineError(msg);
      onToast('error', msg);
      return;
    }
    setInlineError(null);
    setVerifyNotice(null);
    setVerifyDevCode(null);
    setVerifySending(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/auth/owner-email/send-verification', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ email: targetEmail }),
      });
      const parsed = await safeReadJsonResponse<{
        ok?: boolean;
        alreadyVerified?: boolean;
        emailSent?: boolean;
        devCode?: string;
        user?: AuthUser;
        message?: string;
        error?: string;
      }>(res);
      if (!parsed.ok) {
        const msg = parsed.data?.error || parsed.errorText || 'Could not send verification email.';
        setInlineError(msg);
        onToast('error', msg);
        return;
      }
      if (parsed.data?.alreadyVerified && parsed.data.user) {
        onUserUpdated?.(parsed.data.user);
        setVerifyStepOpen(false);
        onToast('info', isEn ? 'Email is already verified.' : 'ኢሜይሉ ቀድሞ ተረጋግጧል።');
        return;
      }
      setVerifyTargetEmail(targetEmail);
      setVerifyStepOpen(true);
      setVerifyCode('');
      setVerifyNotice(parsed.data?.message || `Verification code sent to ${targetEmail}.`);
      if (parsed.data?.devCode) setVerifyDevCode(parsed.data.devCode);
      onToast(
        'info',
        parsed.data?.emailSent
          ? isEn
            ? `Verification email sent to ${targetEmail}.`
            : `የማረጋገጫ ኮድ ወደ ${targetEmail} ተልኳል።`
          : parsed.data?.message || 'Verification requested.',
      );
    } catch {
      onToast('error', isEn ? 'Network error sending verification email.' : 'የኔትወርክ ችግር።');
    } finally {
      setVerifySending(false);
    }
  };

  const handleConfirmOwnerVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = verifyCode.trim();
    if (cleanCode.length !== 6) {
      onToast('error', isEn ? 'Enter the 6-digit verification code.' : 'የ6 አሃዝ ኮድ ያስገቡ።');
      return;
    }
    const targetEmail = (email || currentUser.email || (currentUser.identifier.includes('@') ? currentUser.identifier : '')).trim();
    setInlineError(null);
    setVerifyConfirming(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/auth/owner-email/confirm', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ email: targetEmail, code: cleanCode }),
      });
      const parsed = await safeReadJsonResponse<{
        ok?: boolean;
        user?: AuthUser;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        const msg = parsed.data?.error || parsed.errorText || 'Invalid verification code.';
        setInlineError(msg);
        onToast('error', msg);
        return;
      }
      onUserUpdated?.(parsed.data.user);
      setVerifyStepOpen(false);
      setVerifyTargetEmail(null);
      setVerifyCode('');
      setVerifyNotice(null);
      setVerifyDevCode(null);
      onToast('info', isEn ? 'Owner email verified!' : 'የባለቤት ኢሜይል ተረጋግጧል!');
    } catch {
      onToast('error', isEn ? 'Network error confirming code.' : 'የኔትወርክ ችግር።');
    } finally {
      setVerifyConfirming(false);
    }
  };

  const activePermissions = currentUser.permissions
    ? Object.entries(currentUser.permissions).filter(([, allowed]) => Boolean(allowed))
    : [];

  const branchLabel =
    currentUser.assignedBranch === 'All'
      ? isEn
        ? 'All Shops'
        : 'ሁሉም ቅርንጫፎች'
      : `Belika ${currentUser.assignedBranch}`;

  return (
    <div className={embedded ? 'text-charcoal' : 'min-h-screen bg-background pb-20 text-charcoal'}>
      <div className={embedded ? 'space-y-4' : 'mx-auto max-w-5xl space-y-4 px-4 pt-4 sm:px-6 sm:pt-6'}>
        {/* Desktop/Standalone Inline Page Title (Zero-Pill) */}
        {!embedded && (
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-accent-strong">
                {isEn ? 'Executive Account' : 'የአስተዳዳሪ መለያ'}
                <span className="mx-1.5 text-[#A1A1AA]" aria-hidden="true">·</span>
                <span className="text-[#52525B]">{branchLabel}</span>
              </p>
              <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-charcoal [text-wrap:balance] sm:text-[1.85rem]">
                {isEn ? 'Profile & Security' : 'መገለጫ እና ደህንነት'}
              </h1>
            </div>
            {onBackToShop && (
              <button
                type="button"
                onClick={onBackToShop}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-[#FFFFFF] px-3.5 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{isEn ? 'Storefront' : 'መደብር'}</span>
              </button>
            )}
          </div>
        )}

        {inlineError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
          >
            <span>{inlineError}</span>
            <button
              type="button"
              onClick={() => setInlineError(null)}
              className="shrink-0 whitespace-nowrap font-semibold underline"
            >
              {isEn ? 'Dismiss' : 'ዝጋ'}
            </button>
          </div>
        )}

        {/* Executive Identity Hero Card (Dark Charcoal Anchor) */}
        <section className="overflow-hidden rounded-2xl bg-charcoal p-4 text-white sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <div className="relative h-[68px] w-[68px] shrink-0 sm:h-[76px] sm:w-[76px]">
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-white/10 font-display text-2xl font-bold text-white ring-2 ring-accent/80">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <label
                  htmlFor={avatarInputId}
                  className={`absolute -right-1.5 -bottom-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border-2 border-charcoal bg-accent text-charcoal transition-colors hover:bg-white ${
                    savingAvatar ? 'pointer-events-none opacity-60' : ''
                  }`}
                  title={isEn ? 'Upload profile photo' : 'ፎቶ ይጫኑ'}
                >
                  <Camera className="h-3.5 w-3.5" />
                </label>
                <input
                  id={avatarInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleAvatarSelect(e)}
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-accent">
                  {jobTitle || (isOwner ? 'Store Owner' : 'Branch Merchant')}
                  <span className="mx-1.5 text-white/40" aria-hidden="true">·</span>
                  <span className="text-white/80">{branchLabel}</span>
                </p>
                <h2 className="mt-0.5 truncate font-display text-xl font-bold leading-tight text-white sm:text-2xl">
                  {name || currentUser.name}
                </h2>
                <p className="mt-1 truncate font-mono text-[11px] text-white/75 tabular-nums">
                  {currentUser.email || currentUser.identifier}
                  {currentUser.phone ? ` · ${currentUser.phone}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-col sm:items-end">
              {!embedded && onGoToStaff && (
                <button
                  type="button"
                  onClick={onGoToStaff}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-4 text-xs font-bold text-charcoal transition-colors hover:bg-white sm:flex-none"
                >
                  <span>{isEn ? 'Open Admin Studio' : 'ስቱዲዮ ክፈት'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
              {avatarUrl && (
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => void handleRemoveAvatar()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Remove photo' : 'ፎቶ አስወግድ'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-white/70 tabular-nums">
            <span className={currentUser.emailVerified === true ? 'font-medium text-[#6EE7B7]' : ''}>
              {currentUser.emailVerified === true
                ? isEn
                  ? 'Verified account'
                  : 'የተረጋገጠ መለያ'
                : isEn
                  ? 'Email unverified'
                  : 'ኢሜይል አልተረጋገጠም'}
            </span>
            {lastLoginLabel && (
              <span>
                {isEn ? 'Last sign-in' : 'የመጨረሻ መግቢያ'} {lastLoginLabel}
              </span>
            )}
          </div>
        </section>

        {/* Main 2-Column Desktop Grid / Clean Collapsible Mobile Stack */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          {/* Left Column (7/12): Collapsible Identity & Security Settings */}
          <div className="space-y-3 lg:col-span-7">
            {/* Personal & Contact Details (Collapsible Row) */}
            <section className="overflow-hidden rounded-xl border border-border bg-[#FFFFFF]">
              <button
                type="button"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((prev) => !prev)}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background text-charcoal">
                    <User className="h-4 w-4 text-accent-strong" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-snug text-charcoal">
                      {isEn ? 'Personal & Contact Details' : 'የግል እና የመገናኛ መረጃ'}
                    </h3>
                    <p className="mt-0.5 break-words text-xs leading-snug text-[#71717A]">
                      {name || currentUser.name} · {email || phone || currentUser.identifier}
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-strong">
                  <span>{detailsOpen ? (isEn ? 'Close' : 'ዝጋ') : isEn ? 'Edit' : 'አስተካክል'}</span>
                  {detailsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              {detailsOpen && (
                <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3.5 border-t border-border p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`${avatarInputId}-name`}
                      className="block text-xs font-medium text-[#52525B]"
                    >
                      {isEn ? 'Full Name' : 'ሙሉ ስም'}
                    </label>
                    <div className="relative mt-1">
                      <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                      <input
                        id={`${avatarInputId}-name`}
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        className="min-h-[44px] w-full rounded-lg border border-border bg-background py-2 pr-3 pl-9 text-sm text-charcoal transition-colors focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`${avatarInputId}-title`}
                      className="block text-xs font-medium text-[#52525B]"
                    >
                      {isEn ? 'Role Title' : 'የስራ መደብ'}
                    </label>
                    <div className="relative mt-1">
                      <ShieldCheck className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                      <input
                        id={`${avatarInputId}-title`}
                        type="text"
                        value={jobTitle}
                        onChange={(e) => setJobTitle(e.target.value)}
                        placeholder={isOwner ? 'Store Owner' : 'Branch Lead'}
                        className="min-h-[44px] w-full rounded-lg border border-border bg-background py-2 pr-3 pl-9 text-sm text-charcoal transition-colors focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`${avatarInputId}-email`}
                      className="block text-xs font-medium text-[#52525B]"
                    >
                      {isEn ? 'Email Address' : 'ኢሜይል'}
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                      <input
                        id={`${avatarInputId}-email`}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="belika.onlinestore@gmail.com"
                        className="min-h-[44px] w-full rounded-lg border border-border bg-background py-2 pr-3 pl-9 font-mono text-xs text-charcoal transition-colors focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`${avatarInputId}-phone`}
                      className="block text-xs font-medium text-[#52525B]"
                    >
                      {isEn ? 'Phone Number' : 'ስልክ ቁጥር'}
                    </label>
                    <div className="relative mt-1">
                      <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                      <input
                        id={`${avatarInputId}-phone`}
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+251 9..."
                        className="min-h-[44px] w-full rounded-lg border border-border bg-background py-2 pr-3 pl-9 font-mono text-xs text-charcoal transition-colors focus:border-accent-strong focus:bg-white focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5">
                  <p className="text-[11px] text-[#71717A]">
                    {isEn ? 'Login ID:' : 'መግቢያ፦'}{' '}
                    <span className="font-mono font-semibold text-charcoal">
                      {currentUser.identifier}
                    </span>
                  </p>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-charcoal px-5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {savingProfile
                        ? isEn
                          ? 'Saving…'
                          : 'በማስቀመጥ ላይ…'
                        : isEn
                          ? 'Save Profile'
                          : 'መገለጫ አስቀምጥ'}
                    </span>
                  </button>
                </div>
              </form>
              )}
            </section>

            {/* Security & Password / PIN (Collapsible Row) */}
            <section className="overflow-hidden rounded-xl border border-border bg-[#FFFFFF]">
              <button
                type="button"
                aria-expanded={securityOpen}
                onClick={() => setSecurityOpen((prev) => !prev)}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background text-charcoal">
                    <KeyRound className="h-4 w-4 text-accent-strong" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-snug text-charcoal">
                      {isEn ? 'Password & Security' : 'የይለፍ ቃል እና ደህንነት'}
                    </h3>
                    <p className="mt-0.5 text-xs leading-snug text-[#71717A]">
                      {isOwner
                        ? isEn
                          ? 'Update Owner password (10+ characters)'
                          : 'የባለቤት የይለፍ ቃል ይቀይሩ (10+ ቁምፊ)'
                        : isEn
                          ? 'Update merchant password or quick PIN (6+ chars)'
                          : 'የይለፍ ቃል ወይም PIN ይቀይሩ (6+ ቁምፊ)'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-strong">
                  <span>{securityOpen ? (isEn ? 'Close' : 'ዝጋ') : isEn ? 'Update' : 'ቀይር'}</span>
                  {securityOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              {securityOpen && (
              <form onSubmit={(e) => void handleSavePassword(e)} className="space-y-3.5 border-t border-border p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor={`${avatarInputId}-curpw`}
                      className="block text-xs font-medium text-[#52525B]"
                    >
                      {isEn ? 'Current Password' : 'የአሁኑ የይለፍ ቃል'}
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]" />
                      <input
                        id={`${avatarInputId}-curpw`}
                        type={showCurrentPw ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••"
                        autoComplete="current-password"
                        className="min-h-[44px] w-full rounded-lg border border-border bg-background py-2 pr-9 pl-9 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        aria-label={showCurrentPw ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-[#71717A] hover:text-charcoal"
                      >
                        {showCurrentPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`${avatarInputId}-newpw`}
                      className="block text-xs font-medium text-[#52525B]"
                    >
                      {isEn ? 'New Password' : 'አዲስ የይለፍ ቃል'}
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]" />
                      <input
                        id={`${avatarInputId}-newpw`}
                        type={showNewPw ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={isEn ? `${minPasswordLen}+ characters` : `${minPasswordLen}+ ቁምፊ`}
                        autoComplete="new-password"
                        className="min-h-[44px] w-full rounded-lg border border-border bg-background py-2 pr-9 pl-9 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-[#71717A] hover:text-charcoal"
                      >
                        {showNewPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`${avatarInputId}-confpw`}
                      className="block text-xs font-medium text-[#52525B]"
                    >
                      {isEn ? 'Confirm New' : 'አዲሱን ያረጋግጡ'}
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]" />
                      <input
                        id={`${avatarInputId}-confpw`}
                        type={showNewPw ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={isEn ? 'Repeat new' : 'ድጋሚ ያስገቡ'}
                        autoComplete="new-password"
                        className="min-h-[44px] w-full rounded-lg border border-border bg-background py-2 pr-3 pl-9 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end border-t border-border pt-3.5">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-charcoal bg-background px-4 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong hover:bg-accent-soft hover:text-accent-strong disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-accent-strong" />
                    <span>
                      {savingPassword
                        ? isEn
                          ? 'Updating…'
                          : 'በማዘመን ላይ…'
                        : isEn
                          ? 'Update Password'
                          : 'የይለፍ ቃል ቀይር'}
                    </span>
                  </button>
                </div>
              </form>
              )}
            </section>
          </div>

          {/* Right Column (5/12): Account Record & Clean Permissions Ledger */}
          <div className="space-y-4 lg:col-span-5">
            {/* Real Account Record */}
            <section className="rounded-xl border border-border bg-[#FFFFFF] p-4 sm:p-5">
              <h3 className="border-b border-border pb-2.5 text-sm font-semibold text-charcoal">
                {isEn ? 'Account Record' : 'የመለያ መዝገብ'}
              </h3>
              <dl className="divide-y divide-[#F1ECE6] text-xs">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#71717A]">{isEn ? 'Role' : 'ሚና'}</dt>
                  <dd className="font-semibold text-charcoal">
                    {isOwner
                      ? isEn
                        ? 'Owner Admin'
                        : 'ባለቤት አስተዳዳሪ'
                      : isEn
                        ? 'Branch Merchant'
                        : 'የቅርንጫፍ ነጋዴ'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#71717A]">{isEn ? 'Branch Scope' : 'ቅርንጫፍ'}</dt>
                  <dd className="font-medium text-charcoal">{branchLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#71717A]">{isEn ? 'Department' : 'ክፍል'}</dt>
                  <dd className="font-medium text-charcoal">
                    {currentUser.department ?? (isEn ? 'Operations' : 'ኦፕሬሽን')}
                  </dd>
                </div>
                <div className="flex flex-col gap-2 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#71717A]">{isEn ? 'Email Status' : 'የኢሜይል ሁኔታ'}</dt>
                    <dd
                      className={`inline-flex items-center gap-1 font-semibold ${
                        currentUser.emailVerified === true ? 'text-success' : 'text-[#52525B]'
                      }`}
                    >
                      {currentUser.emailVerified === true ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                          <span>{isEn ? 'Verified' : 'ተረጋግጧል'}</span>
                        </>
                      ) : (
                        <span>{isEn ? 'Not verified' : 'አልተረጋገጠም'}</span>
                      )}
                    </dd>
                  </div>
                  {isOwner && currentUser.emailVerified !== true && (
                    <div className="rounded-lg border border-border bg-background p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[#52525B]">
                          {isEn
                            ? 'Optional: confirm your owner email. Login stays active.'
                            : 'ኢሜይልዎን ያረጋግጡ። መግቢያ አይታገድም።'}
                        </span>
                        <button
                          type="button"
                          disabled={verifySending}
                          onClick={() => void handleSendOwnerVerification()}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-charcoal bg-white px-2.5 text-[11px] font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong disabled:opacity-50"
                        >
                          <Mail className="h-3 w-3" />
                          <span>
                            {verifySending
                              ? isEn
                                ? 'Sending…'
                                : 'በመላክ ላይ…'
                              : verifyStepOpen
                                ? isEn
                                  ? 'Resend code'
                                  : 'ኮድ ድጋሚ ላክ'
                                : isEn
                                  ? 'Send verification email'
                                  : 'የማረጋገጫ ኢሜይል ላክ'}
                          </span>
                        </button>
                      </div>
                      {verifyNotice && (
                        <p className="text-[11px] text-[#52525B]">{verifyNotice}</p>
                      )}
                      {verifyDevCode && (
                        <p className="font-mono text-[11px] font-bold text-accent-strong">
                          [Dev Code]: {verifyDevCode}
                        </p>
                      )}
                      {verifyStepOpen && (
                        <form
                          onSubmit={(e) => void handleConfirmOwnerVerification(e)}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={verifyCode}
                            onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder={isEn ? '6-digit code' : 'የ6 አሃዝ ኮድ'}
                            className="min-h-[34px] flex-1 rounded-md border border-border bg-white px-2.5 font-mono text-xs tracking-[0.2em] text-charcoal focus:border-accent-strong focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={verifyConfirming || verifyCode.length !== 6}
                            className="inline-flex min-h-[34px] items-center rounded-md bg-charcoal px-3 text-[11px] font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                          >
                            {verifyConfirming
                              ? isEn
                                ? 'Verifying…'
                                : 'በማረጋገጥ ላይ…'
                              : isEn
                                ? 'Confirm'
                                : 'አረጋግጥ'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
                {lastLoginLabel && (
                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <dt className="text-[#71717A]">{isEn ? 'Last Sign-In' : 'የመጨረሻ መግቢያ'}</dt>
                    <dd className="font-mono text-[11px] text-charcoal tabular-nums">
                      {lastLoginLabel}
                    </dd>
                  </div>
                )}
                {createdLabel && (
                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <dt className="text-[#71717A]">{isEn ? 'Created' : 'የተፈጠረበት'}</dt>
                    <dd className="font-mono text-[11px] text-charcoal tabular-nums">
                      {createdLabel}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* Unboxed Permissions Ledger (Zero Pill Spam) */}
            <section className="rounded-xl border border-border bg-[#FFFFFF] p-4 sm:p-5">
              <div className="border-b border-border pb-2.5">
                <h3 className="text-sm font-semibold text-charcoal">
                  {isEn ? 'Access & Permissions' : 'ፈቃዶች እና መዳረሻ'}
                </h3>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  {isOwner
                    ? isEn
                      ? 'Full executive authority across all branches.'
                      : 'በሁሉም ቅርንጫፎች ላይ ሙሉ ፈቃድ።'
                    : isEn
                      ? `${activePermissions.length} explicit capabilities enabled.`
                      : `${activePermissions.length} የተሰጡ ፈቃዶች።`}
                </p>
              </div>
              <ul className="mt-2 divide-y divide-[#F1ECE6] text-xs">
                {isOwner ? (
                  OWNER_CAPABILITIES.map((cap) => (
                    <li key={cap.key} className="flex items-center gap-2.5 py-2 text-charcoal">
                      <Check className="h-3.5 w-3.5 shrink-0 text-success" />
                      <span>{isEn ? cap.en : cap.am}</span>
                    </li>
                  ))
                ) : activePermissions.length > 0 ? (
                  activePermissions.map(([perm]) => (
                    <li key={perm} className="flex items-center gap-2.5 py-2 capitalize text-charcoal">
                      <Check className="h-3.5 w-3.5 shrink-0 text-accent-strong" />
                      <span>{perm.replace(/_/g, ' ')}</span>
                    </li>
                  ))
                ) : (
                  <li className="py-2.5 text-[#71717A]">
                    {isEn ? 'Standard branch merchant access.' : 'መደበኛ የቅርንጫፍ ነጋዴ መዳረሻ።'}
                  </li>
                )}
              </ul>
            </section>

            {/* Clean Sign-Out Footer Action */}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
              >
                <LogOut className="h-4 w-4" />
                <span>{isEn ? 'Sign Out of Account' : 'ከመለያ ውጣ'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
