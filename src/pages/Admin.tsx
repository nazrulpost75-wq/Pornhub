import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  LayoutDashboard,
  Loader2,
  LogOut,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AdminDashboard } from '../admin/AdminDashboard';
import { ProfileManager } from '../admin/ProfileManager';
import { ProfileEditor } from '../admin/ProfileEditor';
import { SettingsManager } from '../admin/SettingsManager';
import { ActivityLogs } from '../admin/ActivityLogs';
import { ProfileModal } from '../components/ProfileModal';
import { SEED_PROFILES } from '../data/seedProfiles';
import {
  createPersonProfile,
  deletePersonProfile,
  fetchActivityLogs,
  fetchAllPeopleAdmin,
  parseFriendlyError,
  recordActivityLog,
  saveAllWebsiteSettings,
  togglePersonFeatured,
  togglePersonPublished,
  updatePersonProfile,
} from '../firebase/firestore';
import { useAdmin } from '../hooks/useAdmin';
import type {
  ActivityLogRecord,
  PersonFormInput,
  PersonProfile,
  WebsiteSettings,
} from '../types/profile';

type AdminTab = 'dashboard' | 'profiles' | 'editor' | 'settings' | 'logs';

interface AdminProps {
  settings: WebsiteSettings;
  onSettingsUpdated: (next: WebsiteSettings) => void;
  onNavigate: (path: string) => void;
}

export function Admin({ settings, onSettingsUpdated, onNavigate }: AdminProps) {
  const { user, authState, authError, signingIn, signIn, signOut } = useAdmin();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [people, setPeople] = useState<PersonProfile[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState<PersonProfile | null>(null);
  const [previewProfile, setPreviewProfile] = useState<PersonProfile | null>(null);
  const [openBatchOnProfiles, setOpenBatchOnProfiles] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadAdminData = useCallback(async () => {
    if (authState !== 'authorized') return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [allPeople, recentLogs] = await Promise.all([
        fetchAllPeopleAdmin(150),
        fetchActivityLogs(50),
      ]);
      setPeople(allPeople);
      setLogs(recentLogs);
    } catch (err) {
      setDataError(parseFriendlyError(err, 'Unable to load admin records from Firestore.'));
    } finally {
      setLoadingData(false);
    }
  }, [authState]);

  const refreshLogs = useCallback(async () => {
    if (authState !== 'authorized') return;
    try {
      const recentLogs = await fetchActivityLogs(50);
      setLogs(recentLogs);
    } catch {
      // Non-blocking
    }
  }, [authState]);

  useEffect(() => {
    if (authState === 'authorized') {
      void loadAdminData();
    }
  }, [authState, loadAdminData]);

  const handleSaveProfile = async (form: PersonFormInput, existingId?: string) => {
    if (!user) return;
    setSaving(true);
    setDataError(null);
    try {
      if (existingId) {
        await updatePersonProfile(existingId, form, user.uid);
        showNotice(`Updated "${form.fullName}".`);
      } else {
        await createPersonProfile(form, user.uid);
        showNotice(`Created "${form.fullName}".`);
      }
      await loadAdminData();
      setEditingProfile(null);
      setActiveTab('profiles');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (person: PersonProfile) => {
    if (!user) return;
    setBusyId(person.id);
    setDataError(null);
    try {
      await togglePersonPublished(person, !person.isPublished, user.uid);
      setPeople((prev) =>
        prev.map((p) => (p.id === person.id ? { ...p, isPublished: !p.isPublished } : p))
      );
      void refreshLogs();
      showNotice(
        !person.isPublished
          ? `Published "${person.fullName}".`
          : `Moved "${person.fullName}" to drafts.`
      );
    } catch (err) {
      setDataError(parseFriendlyError(err, 'Unable to update publication status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFeatured = async (person: PersonProfile) => {
    if (!user) return;
    setBusyId(person.id);
    setDataError(null);
    try {
      await togglePersonFeatured(person, !person.isFeatured, user.uid);
      setPeople((prev) =>
        prev.map((p) => (p.id === person.id ? { ...p, isFeatured: !p.isFeatured } : p))
      );
      void refreshLogs();
    } catch (err) {
      setDataError(parseFriendlyError(err, 'Unable to update featured status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (person: PersonProfile) => {
    if (!user) return;
    setBusyId(person.id);
    setDataError(null);
    try {
      await deletePersonProfile(person, user.uid);
      setPeople((prev) => prev.filter((p) => p.id !== person.id));
      void refreshLogs();
      showNotice(`Deleted "${person.fullName}".`);
    } catch (err) {
      setDataError(parseFriendlyError(err, 'Unable to delete profile.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedArchive = async () => {
    if (!user) return;
    setSeeding(true);
    setDataError(null);
    try {
      const existingIds = new Set(people.map((p) => p.id));
      let createdCount = 0;
      for (const entry of SEED_PROFILES) {
        if (existingIds.has(entry.id)) continue;
        await createPersonProfile(entry.data, user.uid, entry.id);
        createdCount += 1;
      }
      await loadAdminData();
      if (createdCount > 0) {
        showNotice(`Seeded ${createdCount} iconic historical ${createdCount === 1 ? 'profile' : 'profiles'}.`);
      } else {
        showNotice('All 5 curated historical profiles already exist in Firestore.');
      }
    } catch (err) {
      setDataError(parseFriendlyError(err, 'Unable to seed sample profiles.'));
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveSettings = async (next: WebsiteSettings) => {
    if (!user) return;
    setSaving(true);
    setDataError(null);
    try {
      await saveAllWebsiteSettings(next, user.uid);
      onSettingsUpdated(next);
      void refreshLogs();
    } finally {
      setSaving(false);
    }
  };

  // Loading auth state
  if (authState === 'loading') {
    return (
      <div className="min-h-screen fv-canvas flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[#CBD5E1]">
          <Loader2 className="w-5 h-5 animate-spin text-[#00E5FF]" />
          Verifying administrator access…
        </div>
      </div>
    );
  }

  // Signed Out — Secure Google Sign-In (zero hardcoded passwords!)
  if (authState === 'signed_out') {
    return (
      <div className="min-h-screen fv-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="fv-glass-elevated rounded-lg max-w-md w-full p-7 sm:p-9 space-y-6">
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 rounded-2xl border border-[#00E5FF]/30 bg-[#0B1220] flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-5 h-5 text-[#7DD3FC]" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
              FAMOUSVERSE Admin
            </h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Sign in with an authorized Google account to manage profiles, settings, and audit records.
            </p>
          </div>

          {authError && (
            <div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={() => void signIn()}
            disabled={signingIn}
            className="fv-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
            {signingIn ? 'Signing in…' : 'Sign in with Google'}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="w-full inline-flex items-center justify-center gap-2 text-xs text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Public Directory
          </button>
        </div>
      </div>
    );
  }

  // Non-Admin — Access Denied
  if (authState === 'denied') {
    return (
      <div className="min-h-screen fv-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="fv-glass-elevated rounded-lg max-w-md w-full p-7 sm:p-9 space-y-6 text-center">
          <div className="w-12 h-12 rounded-2xl border border-rose-400/35 bg-rose-950/40 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5 text-rose-300" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Access Denied
            </h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              The account <strong className="text-[#F8FAFC]">{user?.email || 'signed in'}</strong> does not hold verified administrator permissions for this directory.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => void signOut()}
              className="fv-glass rounded-xl px-5 py-2.5 text-sm font-medium text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              Return to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profiles', label: 'Profiles', icon: Users },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'logs', label: 'Activity Logs', icon: Activity },
  ];

  return (
    <div className="min-h-screen fv-canvas flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#94A3B8]/12 bg-[#070B18]/85 backdrop-blur-xl flex flex-col">
        <div className="px-5 py-5 flex items-center justify-between lg:block border-b border-[#94A3B8]/10">
          <div>
            <p className="font-display text-base font-bold tracking-[0.14em] fv-gradient-text">
              {settings.logoText || 'FAMOUSVERSE'}
            </p>
            <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate max-w-[190px]">
              {user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="lg:hidden inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>

        <nav className="flex lg:flex-col gap-1 p-3 overflow-x-auto lg:overflow-x-visible flex-1" aria-label="Admin navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id || (activeTab === 'editor' && item.id === 'profiles');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setEditingProfile(null);
                  setOpenBatchOnProfiles(false);
                  setActiveTab(item.id);
                }}
                className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#14233C]/80 text-[#F8FAFC] border border-[#00E5FF]/25'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#14233C]/40 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#7DD3FC]' : ''}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex flex-col gap-2 p-4 border-t border-[#94A3B8]/10">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#14233C]/40 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            View Public Site
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#94A3B8] hover:text-rose-300 hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-10 max-w-[1200px] w-full mx-auto space-y-6">
        {dataError && (
          <div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
            {dataError}
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-3 text-sm text-[#7DD3FC]">
            {notice}
          </div>
        )}

        {loadingData && activeTab !== 'editor' ? (
          <div className="py-20 flex items-center justify-center gap-3 text-sm text-[#94A3B8]">
            <Loader2 className="w-5 h-5 animate-spin text-[#00E5FF]" />
            Loading records…
          </div>
        ) : activeTab === 'dashboard' ? (
          <AdminDashboard
            people={people}
            seeding={seeding}
            onCreateNew={() => {
              setEditingProfile(null);
              setActiveTab('editor');
            }}
            onOpenBatchSearch={() => {
              setEditingProfile(null);
              setOpenBatchOnProfiles(true);
              setActiveTab('profiles');
            }}
            onSeedArchive={() => void handleSeedArchive()}
            onOpenProfiles={() => {
              setOpenBatchOnProfiles(false);
              setActiveTab('profiles');
            }}
            onPreview={(p) => setPreviewProfile(p)}
          />
        ) : activeTab === 'profiles' ? (
          <ProfileManager
            people={people}
            busyId={busyId}
            defaultOpenBatch={openBatchOnProfiles}
            onCreateNew={() => {
              setEditingProfile(null);
              setOpenBatchOnProfiles(false);
              setActiveTab('editor');
            }}
            onEdit={(p) => {
              setEditingProfile(p);
              setOpenBatchOnProfiles(false);
              setActiveTab('editor');
            }}
            onPreview={(p) => setPreviewProfile(p)}
            onTogglePublished={(p) => void handleTogglePublished(p)}
            onToggleFeatured={(p) => void handleToggleFeatured(p)}
            onDelete={(p) => void handleDelete(p)}
            onSaveBatchDraft={async (draft, preferredId) => {
              if (!user) throw new Error('Admin session missing.');
              await createPersonProfile({ ...draft, isPublished: false }, user.uid, preferredId);
            }}
            onBatchComplete={async (savedCount, summary) => {
              if (user) {
                void recordActivityLog(user.uid, 'Batch Web Search Import', summary);
              }
              await loadAdminData();
              if (savedCount > 0) {
                showNotice(`Saved ${savedCount} new draft${savedCount === 1 ? '' : 's'} — review and click Publish Now when ready.`);
              }
            }}
          />
        ) : activeTab === 'editor' ? (
          <ProfileEditor
            initialProfile={editingProfile}
            saving={saving}
            onSave={handleSaveProfile}
            onCancel={() => {
              setEditingProfile(null);
              setActiveTab('profiles');
            }}
            onPreview={(p) => setPreviewProfile(p)}
            onRecordImportLog={(summary) => {
              if (user) {
                void recordActivityLog(user.uid, 'Imported Archive Draft', summary).then(() =>
                  refreshLogs()
                );
              }
            }}
          />
        ) : activeTab === 'settings' ? (
          <SettingsManager
            settings={settings}
            saving={saving}
            onSave={handleSaveSettings}
          />
        ) : (
          <ActivityLogs
            logs={logs}
            loading={loadingData}
            onRefresh={() => void refreshLogs()}
          />
        )}
      </main>

      <ProfileModal person={previewProfile} onClose={() => setPreviewProfile(null)} />
    </div>
  );
}
