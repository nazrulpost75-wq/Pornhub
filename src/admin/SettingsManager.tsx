import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import type { WebsiteSettings } from '../types/profile';

interface SettingsManagerProps {
  settings: WebsiteSettings;
  saving: boolean;
  onSave: (next: WebsiteSettings) => Promise<void>;
}

export function SettingsManager({ settings, saving, onSave }: SettingsManagerProps) {
  const [form, setForm] = useState<WebsiteSettings>(settings);
  const [savedBanner, setSavedBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedBanner(false);
    try {
      await onSave(form);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save website settings.');
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
          Website Settings
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Update public branding, tagline, footer copy, and the About page.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {savedBanner && (
        <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-3 text-sm text-[#7DD3FC] inline-flex items-center gap-2">
          <Check className="w-4 h-4" />
          Website settings saved to Firestore.
        </div>
      )}

      <div className="fv-glass rounded-lg p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Website Name</span>
            <input
              type="text"
              required
              value={form.websiteName}
              onChange={(e) => setForm((p) => ({ ...p, websiteName: e.target.value }))}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Logo Text</span>
            <input
              type="text"
              required
              value={form.logoText}
              onChange={(e) => setForm((p) => ({ ...p, logoText: e.target.value }))}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs text-[#94A3B8]">Tagline</span>
          <input
            type="text"
            required
            value={form.tagline}
            onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
            className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs text-[#94A3B8]">Footer Text</span>
          <input
            type="text"
            required
            value={form.footerText}
            onChange={(e) => setForm((p) => ({ ...p, footerText: e.target.value }))}
            className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs text-[#94A3B8]">About Section</span>
          <textarea
            rows={7}
            required
            value={form.aboutSection}
            onChange={(e) => setForm((p) => ({ ...p, aboutSection: e.target.value }))}
            className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm leading-relaxed"
          />
        </label>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="fv-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving Settings…' : 'Save Settings'}
          </button>
        </div>
      </div>
    </form>
  );
}
