import { useEffect, useState, type FormEvent } from 'react';
import { adminSettingsApi } from '../api/adminSettings';
import { AdminLayout } from '../components/AdminLayout';
import { DeleteConfirmModal } from '../components/catalog/DeleteConfirmModal';
import { LoginMediaFormModal } from '../components/settings/LoginMediaFormModal';
import { useSettingsStore } from '../store/useSettingsStore';
import type { LoginMediaItem, SocialLinkItem } from '../types/settings';

type PolicyKey = 'privacy_policy' | 'terms_condition' | 'return_refund_policy';

const POLICY_META: { key: PolicyKey; title: string; icon: string }[] = [
  { key: 'privacy_policy', title: 'Privacy Policy', icon: 'shield' },
  { key: 'terms_condition', title: 'Terms & Conditions', icon: 'gavel' },
  { key: 'return_refund_policy', title: 'Return & Refund Policy', icon: 'assignment_return' },
];

export function SiteSettingsPage() {
  const { settings, loading, toast, setToast, setSettings, fetchSettings } = useSettingsStore();

  const [siteName, setSiteName] = useState('');
  const [storeTagline, setStoreTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [faviconUrl, setFaviconUrl] = useState('');
  const [faviconFile, setFaviconFile] = useState<File | null>(null);
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [loginHeadline, setLoginHeadline] = useState('');
  const [loginSubtext, setLoginSubtext] = useState('');
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>([]);
  const [privacyPolicy, setPrivacyPolicy] = useState('');
  const [termsCondition, setTermsCondition] = useState('');
  const [returnPolicy, setReturnPolicy] = useState('');

  const [saving, setSaving] = useState(false);
  const [maintConfirmOpen, setMaintConfirmOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<PolicyKey | null>(null);
  const [policyDraft, setPolicyDraft] = useState('');

  const [newPlatform, setNewPlatform] = useState('Instagram');
  const [newHandle, setNewHandle] = useState('');
  const [newUrl, setNewUrl] = useState('');

  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [editingMedia, setEditingMedia] = useState<LoginMediaItem | null>(null);
  const [deletingMedia, setDeletingMedia] = useState<LoginMediaItem | null>(null);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (!settings) return;
    setSiteName(settings.site_name);
    setStoreTagline(settings.store_tagline ?? '');
    setLogoUrl(settings.logo_url ?? '');
    setFaviconUrl(settings.favicon_url ?? '');
    setSupportEmail(settings.support_email ?? '');
    setSupportPhone(settings.support_phone ?? '');
    setMaintenanceMessage(settings.maintenance_message ?? '');
    setLoginHeadline(settings.admin_login_headline ?? '');
    setLoginSubtext(settings.admin_login_subtext ?? '');
    setSocialLinks(settings.social_links ?? []);
    setPrivacyPolicy(settings.privacy_policy ?? '');
    setTermsCondition(settings.terms_condition ?? '');
    setReturnPolicy(settings.return_refund_policy ?? '');
  }, [settings]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  const handleSaveAll = async (e?: FormEvent) => {
    e?.preventDefault();
    const fd = new FormData();
    fd.append('site_name', siteName.trim());
    fd.append('store_tagline', storeTagline.trim());
    fd.append('support_email', supportEmail.trim());
    fd.append('support_phone', supportPhone.trim());
    fd.append('maintenance_message', maintenanceMessage.trim());
    fd.append('admin_login_headline', loginHeadline.trim());
    fd.append('admin_login_subtext', loginSubtext.trim());
    fd.append('privacy_policy', privacyPolicy);
    fd.append('terms_condition', termsCondition);
    fd.append('return_refund_policy', returnPolicy);
    fd.append('social_links', JSON.stringify(socialLinks));
    if (logoFile) fd.append('logo_file', logoFile);
    else fd.append('logo_url', logoUrl.trim());
    if (faviconFile) fd.append('favicon_file', faviconFile);
    else fd.append('favicon_url', faviconUrl.trim());

    setSaving(true);
    const res = await adminSettingsApi.saveSettings(fd);
    setSaving(false);
    if (res.ok && res.data) {
      setSettings(res.data.settings);
      setLogoFile(null);
      setFaviconFile(null);
      setToast({ kind: 'success', text: res.data.message });
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed to save site settings.' });
    }
  };

  const handleConfirmMaintenance = async (nextState: boolean) => {
    setMaintConfirmOpen(false);
    const res = await adminSettingsApi.toggleMaintenance(nextState, maintenanceMessage.trim());
    if (res.ok && res.data) {
      setSettings(res.data.settings);
      setToast({ kind: 'success', text: res.data.message });
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed toggling maintenance mode.' });
    }
  };

  const openPolicy = (key: PolicyKey) => {
    setPolicyModal(key);
    if (key === 'privacy_policy') setPolicyDraft(privacyPolicy);
    else if (key === 'terms_condition') setPolicyDraft(termsCondition);
    else setPolicyDraft(returnPolicy);
  };

  const savePolicyDraft = async () => {
    if (!policyModal) return;
    const fd = new FormData();
    fd.append(policyModal, policyDraft);
    const res = await adminSettingsApi.saveSettings(fd);
    if (res.ok && res.data) {
      setSettings(res.data.settings);
      setPolicyModal(null);
      setToast({ kind: 'success', text: 'Legal policy updated and saved.' });
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed to save policy.' });
    }
  };

  const addSocialLink = () => {
    if (!newUrl.trim()) return;
    setSocialLinks((prev) => [
      ...prev,
      { platform: newPlatform.trim() || 'Link', handle: newHandle.trim() || null, url: newUrl.trim() },
    ]);
    setNewHandle('');
    setNewUrl('');
  };

  const handleMoveMedia = async (idx: number, dir: -1 | 1) => {
    if (!settings) return;
    const list = [...settings.admin_login_media];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(target, 0, moved);
    const res = await adminSettingsApi.reorderLoginMedia(list.map((m) => m.id));
    if (res.ok && res.data) {
      setSettings(res.data.settings);
      setToast({ kind: 'success', text: res.data.message });
    }
  };

  const handleConfirmDeleteMedia = async () => {
    if (!deletingMedia) return;
    const res = await adminSettingsApi.deleteLoginMedia(deletingMedia.id);
    setDeletingMedia(null);
    if (res.ok && res.data) {
      setSettings(res.data.settings);
      setToast({ kind: 'success', text: res.data.message });
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed removing media slide.' });
    }
  };

  return (
    <AdminLayout
      title="Site Settings"
      subtitle="Maintenance mode toggle, brand identity, legal policies, social links, and dynamic Admin Login media"
      showSearch={false}
      headerAction={
        <button
          type="button"
          disabled={saving || loading}
          onClick={() => void handleSaveAll()}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md shrink-0 whitespace-nowrap disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">save</span>
          <span>{saving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      }
    >
      <div className="flex flex-col gap-gutter-md">
        {toast && (
          <div
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-md border px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm ${
              toast.kind === 'success'
                ? 'bg-light-success-container border-light-success/40 text-light-on-success-container'
                : 'bg-light-error-container border-light-error/40 text-light-on-error-container'
            }`}
          >
            <span className="font-body text-body-sm">{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss toast">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {/* Storefront Maintenance Mode Toggle */}
        <section
          className={`rounded-lg border p-gutter-lg flex flex-col gap-gutter-sm ${
            settings?.under_maintenance
              ? 'border-light-error bg-light-error-container/30'
              : 'border-light-outline-variant bg-light-surface-container-lowest'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-gutter-sm">
              <span
                className={`material-symbols-outlined text-headline-sm mt-0.5 ${
                  settings?.under_maintenance ? 'text-light-error' : 'text-light-success'
                }`}
                aria-hidden="true"
              >
                {settings?.under_maintenance ? 'construction' : 'public'}
              </span>
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  Storefront Maintenance Mode
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {settings?.under_maintenance
                    ? 'Storefront is currently OFFLINE for shoppers. Admin console remains accessible.'
                    : 'Storefront is LIVE and accepting customer orders.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings?.under_maintenance)}
              onClick={() => {
                if (settings?.under_maintenance) {
                  void handleConfirmMaintenance(false);
                } else {
                  setMaintConfirmOpen(true);
                }
              }}
              className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md transition-colors ${
                settings?.under_maintenance
                  ? 'bg-light-error text-light-on-error hover:opacity-90'
                  : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
              }`}
            >
              {settings?.under_maintenance ? 'Turn Maintenance OFF (Go Live)' : 'Enable Maintenance Mode'}
            </button>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              Maintenance Message (shown to shoppers)
            </span>
            <input
              id="maintenanceMsgInput"
              name="maintenance_message"
              value={maintenanceMessage}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
              placeholder="We are refreshing our collections and will return shortly."
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
            />
          </label>
        </section>

        {/* Brand Identity + Support Contact */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
          <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-light-on-surface">Brand Identity</h2>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Site Name *</span>
              <input
                id="siteNameInput"
                name="site_name"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Store Tagline</span>
              <input
                id="storeTaglineInput"
                name="store_tagline"
                value={storeTagline}
                onChange={(e) => setStoreTagline(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Logo Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                  className="font-body text-body-sm"
                />
                <input
                  id="logoUrlInput"
                  name="logo_url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="/media/settings/..."
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1 font-mono text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Favicon Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFaviconFile(e.target.files?.[0] ?? null)}
                  className="font-body text-body-sm"
                />
                <input
                  id="faviconUrlInput"
                  name="favicon_url"
                  value={faviconUrl}
                  onChange={(e) => setFaviconUrl(e.target.value)}
                  placeholder="/media/settings/..."
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1 font-mono text-[12px]"
                />
              </label>
            </div>
          </section>

          <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-light-on-surface">Support Contact</h2>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Support Email</span>
              <input
                id="supportEmailInput"
                name="support_email"
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                placeholder="support@lunarafashion.in"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Support Phone / WhatsApp</span>
              <input
                id="supportPhoneInput"
                name="support_phone"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              />
            </label>
            {settings?.updated_by_name && (
              <p className="mt-auto pt-gutter-sm font-body text-[12px] text-light-on-surface-variant">
                Last updated by <strong>{settings.updated_by_name}</strong> on{' '}
                {new Date(settings.updated_at).toLocaleString()}
              </p>
            )}
          </section>
        </div>

        {/* Legal Policies */}
        <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface">Legal Policies</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Edit customer-facing Privacy Policy, Terms &amp; Conditions, and Return &amp; Refund Policy.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
            {POLICY_META.map((p) => {
              const content =
                p.key === 'privacy_policy'
                  ? privacyPolicy
                  : p.key === 'terms_condition'
                    ? termsCondition
                    : returnPolicy;
              return (
                <div
                  key={p.key}
                  className="rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-body text-label-md text-light-on-surface">
                      <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                        {p.icon}
                      </span>
                      <span>{p.title}</span>
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2 min-h-[38px]">
                    {content.trim() ? content : 'Not written yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => openPolicy(p.key)}
                    className="self-start mt-1 font-body text-label-sm text-light-primary hover:underline"
                  >
                    Edit Policy
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Admin Login Editorial Reel (Dynamic Images & Video for /console/login) */}
        <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Admin Login Editorial Reel
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Dynamic images &amp; video displayed on <span className="font-mono">/console/login</span>. Falls back to bundled lookbook slides when empty.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingMedia(null);
                setMediaModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">add_photo_alternate</span>
              <span>Add Login Media</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Login Panel Headline</span>
              <input
                id="loginHeadlineInput"
                name="admin_login_headline"
                value={loginHeadline}
                onChange={(e) => setLoginHeadline(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Login Panel Subtext</span>
              <input
                id="loginSubtextInput"
                name="admin_login_subtext"
                value={loginSubtext}
                onChange={(e) => setLoginSubtext(e.target.value)}
                placeholder="Optional custom note below headline"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
          </div>

          {settings && settings.admin_login_media.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
              {settings.admin_login_media.map((m, idx) => (
                <article
                  key={m.id}
                  className="rounded-lg border border-light-outline-variant overflow-hidden flex flex-col bg-light-surface-container-low"
                >
                  <div className="relative aspect-[16/10] bg-black">
                    {m.media_type === 'video' ? (
                      <video
                        src={m.url}
                        poster={m.thumbnail_url ?? undefined}
                        muted
                        loop
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img src={m.url} alt={m.label ?? 'Login slide'} className="w-full h-full object-cover" />
                    )}
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-white font-mono text-[10px] uppercase">
                      #{idx + 1} &bull; {m.media_type}
                    </span>
                  </div>
                  <div className="p-gutter-sm flex items-center justify-between gap-2 bg-light-surface-container-lowest">
                    <span className="font-body text-body-sm text-light-on-surface truncate">
                      {m.label || 'Untitled slide'}
                    </span>
                    <div className="inline-flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveMedia(idx, -1)}
                        aria-label="Move left"
                        className="p-1 rounded hover:bg-light-surface-container disabled:opacity-30"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_upward</span>
                      </button>
                      <button
                        type="button"
                        disabled={idx === settings.admin_login_media.length - 1}
                        onClick={() => void handleMoveMedia(idx, 1)}
                        aria-label="Move right"
                        className="p-1 rounded hover:bg-light-surface-container disabled:opacity-30"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_downward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMedia(m);
                          setMediaModalOpen(true);
                        }}
                        aria-label="Edit slide"
                        className="p-1 rounded hover:bg-light-surface-container text-light-primary"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingMedia(m)}
                        aria-label="Remove slide"
                        className="p-1 rounded hover:bg-light-error-container text-light-error"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-light-outline-variant p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
              Using default bundled lookbook slides on <span className="font-mono">/console/login</span>. Click &ldquo;Add Login Media&rdquo; to upload custom images or videos.
            </div>
          )}
        </section>

        {/* Social Links */}
        <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-headline text-title-lg text-light-on-surface">Social Links</h2>
          {socialLinks.length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              {socialLinks.map((link, idx) => (
                <div
                  key={`${link.platform}-${idx}`}
                  className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-xs flex items-center justify-between gap-gutter-sm"
                >
                  <div className="min-w-0">
                    <span className="font-body text-label-md text-light-on-surface">{link.platform}</span>
                    {link.handle && (
                      <span className="font-mono text-mono-sm text-light-on-surface-variant ml-2">
                        {link.handle}
                      </span>
                    )}
                    <div className="font-mono text-[12px] text-light-primary truncate">{link.url}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSocialLinks((prev) => prev.filter((_, i) => i !== idx))}
                    className="font-body text-label-sm text-light-error hover:underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-gutter-xs pt-1">
            <select
              id="socialPlatformInput"
              name="social_platform"
              value={newPlatform}
              onChange={(e) => setNewPlatform(e.target.value)}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
            >
              <option value="Instagram">Instagram</option>
              <option value="YouTube">YouTube</option>
              <option value="WhatsApp">WhatsApp</option>
              <option value="Facebook">Facebook</option>
              <option value="Pinterest">Pinterest</option>
            </select>
            <input
              id="socialHandleInput"
              name="social_handle"
              value={newHandle}
              onChange={(e) => setNewHandle(e.target.value)}
              placeholder="@lunarafashion"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
            />
            <input
              id="socialUrlInput"
              name="social_url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://instagram.com/..."
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
            />
            <button
              type="button"
              onClick={addSocialLink}
              className="px-gutter-md py-gutter-xs rounded border border-light-primary text-light-primary hover:bg-light-surface-container-low font-body text-label-md"
            >
              Add Social Link
            </button>
          </div>
        </section>
      </div>

      {/* Policy Editor Modal */}
      {policyModal && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col">
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Edit {POLICY_META.find((p) => p.key === policyModal)?.title}
              </h2>
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                aria-label="Close modal"
                className="p-1 rounded hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
              </button>
            </div>
            <div className="p-gutter-lg flex flex-col gap-gutter-sm">
              <textarea
                rows={12}
                value={policyDraft}
                onChange={(e) => setPolicyDraft(e.target.value)}
                placeholder="Write Markdown or plain text policy content..."
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-sm font-body text-body-sm"
              />
              <div className="flex items-center justify-end gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setPolicyModal(null)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void savePolicyDraft()}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md"
                >
                  Save Policy
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <LoginMediaFormModal
        open={mediaModalOpen}
        editing={editingMedia}
        onClose={() => setMediaModalOpen(false)}
        onSaved={(updated, msg) => {
          setSettings(updated);
          setToast({ kind: 'success', text: msg });
        }}
      />

      <DeleteConfirmModal
        open={maintConfirmOpen}
        title="Activate Maintenance Mode?"
        description="Shoppers visiting the storefront will immediately see your maintenance notice until you switch it back off. The admin console will remain accessible."
        confirmLabel="Enable Maintenance"
        onCancel={() => setMaintConfirmOpen(false)}
        onConfirm={() => void handleConfirmMaintenance(true)}
      />

      <DeleteConfirmModal
        open={deletingMedia !== null}
        title="Remove Login Media Slide?"
        description={`Remove "${deletingMedia?.label || 'this slide'}" from the Admin Login editorial reel?`}
        confirmLabel="Remove Slide"
        onCancel={() => setDeletingMedia(null)}
        onConfirm={() => void handleConfirmDeleteMedia()}
      />
    </AdminLayout>
  );
}
