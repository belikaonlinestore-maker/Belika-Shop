import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import {
  AuthUser,
  Language,
} from '../../data/belikaCatalog';
import { fileToOptimizedDataUrl } from '../../utils/imageHelper';

export interface ProfileSettingsModuleProps {
  language: Language;
  currentUser: AuthUser;
  onUpdateProfile: (
    updated: Partial<AuthUser> & { currentPassword?: string; newPassword?: string },
  ) => Promise<{ ok: boolean; message?: string }>;
  onToast: (type: 'info' | 'error', text: string) => void;
}

export function ProfileSettingsModule({
  language,
  currentUser,
  onUpdateProfile,
  onToast,
}: ProfileSettingsModuleProps) {
  const isOwner = currentUser.role === 'owner';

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

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const initials = (name || currentUser.name || 'BL')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const optimized = await fileToOptimizedDataUrl(file, 320, 0.85);
      setAvatarUrl(optimized);
      const res = await onUpdateProfile({ avatarUrl: optimized });
      if (res.ok) {
        onToast('info', language === 'en' ? 'Profile photo updated.' : 'የመገለጫ ፎቶ ተቀይሯል።');
      } else {
        onToast('error', res.message || 'Could not save profile photo.');
      }
    } catch {
      onToast('error', 'Could not process selected image.');
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUrl('');
    const res = await onUpdateProfile({ avatarUrl: '' });
    if (res.ok) {
      onToast('info', 'Profile photo removed.');
    } else {
      onToast('error', res.message || 'Could not remove photo.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast('error', 'Display name is required.');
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
        onToast(
          'info',
          language === 'en' ? 'Profile details saved.' : 'የመገለጫ መረጃ ተቀምጧል።',
        );
      } else {
        onToast('error', res.message || 'Could not update profile.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      onToast('error', 'Enter your current password or PIN.');
      return;
    }
    if (newPassword.length < 4) {
      onToast('error', 'New password / PIN must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onToast('error', 'New password and confirmation do not match.');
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
        onToast('info', 'Password / PIN updated successfully.');
      } else {
        onToast('error', res.message || 'Password update failed.');
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const activePermissions = currentUser.permissions
    ? Object.entries(currentUser.permissions).filter(([, allowed]) => Boolean(allowed))
    : [];

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-24 text-[#242024]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto max-w-4xl">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-[#70243A]" />
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#70243A]">
              {language === 'en' ? 'Account Profile' : 'የመለያ መገለጫ'}
            </span>
          </div>
          <h1 className="text-lg font-bold tracking-tight text-[#242024] sm:text-xl">
            {language === 'en' ? 'My Profile & Security' : 'የግል መገለጫ እና ደህንነት'}
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-5 px-4 pt-4 sm:px-6">
        {/* Profile Banner Card + Avatar Upload */}
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(36, 32, 36,0.04)]">
          <div className="h-24 bg-gradient-to-r from-[#242024] via-[#27272A] to-[#57192C]" />
          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
            <div className="-mt-12 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <div className="relative">
                  <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-[#FFFFFF] bg-[#F0E4E7] text-2xl font-extrabold text-[#70243A] shadow-md">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
                    ) : (
                      initials
                    )}
                  </div>
                  <label
                    htmlFor="admin-avatar-file-input"
                    className="absolute -right-1.5 -bottom-1.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-white bg-[#70243A] text-white shadow transition-colors hover:bg-[#57192C]"
                    title="Upload Profile Photo"
                  >
                    <Camera className="h-4 w-4" />
                  </label>
                  <input
                    id="admin-avatar-file-input"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleAvatarSelect(e)}
                  />
                </div>

                <div className="pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#242024]">{name}</h2>
                    <span className="rounded-full border border-[#E4CDD3] bg-[#F0E4E7] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#70243A]">
                      {isOwner ? 'Owner Admin' : 'Branch Merchant'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    {jobTitle} · {currentUser.assignedBranch} Branch ·{' '}
                    <span className="font-mono">{currentUser.identifier}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveAvatar()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove Photo</span>
                  </button>
                )}
                <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#DCFCE7] px-3 text-xs font-bold text-[#166534]">
                  <span className="h-2 w-2 rounded-full bg-[#166534]" />
                  <span>Active Session</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Personal Details Form */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] sm:p-6">
          <div className="border-b border-[#E5E7EB] pb-3.5">
            <h3 className="text-sm font-bold text-[#242024]">
              {language === 'en' ? 'Personal & Contact Details' : 'የግል እና የመገናኛ መረጃ'}
            </h3>
            <p className="mt-0.5 text-xs text-[#71717A]">
              {language === 'en'
                ? 'Shown across Workspace tasks, audit logs, and team directories.'
                : 'በስራ ማዕከል እና በሰራተኞች ማውጫ ላይ የሚታይ መረጃ።'}
            </p>
          </div>

          <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#52525B]">Full Name</label>
                <div className="relative mt-1">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] py-2 pr-3 pl-10 text-xs font-medium text-[#242024] focus:border-[#70243A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#52525B]">Role Title</label>
                <div className="relative mt-1">
                  <ShieldCheck className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Store Owner / Branch Lead"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] py-2 pr-3 pl-10 text-xs font-medium text-[#242024] focus:border-[#70243A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#52525B]">Email Address</label>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="belika.onlinestore@gmail.com"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] py-2 pr-3 pl-10 font-mono text-xs text-[#242024] focus:border-[#70243A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#52525B]">Phone Number</label>
                <div className="relative mt-1">
                  <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+251 9..."
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] py-2 pr-3 pl-10 font-mono text-xs text-[#242024] focus:border-[#70243A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4">
              <div className="text-[11px] text-[#71717A]">
                Login ID: <span className="font-mono font-semibold text-[#242024]">{currentUser.identifier}</span> ·{' '}
                Department: <span className="font-semibold text-[#242024]">{currentUser.department ?? 'Operations'}</span>
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#70243A] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#57192C] disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{savingProfile ? 'Saving…' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Security & Password / PIN Change */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] sm:p-6">
          <div className="flex items-center gap-2.5 border-b border-[#E5E7EB] pb-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0E4E7] text-[#70243A]">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#242024]">Security & Password</h3>
              <p className="text-xs text-[#71717A]">Update your account password or quick staff PIN.</p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSavePassword(e)} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[#52525B]">Current Password / PIN</label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] py-2 pr-3 pl-10 text-xs text-[#242024] focus:border-[#70243A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#52525B]">New Password / PIN</label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 4 characters"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] py-2 pr-3 pl-10 text-xs text-[#242024] focus:border-[#70243A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#52525B]">Confirm New</label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] py-2 pr-3 pl-10 text-xs text-[#242024] focus:border-[#70243A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-4 text-xs font-semibold text-[#242024] transition-colors hover:border-[#70243A] hover:bg-[#F0E4E7] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4 text-[#70243A]" />
                <span>{savingPassword ? 'Updating…' : 'Update Password / PIN'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Active Permissions Summary */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] sm:p-6">
          <h3 className="text-sm font-bold text-[#242024]">Access & Permissions Summary</h3>
          <p className="mt-0.5 text-xs text-[#71717A]">
            {isOwner
              ? 'Full Owner Admin privileges across all branches, finances, team management, and store controls.'
              : `Scoped branch access (${currentUser.assignedBranch}) · ${activePermissions.length} explicit capabilities enabled.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {isOwner ? (
              ['All Branches', 'Approve Products', 'Verify Payments', 'Manage Staff', 'Edit Store & Banks', 'Export CSV'].map((cap) => (
                <span key={cap} className="rounded-full bg-[#DCFCE7] px-3 py-1 text-[11px] font-semibold text-[#166534]">
                  ✓ {cap}
                </span>
              ))
            ) : activePermissions.length > 0 ? (
              activePermissions.map(([perm]) => (
                <span key={perm} className="rounded-full border border-[#E4CDD3] bg-[#F0E4E7] px-3 py-1 text-[11px] font-semibold text-[#70243A]">
                  ✓ {perm.replace(/_/g, ' ')}
                </span>
              ))
            ) : (
              <span className="rounded-full bg-[#F4F4F5] px-3 py-1 text-[11px] font-semibold text-[#52525B]">
                Standard Branch Merchant Access
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
