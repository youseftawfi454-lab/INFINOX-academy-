'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { ShieldCheck, Video, Lock, Layers, Users, RefreshCw, Trash2 } from 'lucide-react';

export default function AdminVideoSecurityPage() {
  const [activeTab, setActiveTab] = useState<'assets' | 'watermarks' | 'sessions'>('assets');
  const [assets, setAssets] = useState<any[]>([]);
  const [watermarks, setWatermarks] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [providerVideoId, setProviderVideoId] = useState('');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState<'MUX' | 'CLOUDFLARE_STREAM' | 'BUNNY_STREAM' | 'MOCK_ENCRYPTED'>('MOCK_ENCRYPTED');
  const [encryptionMode, setEncryptionMode] = useState<'HLS_AES_128' | 'MULTI_DRM_READY'>('HLS_AES_128');
  const [isPending, startTransition] = useTransition();

  const fetchData = () => {
    Promise.all([
      administrationApi.listVideoAssets(),
      administrationApi.listWatermarkProfiles(),
      administrationApi.listSecurityIncidents(),
    ])
      .then(([aRes, wRes, sRes]) => {
        setAssets(Array.isArray(aRes) ? aRes : []);
        setWatermarks(Array.isArray(wRes) ? wRes : []);
        setSessions(Array.isArray(sRes) ? sRes : []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load video security data.');
      });
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRegisterAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerVideoId.trim() || !title.trim()) return;
    startTransition(async () => {
      try {
        await administrationApi.registerVideoAsset({
          provider,
          providerVideoId: providerVideoId.trim(),
          title: title.trim(),
          encryptionMode,
          durationSeconds: 1800,
        });
        setAssetModalOpen(false);
        setProviderVideoId('');
        setTitle('');
        setProvider('MOCK_ENCRYPTED');
        fetchData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to register protected video asset.');
      }
    });
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await administrationApi.revokeVideoSession(sessionId);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke active session.');
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-amber-500" />
            حماية الفيديو وأمن المحتوى (Video Security & DRM)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            إدارة أصول الفيديو المشفرة (بدون روابط MP4 خام)، ضبط بروفايلات العلامة المائية الديناميكية، ومراقبة الجلسات النشطة.
          </p>
        </div>
        {activeTab === 'assets' && (
          <div className="flex items-center gap-3">
            <ActionButton variant="gold" onClick={() => setAssetModalOpen(true)}>
              <Video className="w-4 h-4 ml-1" />
              تسجيل أصل فيديو محمي
            </ActionButton>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-portal-border">
        <button
          onClick={() => setActiveTab('assets')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'assets' ? 'border-amber-500 text-amber-400' : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          أصول الفيديو المحمية ({assets.length})
        </button>
        <button
          onClick={() => setActiveTab('watermarks')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'watermarks' ? 'border-amber-500 text-amber-400' : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          بروفايلات العلامة المائية ({watermarks.length})
        </button>
        <button
          onClick={() => setActiveTab('sessions')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'sessions' ? 'border-amber-500 text-amber-400' : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          الجلسات والمشاهدات النشطة ({sessions.length})
        </button>
      </div>

      {activeTab === 'assets' && (
        <PortalCard className="p-6 space-y-4">
          <PortalTable
            headers={['معرف المزود (Provider ID)', 'العنوان', 'وضع التشفير', 'المدة', 'الحالة', 'تاريخ التسجيل']}
          >
            {assets.map((ast) => (
              <tr key={ast.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
                <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-bold">{ast.providerVideoId}</td>
                <td className="py-3 px-4 font-medium text-portal-text text-xs">{ast.title}</td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-text">
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 font-semibold">{ast.encryptionMode}</span>
                </td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                  {ast.durationSeconds ? `${Math.floor(ast.durationSeconds / 60)} دقيقة` : '-'}
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={ast.status || 'ACTIVE'} />
                </td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                  {new Date(ast.createdAt).toLocaleDateString('en-US')}
                </td>
              </tr>
            ))}
          </PortalTable>
        </PortalCard>
      )}

      {activeTab === 'watermarks' && (
        <PortalCard className="p-6 space-y-4">
          <PortalTable
            headers={['النطاق (Scope)', 'الاسم', 'الشفافية', 'حجم الخط', 'فاصل الحركة', 'الحالة']}
          >
            {watermarks.map((wm) => (
              <tr key={wm.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
                <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold">{wm.scope}</td>
                <td className="py-3 px-4 font-medium text-portal-text text-xs">{wm.name}</td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-text">{wm.opacity}%</td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-text">{wm.fontSize}px</td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">{wm.moveIntervalSeconds} ثانية</td>
                <td className="py-3 px-4">
                  <StatusBadge status={wm.enabled ? 'ACTIVE' : 'INACTIVE'} />
                </td>
              </tr>
            ))}
          </PortalTable>
        </PortalCard>
      )}

      {activeTab === 'sessions' && (
        <PortalCard className="p-6 space-y-4">
          <PortalTable
            headers={['المستخدم', 'بصمة IP (مشفرة)', 'الأجهزة النشطة', 'وقت بدء الجلسة', 'إجراءات الإبطال']}
          >
            {sessions.map((sess) => (
              <tr key={sess.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
                <td className="py-3 px-4 font-medium text-portal-text text-xs">
                  <div>{sess.user?.fullName}</div>
                  <div className="text-portal-muted text-[11px] ltr-code">{sess.user?.academyId}</div>
                </td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">{sess.ipHash || 'sha256:protected'}</td>
                <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-bold">
                  {sess.activeDevicesCount} / {sess.maxDevices || 2} أجهزة
                </td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                  {new Date(sess.createdAt).toLocaleTimeString('en-US')}
                </td>
                <td className="py-3 px-4">
                  <button
                    onClick={() => handleRevokeSession(sess.id)}
                    className="px-2.5 py-1 text-xs font-semibold rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> إبطال الجلسة فورا
                  </button>
                </td>
              </tr>
            ))}
          </PortalTable>
        </PortalCard>
      )}

      {/* Register Protected Video Asset Modal */}
      <PortalModal isOpen={assetModalOpen} onClose={() => setAssetModalOpen(false)} title="تسجيل أصل فيديو محمي جديد (بدون روابط خام)">
        <form onSubmit={handleRegisterAsset} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">معرف الفيديو لدى المزود (Provider Video ID)</label>
            <PortalInput required value={providerVideoId} onChange={(e) => setProviderVideoId(e.target.value)} placeholder="vimeo_109823421 أو hls_manifest_id" className="ltr-code" />
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الفيديو</label>
            <PortalInput required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="شرح تفصيلي لاستراتيجية العرض والطلب..." />
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">بروتوكول التشفير والحماية</label>
            <select
              value={encryptionMode}
              onChange={(e) => setEncryptionMode(e.target.value as any)}
              className="w-full bg-portal-card border border-portal-border rounded-lg px-3 py-2 text-portal-text text-sm focus:outline-none focus:border-amber-500 ltr-code"
            >
              <option value="HLS_AES_128">HLS_AES_128 (مشفّر بالكامل مع مفاتيح مؤقتة)</option>
              <option value="MULTI_DRM_READY">MULTI_DRM_READY (Widevine / FairPlay / PlayReady)</option>
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setAssetModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري التسجيل...' : 'حفظ وتسجيل الأصل'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
