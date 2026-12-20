import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Megaphone, Save } from 'lucide-react';
import type { AdsterraBannerSlot, AdsterraConfig, WebsiteSettings } from '../types/profile';
import {
  ADSTERRA_BANNER_PRESETS,
  countActiveAdSlots,
  extractHttpsScriptUrl,
  sanitizeAdUrl,
} from '../utils/adsterra';

interface SettingsManagerProps {
  settings: WebsiteSettings;
  saving: boolean;
  onSave: (next: WebsiteSettings) => Promise<void>;
}

function getPresetValue(slot: AdsterraBannerSlot): string {
  const match = ADSTERRA_BANNER_PRESETS.find(
    (p) => p.width === slot.width && p.height === slot.height
  );
  return match ? `${match.width}x${match.height}` : 'custom';
}

export function SettingsManager({ settings, saving, onSave }: SettingsManagerProps) {
  const [form, setForm] = useState<WebsiteSettings>(settings);
  const [savedBanner, setSavedBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const ads = form.adsterraConfig;
  const activeCount = countActiveAdSlots(ads);
  const parsedSocialUrl = extractHttpsScriptUrl(ads.socialBarScriptUrl);
  const parsedPopunderUrl = extractHttpsScriptUrl(ads.popunderScriptUrl);
  const parsedSmartlink = sanitizeAdUrl(ads.smartlinkUrl);

  const updateAds = (patch: Partial<AdsterraConfig>) => {
    setForm((prev) => ({
      ...prev,
      adsterraConfig: {
        ...prev.adsterraConfig,
        ...patch,
      },
    }));
  };

  const updateBanner = (
    key: 'topBanner' | 'footerBanner',
    patch: Partial<AdsterraBannerSlot>
  ) => {
    setForm((prev) => ({
      ...prev,
      adsterraConfig: {
        ...prev.adsterraConfig,
        [key]: {
          ...prev.adsterraConfig[key],
          ...patch,
        },
      },
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedBanner(false);

    if (ads.socialBarScriptUrl.trim() && !parsedSocialUrl) {
      setError('Social Bar script must be a valid https:// script URL or a <script src="https://..."> tag.');
      return;
    }
    if (ads.popunderScriptUrl.trim() && !parsedPopunderUrl) {
      setError('Popunder script must be a valid https:// script URL or a <script src="https://..."> tag.');
      return;
    }
    if (ads.smartlinkUrl.trim() && !parsedSmartlink) {
      setError('Smartlink URL must be a valid http:// or https:// link.');
      return;
    }

    try {
      const normalized: WebsiteSettings = {
        ...form,
        adsterraConfig: {
          ...ads,
          socialBarScriptUrl: parsedSocialUrl,
          popunderScriptUrl: parsedPopunderUrl,
          smartlinkUrl: parsedSmartlink,
        },
      };
      await onSave(normalized);
      setForm(normalized);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save website settings.');
    }
  };

  const renderBannerEditor = (
    slotKey: 'topBanner' | 'footerBanner',
    title: string,
    description: string
  ) => {
    const slot = ads[slotKey];
    return (
      <div className="rounded-lg border border-[#94A3B8]/18 bg-[#070B18]/45 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">{title}</h3>
            <p className="text-xs text-[#94A3B8]">{description}</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-mono text-[#E2E8F0] cursor-pointer">
            <input
              type="checkbox"
              checked={slot.enabled}
              onChange={(e) => updateBanner(slotKey, { enabled: e.target.checked })}
              className="w-4 h-4 accent-[#00E5FF]"
            />
            {slot.enabled ? 'Enabled' : 'Disabled'}
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 sm:col-span-1">
            <span className="text-[11px] text-[#94A3B8]">Size Preset</span>
            <select
              value={getPresetValue(slot)}
              onChange={(e) => {
                if (e.target.value === 'custom') return;
                const [w, h] = e.target.value.split('x').map(Number);
                if (Number.isFinite(w) && Number.isFinite(h)) {
                  updateBanner(slotKey, { width: w, height: h });
                }
              }}
              className="fv-input w-full rounded-lg px-3 py-2 text-xs"
            >
              {ADSTERRA_BANNER_PRESETS.map((preset) => (
                <option key={preset.label} value={`${preset.width}x${preset.height}`}>
                  {preset.label}
                </option>
              ))}
              <option value="custom">Custom size</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Width (px)</span>
            <input
              type="number"
              min={40}
              max={1200}
              value={slot.width}
              onChange={(e) => updateBanner(slotKey, { width: Number(e.target.value) || 728 })}
              className="fv-input w-full rounded-lg px-3 py-2 text-xs font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Height (px)</span>
            <input
              type="number"
              min={40}
              max={1200}
              value={slot.height}
              onChange={(e) => updateBanner(slotKey, { height: Number(e.target.value) || 90 })}
              className="fv-input w-full rounded-lg px-3 py-2 text-xs font-mono"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] text-[#94A3B8]">Adsterra Banner Code (invoke.js snippet)</span>
          <textarea
            rows={4}
            value={slot.code}
            onChange={(e) => updateBanner(slotKey, { code: e.target.value })}
            placeholder={'<script type="text/javascript">\n  atOptions = { ... };\n</script>\n<script src="//www.highperformanceformat.com/.../invoke.js"></script>'}
            className="fv-input w-full rounded-lg px-3 py-2 text-xs font-mono leading-relaxed"
          />
        </label>
      </div>
    );
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
          Website Settings
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Update public branding, tagline, footer copy, the About page, and Adsterra ads.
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
          Website settings and Adsterra configuration saved to Firestore.
        </div>
      )}

      {/* General Branding */}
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
      </div>

      {/* Adsterra Monetization */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#00E5FF]/15 pb-4">
          <div className="space-y-1">
            <h2 className="font-mono text-base font-semibold text-[#F8FAFC] flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#00E5FF]" />
              Adsterra Ads Settings
            </h2>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Banners load inside isolated same-origin frames and Native ads mount directly so Adsterra scripts receive your real site origin and referrer. Ads never display inside <span className="font-mono text-[#CBD5E1]">/adminriad</span>.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 rounded-lg border border-[#00E5FF]/30 bg-[#070B18]/70 px-3.5 py-2 font-mono text-xs text-[#F8FAFC] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={ads.enabled}
              onChange={(e) => updateAds({ enabled: e.target.checked })}
              className="w-4 h-4 accent-[#00E5FF]"
            />
            {ads.enabled ? `Ads ON (${activeCount} active)` : 'Ads OFF'}
          </label>
        </div>

        <div className="space-y-4">
          {renderBannerEditor(
            'topBanner',
            'Top Banner Slot',
            'Shown below the homepage hero banner and above Published Profiles.'
          )}

          <div className="rounded-lg border border-[#94A3B8]/18 bg-[#070B18]/45 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                  Native Banner Slot
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  Shown below the homepage profile grid before the footer.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-mono text-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={ads.inFeedNative.enabled}
                  onChange={(e) =>
                    updateAds({
                      inFeedNative: { ...ads.inFeedNative, enabled: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                {ads.inFeedNative.enabled ? 'Enabled' : 'Disabled'}
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] text-[#94A3B8]">Adsterra Native Banner Code</span>
              <textarea
                rows={4}
                value={ads.inFeedNative.code}
                onChange={(e) =>
                  updateAds({
                    inFeedNative: { ...ads.inFeedNative, code: e.target.value },
                  })
                }
                placeholder={'<script async="async" data-cfasync="false" src="//...invoke.js"></script>\n<div id="container-..."></div>'}
                className="fv-input w-full rounded-lg px-3 py-2 text-xs font-mono leading-relaxed"
              />
            </label>
          </div>

          {renderBannerEditor(
            'footerBanner',
            'Footer Banner Slot',
            'Shown above the footer across public pages (Home and About).'
          )}

          {/* Smartlink / Direct Link */}
          <div className="rounded-lg border border-[#94A3B8]/18 bg-[#070B18]/45 p-4 space-y-3">
            <div>
              <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                Smartlink (Direct Link)
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Optional sponsored button shown above the footer on public pages. Leave empty to hide.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] text-[#94A3B8]">Direct Link URL</span>
                <input
                  type="text"
                  value={ads.smartlinkUrl}
                  onChange={(e) => updateAds({ smartlinkUrl: e.target.value })}
                  placeholder="https://..."
                  className="fv-input w-full rounded-lg px-3 py-2 text-xs font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#94A3B8]">Button Label</span>
                <input
                  type="text"
                  value={ads.smartlinkLabel}
                  onChange={(e) => updateAds({ smartlinkLabel: e.target.value })}
                  placeholder="Sponsored Partner"
                  className="fv-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>
            </div>
            {ads.smartlinkUrl.trim() && !parsedSmartlink && (
              <p className="text-xs text-amber-300" role="alert">
                Enter a valid http:// or https:// Smartlink URL.
              </p>
            )}
          </div>

          {/* Social Bar & Popunder (verified https:// src only) */}
          <div className="rounded-lg border border-[#94A3B8]/18 bg-[#070B18]/45 p-4 space-y-4">
            <div>
              <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                Social Bar & Popunder Scripts
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Paste either the <span className="font-mono text-[#CBD5E1]">https://</span> script URL or the full Adsterra <span className="font-mono text-[#CBD5E1]">&lt;script src="..."&gt;</span> tag. Only verified <span className="font-mono text-[#CBD5E1]">https://</span> script sources are loaded.
              </p>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#94A3B8]">Social Bar Script URL / Tag</span>
              <input
                type="text"
                value={ads.socialBarScriptUrl}
                onChange={(e) => updateAds({ socialBarScriptUrl: e.target.value })}
                placeholder='<script src="//plXXXX.highperformanceformat.com/..."></script>'
                className="fv-input w-full rounded-lg px-3 py-2 text-xs font-mono"
              />
              {ads.socialBarScriptUrl.trim() && (
                <p className={`text-[11px] font-mono ${parsedSocialUrl ? 'text-[#7DD3FC]' : 'text-amber-300'}`}>
                  {parsedSocialUrl
                    ? `Verified source: ${parsedSocialUrl}`
                    : 'Invalid Social Bar script URL. Use a valid https:// src URL.'}
                </p>
              )}
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#94A3B8]">Popunder Script URL / Tag</span>
              <input
                type="text"
                value={ads.popunderScriptUrl}
                onChange={(e) => updateAds({ popunderScriptUrl: e.target.value })}
                placeholder='<script src="//plXXXX.highperformanceformat.com/..."></script>'
                className="fv-input w-full rounded-lg px-3 py-2 text-xs font-mono"
              />
              {ads.popunderScriptUrl.trim() && (
                <p className={`text-[11px] font-mono ${parsedPopunderUrl ? 'text-[#7DD3FC]' : 'text-amber-300'}`}>
                  {parsedPopunderUrl
                    ? `Verified source: ${parsedPopunderUrl}`
                    : 'Invalid Popunder script URL. Use a valid https:// src URL.'}
                </p>
              )}
            </label>
          </div>
        </div>
      </section>

      <div className="pt-1">
        <button
          type="submit"
          disabled={saving}
          className="fv-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Saving Settings…' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}

