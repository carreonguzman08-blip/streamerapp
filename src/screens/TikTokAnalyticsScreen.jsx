/**
 * TikTokAnalyticsScreen.jsx
 * Per-video TikTok tracking with auto week grouping + AI analysis.
 * Tables: tiktok_accounts, tiktok_videos
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { askClaude, hasApiKey } from '../lib/anthropic';

// ─── Helpers ────────────────────────────────────────────────────────────────

function getWeekStart(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diff);
  return monday.toISOString().slice(0, 10);
}
function getWeekEnd(weekStart) {
  const d = new Date(weekStart + 'T12:00:00');
  d.setDate(d.getDate() + 6);
  return d.toISOString().slice(0, 10);
}
function fmtDate(ds) {
  return new Date(ds + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
function fmtNum(n) {
  if (n == null || n === '') return '–';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
function parseIntSafe(val) {
  if (val === '' || val == null) return 0;
  const n = parseInt(String(val).replace(/[.,\s]/g, ''), 10);
  return isNaN(n) ? 0 : n;
}
function engRate(v) {
  const views = v.views || 0;
  if (!views) return null;
  return (((v.likes || 0) + (v.shares || 0) + (v.comments || 0)) / views * 100).toFixed(1);
}
function weekSummary(videos) {
  const views = videos.reduce((s, v) => s + (v.views || 0), 0);
  const likes = videos.reduce((s, v) => s + (v.likes || 0), 0);
  const shares = videos.reduce((s, v) => s + (v.shares || 0), 0);
  const comments = videos.reduce((s, v) => s + (v.comments || 0), 0);
  const eng = views ? (((likes + shares + comments) / views) * 100).toFixed(1) : null;
  return { views, likes, shares, comments, eng };
}

const VIDEO_TYPES = [
  { key: 'Gaming',    icon: '🎮' },
  { key: 'Highlight', icon: '🔥' },
  { key: 'Reacción',  icon: '😂' },
  { key: 'Chill',     icon: '😎' },
  { key: 'Stake',     icon: '🎰' },
  { key: 'Otro',      icon: '📱' },
];
const TYPE_ICON = Object.fromEntries(VIDEO_TYPES.map((t) => [t.key, t.icon]));

const ACCOUNT_TYPE_COLORS = {
  Principal: 'bg-brand-900/40 text-brand-300 border-brand-700/40',
  Pruebas:   'bg-orange-900/30 text-orange-300 border-orange-700/40',
  Respaldo:  'bg-gray-800/60 text-gray-400 border-gray-700/40',
};
const CHART_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6'];

// ─── Toast ───────────────────────────────────────────────────────────────────

function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDismiss, 3500);
    return () => clearTimeout(t);
  }, [toast, onDismiss]);
  return (
    <AnimatePresence>
      {toast && (
        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-sm font-medium whitespace-nowrap
            ${toast.type === 'error' ? 'bg-red-900 border border-red-700 text-red-200' : 'bg-green-900 border border-green-700 text-green-200'}`}>
          {toast.type === 'error' ? '❌' : '✅'} {toast.message}
          <button onClick={onDismiss} className="ml-1 opacity-60 hover:opacity-100 text-base leading-none">×</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Simple markdown ──────────────────────────────────────────────────────────

function MD({ text }) {
  if (!text) return null;
  return (
    <div className="space-y-1 text-sm leading-relaxed">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h3 key={i} className="text-sm font-bold text-white mt-3">{line.slice(4)}</h3>;
        if (line.startsWith('## '))  return <h2 key={i} className="text-base font-bold text-white mt-4">{line.slice(3)}</h2>;
        if (line.match(/^[-*] /)) {
          const html = line.slice(2).replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white">$1</strong>');
          return <li key={i} className="text-gray-300 ml-4 list-disc" dangerouslySetInnerHTML={{ __html: html }} />;
        }
        if (line.match(/^\d+\. /)) {
          const html = line.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white">$1</strong>');
          return <li key={i} className="text-gray-300 ml-4 list-decimal" dangerouslySetInnerHTML={{ __html: html }} />;
        }
        if (!line.trim()) return <div key={i} className="h-2" />;
        const html = line.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white">$1</strong>');
        return <p key={i} className="text-gray-300" dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </div>
  );
}

// ─── SVG Bar Chart (views by week, one bar per account) ──────────────────────

function WeeklyBarChart({ videos, accounts }) {
  const weeks = [...new Set(videos.map((v) => v.week_start))].sort().slice(-8);
  if (weeks.length < 2) return null;

  const W = 560, H = 180, pad = { top: 12, right: 16, bottom: 32, left: 48 };
  const cW = W - pad.left - pad.right;
  const cH = H - pad.top - pad.bottom;
  const groupW = cW / weeks.length;
  const barW = Math.max(6, Math.min(26, (groupW - 10) / Math.max(accounts.length, 1)));

  const viewsByWeekAcc = {};
  for (const v of videos) {
    const key = `${v.week_start}|${v.account_id}`;
    viewsByWeekAcc[key] = (viewsByWeekAcc[key] || 0) + (v.views || 0);
  }
  const maxViews = Math.max(...Object.values(viewsByWeekAcc), 1);
  const yTicks = [0, 0.5, 1].map((r) => ({ val: Math.round(maxViews * r), y: pad.top + cH - r * cH }));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none">
      {yTicks.map((t) => (
        <g key={t.val}>
          <line x1={pad.left} x2={W - pad.right} y1={t.y} y2={t.y} stroke="#ffffff0a" strokeWidth={1} />
          <text x={pad.left - 6} y={t.y + 4} textAnchor="end" fill="#4b5563" fontSize={9}>{fmtNum(t.val)}</text>
        </g>
      ))}
      {weeks.map((week, wi) => {
        const gx = pad.left + wi * groupW + groupW / 2 - (accounts.length * (barW + 2)) / 2;
        return accounts.map((acc, ai) => {
          const views = viewsByWeekAcc[`${week}|${acc.id}`] || 0;
          const bH = Math.max(2, (views / maxViews) * cH);
          return (
            <rect key={`${week}${acc.id}`} x={gx + ai * (barW + 2)} y={pad.top + cH - bH}
              width={barW} height={bH} fill={CHART_COLORS[ai % CHART_COLORS.length]} rx={3} opacity={0.85}>
              <title>{acc.username} · {fmtDate(week)}: {fmtNum(views)} views</title>
            </rect>
          );
        });
      })}
      {weeks.map((week, wi) => (
        <text key={week} x={pad.left + wi * groupW + groupW / 2} y={H - 6}
          textAnchor="middle" fill="#4b5563" fontSize={9}>{fmtDate(week)}</text>
      ))}
    </svg>
  );
}

// ─── Account modal ────────────────────────────────────────────────────────────

function AccountModal({ initial, onSave, onClose, saving }) {
  const [form, setForm] = useState({ username: initial?.username || '', followers: initial?.followers ?? '', account_type: initial?.account_type || 'Principal' });
  const [errors, setErrors] = useState({});
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  const submit = (ev) => {
    ev.preventDefault();
    const e = {};
    if (!form.username.trim()) e.username = 'Requerido';
    if (Object.keys(e).length) { setErrors(e); return; }
    const username = form.username.trim().replace(/^@*/, '@');
    const followers = form.followers !== '' ? parseIntSafe(form.followers) : null;
    onSave({ username, followers, account_type: form.account_type });
  };

  return (
    <>
      <motion.div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div className="fixed inset-0 flex items-center justify-center z-50 p-4"
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
        <div className="bg-[#151521] border border-white/8 rounded-3xl w-full max-w-sm shadow-2xl">
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
            <h2 className="font-bold text-white text-sm">{initial ? 'Editar cuenta' : 'Agregar cuenta de TikTok'}</h2>
            <button onClick={onClose} className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 text-lg transition">×</button>
          </div>
          <form onSubmit={submit} className="p-6 space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Nombre de usuario</label>
              <input value={form.username} onChange={(e) => set('username', e.target.value)} placeholder="@carrreon"
                className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none transition
                  ${errors.username ? 'border-red-500' : 'border-white/10 focus:border-brand-500'}`} />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Seguidores actuales</label>
              <input type="text" inputMode="numeric" value={form.followers} onChange={(e) => set('followers', e.target.value)} placeholder="10200"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 transition" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Tipo</label>
              <div className="flex gap-2">
                {['Principal', 'Pruebas', 'Respaldo'].map((t) => (
                  <button key={t} type="button" onClick={() => set('account_type', t)}
                    className={`flex-1 py-2 rounded-xl border text-xs font-semibold transition
                      ${form.account_type === t ? ACCOUNT_TYPE_COLORS[t] : 'border-white/10 text-gray-500 hover:border-white/20 hover:text-gray-300'}`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" disabled={saving}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-bold text-sm transition">
              {saving ? 'Guardando…' : 'Guardar cuenta'}
            </button>
          </form>
        </div>
      </motion.div>
    </>
  );
}

// ─── Add/Edit video form ──────────────────────────────────────────────────────

const EMPTY_VIDEO = {
  accountId: '', title: '', date: new Date().toISOString().slice(0, 10),
  views: '', likes: '', shares: '', comments: '', type: 'Gaming', notes: '',
};

function VideoForm({ accounts, initial, onSave, onCancel, saving }) {
  const [form, setForm] = useState(initial
    ? { accountId: initial.account_id, title: initial.title, date: initial.published_date,
        views: initial.views ?? '', likes: initial.likes ?? '', shares: initial.shares ?? '',
        comments: initial.comments ?? '', type: initial.video_type || 'Gaming', notes: initial.notes || '' }
    : { ...EMPTY_VIDEO, accountId: accounts[0]?.id || '' });
  const [errors, setErrors] = useState({});
  const titleRef = useRef(null);

  useEffect(() => { titleRef.current?.focus(); }, []);

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!form.accountId) e.accountId = 'Elige una cuenta';
    if (!form.title.trim()) e.title = 'Requerido';
    if (!form.date) e.date = 'Requerido';
    if (Object.keys(e).length) { setErrors(e); return; }
    await onSave({
      account_id: form.accountId,
      title: form.title.trim(),
      published_date: form.date,
      week_start: getWeekStart(form.date),
      views: parseIntSafe(form.views),
      likes: parseIntSafe(form.likes),
      shares: parseIntSafe(form.shares),
      comments: parseIntSafe(form.comments),
      video_type: form.type,
      notes: form.notes.trim() || null,
    });
  };

  return (
    <motion.form onSubmit={submit} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
      className="bg-[#151521] border border-brand-700/30 rounded-2xl p-5 space-y-4">

      {/* Row 1: account + date */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Cuenta</label>
          <select value={form.accountId} onChange={(e) => set('accountId', e.target.value)}
            className={`w-full bg-white/5 border rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none transition
              ${errors.accountId ? 'border-red-500' : 'border-white/10 focus:border-brand-500'}`}>
            <option value="" style={{ background: '#151521' }}>Seleccionar…</option>
            {accounts.map((a) => <option key={a.id} value={a.id} style={{ background: '#151521' }}>{a.username}</option>)}
          </select>
          {errors.accountId && <p className="text-[10px] text-red-400">{errors.accountId}</p>}
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Fecha de publicación</label>
          <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)}
            className={`w-full bg-white/5 border rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none transition
              ${errors.date ? 'border-red-500' : 'border-white/10 focus:border-brand-500'}`} />
          {form.date && <p className="text-[10px] text-gray-600">Semana: {fmtDate(getWeekStart(form.date))} – {fmtDate(getWeekEnd(getWeekStart(form.date)))}</p>}
        </div>
      </div>

      {/* Title */}
      <div className="space-y-1">
        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Título / descripción del video *</label>
        <input ref={titleRef} value={form.title} onChange={(e) => set('title', e.target.value)}
          placeholder="ej: El clutch más épico del torneo 🔥"
          className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none transition
            ${errors.title ? 'border-red-500' : 'border-white/10 focus:border-brand-500'}`} />
        {errors.title && <p className="text-[10px] text-red-400">{errors.title}</p>}
      </div>

      {/* Type chips */}
      <div className="space-y-2">
        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Tipo de contenido</label>
        <div className="flex flex-wrap gap-2">
          {VIDEO_TYPES.map(({ key, icon }) => (
            <button key={key} type="button" onClick={() => set('type', key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition
                ${form.type === key
                  ? 'bg-brand-600/30 border-brand-500/60 text-brand-200'
                  : 'border-white/10 text-gray-400 hover:border-white/20 hover:text-gray-200'}`}>
              {icon} {key}
            </button>
          ))}
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { key: 'views',    label: '👁️ Views',    placeholder: '5000' },
          { key: 'likes',    label: '❤️ Likes',    placeholder: '450' },
          { key: 'shares',   label: '🔄 Shares',   placeholder: '80' },
          { key: 'comments', label: '💬 Coms.',    placeholder: '35' },
        ].map(({ key, label, placeholder }) => (
          <div key={key} className="space-y-1">
            <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wide block">{label}</label>
            <input type="text" inputMode="numeric" value={form[key]}
              onChange={(e) => set(key, e.target.value)} placeholder={placeholder}
              className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-2 text-white placeholder-gray-700 text-sm text-center focus:outline-none focus:border-brand-500 transition" />
          </div>
        ))}
      </div>

      {/* Engagement preview */}
      {(parseIntSafe(form.views) > 0) && (
        <div className="bg-white/3 rounded-xl px-4 py-2 flex items-center gap-4 text-xs">
          <span className="text-gray-500">Engagement estimado:</span>
          <span className="font-bold text-brand-300">
            {(((parseIntSafe(form.likes) + parseIntSafe(form.shares) + parseIntSafe(form.comments)) / parseIntSafe(form.views)) * 100).toFixed(1)}%
          </span>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3 pt-1">
        <button type="button" onClick={onCancel}
          className="px-4 py-2.5 rounded-xl border border-white/10 hover:border-white/20 text-gray-400 hover:text-white text-sm transition">
          Cancelar
        </button>
        <button type="submit" disabled={saving}
          className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-bold text-sm transition flex items-center justify-center gap-2">
          {saving
            ? <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Guardando…</>
            : `${initial ? '💾 Actualizar video' : '➕ Agregar video'}`}
        </button>
      </div>
    </motion.form>
  );
}

// ─── Video card (inside a week group) ────────────────────────────────────────

function VideoCard({ video, account, onEdit, onDelete }) {
  const er = engRate(video);
  return (
    <div className="flex items-center gap-3 py-3 px-4 hover:bg-white/3 rounded-xl transition group">
      <span className="text-lg flex-shrink-0">{TYPE_ICON[video.video_type] || '📱'}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-white font-medium truncate">{video.title}</p>
        <div className="flex items-center gap-3 mt-0.5 flex-wrap">
          <span className="text-[10px] text-gray-500">{fmtDate(video.published_date)}</span>
          {account && <span className="text-[10px] text-gray-600">{account.username}</span>}
          <span className="text-[10px] text-gray-500">🎬 {video.video_type}</span>
        </div>
      </div>
      <div className="flex items-center gap-4 flex-shrink-0 text-xs">
        <div className="text-right hidden sm:block">
          <p className="text-white font-bold">{fmtNum(video.views)}</p>
          <p className="text-gray-600 text-[10px]">views</p>
        </div>
        <div className="text-right hidden sm:block">
          <p className="text-gray-300">{fmtNum(video.likes)}</p>
          <p className="text-gray-600 text-[10px]">likes</p>
        </div>
        {er && (
          <div className="text-right hidden md:block">
            <p className={`font-bold ${Number(er) >= 5 ? 'text-green-400' : Number(er) >= 2 ? 'text-yellow-400' : 'text-gray-400'}`}>{er}%</p>
            <p className="text-gray-600 text-[10px]">eng.</p>
          </div>
        )}
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
          <button onClick={() => onEdit(video)} className="w-7 h-7 rounded-lg hover:bg-white/10 text-gray-500 hover:text-white flex items-center justify-center text-xs transition">✏️</button>
          <button onClick={() => onDelete(video)} className="w-7 h-7 rounded-lg hover:bg-red-900/30 text-gray-500 hover:text-red-400 flex items-center justify-center text-xs transition">🗑️</button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export default function TikTokAnalyticsScreen() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [savingAccount, setSavingAccount] = useState(false);
  const [showVideoForm, setShowVideoForm] = useState(false);
  const [editingVideo, setEditingVideo] = useState(null);
  const [savingVideo, setSavingVideo] = useState(false);
  const [expandedWeeks, setExpandedWeeks] = useState(new Set());
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiPlan, setAiPlan] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPlanLoading, setAiPlanLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => setToast({ message, type });

  const loadData = useCallback(async () => {
    setLoading(true);
    const [{ data: accs }, { data: vids }] = await Promise.all([
      supabase.from('tiktok_accounts').select('*').eq('user_id', user.id).eq('is_active', true).order('created_at'),
      supabase.from('tiktok_videos').select('*').eq('user_id', user.id).order('published_date', { ascending: false }),
    ]);
    setAccounts(accs || []);
    setVideos(vids || []);
    setLoading(false);

    // Auto-expand the two most recent weeks
    const weeks = [...new Set((vids || []).map((v) => v.week_start))].sort().reverse().slice(0, 2);
    setExpandedWeeks(new Set(weeks));
  }, [user.id]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── Account CRUD ──────────────────────────────────────────────────────────
  const handleSaveAccount = async (data) => {
    setSavingAccount(true);
    try {
      if (editingAccount) {
        const { error } = await supabase.from('tiktok_accounts').update(data).eq('id', editingAccount.id);
        if (error) throw error;
        showToast('Cuenta actualizada ✓');
      } else {
        const { error } = await supabase.from('tiktok_accounts').insert([{ ...data, user_id: user.id }]);
        if (error) throw error;
        showToast('Cuenta agregada ✓');
      }
      setShowAddModal(false); setEditingAccount(null);
      await loadData();
    } catch (err) { showToast(err.message, 'error'); }
    finally { setSavingAccount(false); }
  };

  const handleDeleteAccount = async (acc) => {
    if (!confirm(`¿Eliminar "${acc.username}"? Se borrarán también todos sus videos.`)) return;
    const { error } = await supabase.from('tiktok_accounts').delete().eq('id', acc.id);
    if (error) { showToast(error.message, 'error'); return; }
    showToast('Cuenta eliminada'); await loadData();
  };

  // ── Video CRUD ────────────────────────────────────────────────────────────
  const handleSaveVideo = async (data) => {
    setSavingVideo(true);
    try {
      if (editingVideo) {
        const { error } = await supabase.from('tiktok_videos').update(data).eq('id', editingVideo.id);
        if (error) throw error;
        showToast('Video actualizado ✓');
        setEditingVideo(null);
      } else {
        const { error } = await supabase.from('tiktok_videos').insert([{ ...data, user_id: user.id }]);
        if (error) throw error;
        showToast('Video guardado ✓');
        setShowVideoForm(false);
        // auto-expand that week
        setExpandedWeeks((prev) => new Set([...prev, data.week_start]));
      }
      await loadData();
    } catch (err) { showToast(err.message, 'error'); }
    finally { setSavingVideo(false); }
  };

  const handleDeleteVideo = async (video) => {
    if (!confirm(`¿Eliminar "${video.title}"?`)) return;
    const { error } = await supabase.from('tiktok_videos').delete().eq('id', video.id);
    if (error) { showToast(error.message, 'error'); return; }
    showToast('Video eliminado'); await loadData();
  };

  // ── AI ────────────────────────────────────────────────────────────────────
  const handleAiAnalysis = async () => {
    if (!hasApiKey()) { showToast('Configura tu Anthropic API Key en ⚙️ Settings.', 'error'); return; }
    setAiLoading(true); setAiAnalysis(null); setAiPlan(null);
    try {
      const recentVideos = [...videos].slice(0, 50).map((v) => {
        const acc = accounts.find((a) => a.id === v.account_id);
        return {
          fecha: v.published_date,
          semana: fmtDate(v.week_start),
          cuenta: acc?.username || '–',
          tipo: v.video_type,
          titulo: v.title,
          views: v.views,
          likes: v.likes,
          shares: v.shares,
          comentarios: v.comments,
          engagement: engRate(v) ? `${engRate(v)}%` : null,
        };
      });
      const typeBreakdown = VIDEO_TYPES.map(({ key }) => {
        const typeVids = videos.filter((v) => v.video_type === key);
        if (!typeVids.length) return null;
        const totalViews = typeVids.reduce((s, v) => s + (v.views || 0), 0);
        const avgEng = typeVids.map(engRate).filter(Boolean);
        return {
          tipo: key,
          cantidad: typeVids.length,
          views_total: totalViews,
          views_promedio: Math.round(totalViews / typeVids.length),
          engagement_promedio: avgEng.length ? (avgEng.reduce((s, e) => s + Number(e), 0) / avgEng.length).toFixed(1) + '%' : null,
        };
      }).filter(Boolean);

      const prompt = `Analiza estos datos de rendimiento de TikTok de un streamer:

Cuentas: ${accounts.map((a) => `${a.username} (${a.account_type}, ${fmtNum(a.followers)} seguidores)`).join(', ')}

Rendimiento por tipo de contenido:
${JSON.stringify(typeBreakdown, null, 2)}

Últimos ${recentVideos.length} videos publicados:
${JSON.stringify(recentVideos, null, 2)}

Como experto en crecimiento de TikTok, responde:
1. ¿Qué tipos de contenido funcionan mejor y por qué? (compara views y engagement)
2. ¿Qué patrones tienen los videos más exitosos? (título, tipo, engagement)
3. ¿Qué debería publicar más esta semana? (recomendaciones concretas)
4. ¿En qué métrica debería enfocarse: más views o mejor engagement? ¿Por qué?
5. Una estrategia específica para duplicar las views en 30 días.

Responde directo, práctico, máximo 400 palabras. Usa ## headers y - bullets.`;

      const result = await askClaude(prompt, { maxTokens: 1400 });
      setAiAnalysis(result);
    } catch (err) { showToast(err.message, 'error'); }
    finally { setAiLoading(false); }
  };

  const handleAiPlan = async () => {
    if (!aiAnalysis || !hasApiKey()) return;
    setAiPlanLoading(true);
    try {
      const prompt = `Basándote en este análisis de TikTok:

${aiAnalysis}

Genera un plan de contenido para esta semana:
- Cuántos videos publicar (basado en histórico)
- 4-5 ideas específicas (tipo, gancho, formato exacto)
- Mejores días/horarios para publicar
- Qué métricas revisar al final de la semana

Máximo 250 palabras. Lista numerada. Sé muy concreto y accionable.`;
      setAiPlan(await askClaude(prompt, { maxTokens: 700 }));
    } catch (err) { showToast(err.message, 'error'); }
    finally { setAiPlanLoading(false); }
  };

  // ── Derived ───────────────────────────────────────────────────────────────

  const sortedWeeks = [...new Set(videos.map((v) => v.week_start))].sort().reverse();
  const videosByWeek = sortedWeeks.reduce((acc, w) => {
    acc[w] = videos.filter((v) => v.week_start === w);
    return acc;
  }, {});

  const allTimeTopVideos = [...videos].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 5);

  const typeStats = VIDEO_TYPES.map(({ key, icon }) => {
    const tv = videos.filter((v) => v.video_type === key);
    if (!tv.length) return null;
    const totalViews = tv.reduce((s, v) => s + (v.views || 0), 0);
    const avgViews = Math.round(totalViews / tv.length);
    return { key, icon, count: tv.length, totalViews, avgViews };
  }).filter(Boolean).sort((a, b) => b.avgViews - a.avgViews);

  const totalViews = videos.reduce((s, v) => s + (v.views || 0), 0);
  const totalLikes = videos.reduce((s, v) => s + (v.likes || 0), 0);
  const globalEng = totalViews
    ? (((totalLikes + videos.reduce((s, v) => s + (v.shares || 0), 0) + videos.reduce((s, v) => s + (v.comments || 0), 0)) / totalViews) * 100).toFixed(1)
    : null;

  const toggleWeek = (w) => setExpandedWeeks((prev) => {
    const next = new Set(prev);
    next.has(w) ? next.delete(w) : next.add(w);
    return next;
  });

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-4 sm:space-y-6">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-black text-white">📱 TikTok Analytics</h1>
          <p className="text-sm text-gray-500 mt-1">Registra cada video y analiza qué contenido funciona mejor</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => { setShowVideoForm((v) => !v); setEditingVideo(null); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition">
            {showVideoForm ? '✕ Cancelar' : '➕ Agregar video'}
          </button>
          <button onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 hover:border-white/20 text-gray-300 hover:text-white text-sm font-medium transition">
            👤 Cuentas
          </button>
        </div>
      </div>

      {/* Account pills */}
      {accounts.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {accounts.map((acc, i) => (
            <div key={acc.id} className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/8">
              <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
              <span className="text-sm font-medium text-white">{acc.username}</span>
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-bold ${ACCOUNT_TYPE_COLORS[acc.account_type]}`}>{acc.account_type}</span>
              <span className="text-xs text-gray-500">{fmtNum(acc.followers)}</span>
              <button onClick={() => { setEditingAccount(acc); setShowAddModal(true); }}
                className="text-gray-600 hover:text-gray-300 text-xs transition ml-1">✏️</button>
              <button onClick={() => handleDeleteAccount(acc)}
                className="text-gray-600 hover:text-red-400 text-xs transition">🗑️</button>
            </div>
          ))}
        </div>
      )}

      {/* No accounts state */}
      {!loading && accounts.length === 0 && (
        <div className="text-center py-12 border border-white/5 rounded-2xl space-y-3">
          <p className="text-4xl">📱</p>
          <p className="text-gray-500 text-sm">Primero agrega una cuenta de TikTok</p>
          <button onClick={() => setShowAddModal(true)}
            className="text-brand-400 hover:text-brand-300 text-sm transition">➕ Agregar cuenta</button>
        </div>
      )}

      {/* Add video form */}
      <AnimatePresence>
        {(showVideoForm || editingVideo) && accounts.length > 0 && (
          <VideoForm
            accounts={accounts}
            initial={editingVideo}
            onSave={handleSaveVideo}
            onCancel={() => { setShowVideoForm(false); setEditingVideo(null); }}
            saving={savingVideo}
          />
        )}
      </AnimatePresence>

      {/* Overview stats */}
      {videos.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          {[
            { label: 'Videos totales', value: videos.length, icon: '🎬', color: 'text-brand-300' },
            { label: 'Views totales', value: fmtNum(totalViews), icon: '👁️', color: 'text-white' },
            { label: 'Engagement global', value: globalEng ? `${globalEng}%` : '–', icon: '💥', color: globalEng && Number(globalEng) >= 5 ? 'text-green-400' : 'text-yellow-400' },
            { label: 'Semanas activas', value: sortedWeeks.length, icon: '📆', color: 'text-purple-300' },
          ].map((s) => (
            <div key={s.label} className="bg-[#151521] border border-white/8 rounded-2xl p-4">
              <p className="text-lg">{s.icon}</p>
              <p className={`text-xl font-black mt-1 ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-gray-500 mt-0.5 uppercase tracking-wide">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Videos by week */}
      {loading ? (
        <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : sortedWeeks.length === 0 && accounts.length > 0 ? (
        <div className="text-center py-12 border border-dashed border-white/10 rounded-2xl space-y-3">
          <p className="text-3xl">🎬</p>
          <p className="text-gray-500 text-sm">Agrega tu primer video para empezar a trackear</p>
          <button onClick={() => setShowVideoForm(true)} className="text-brand-400 hover:text-brand-300 text-sm transition">➕ Agregar video</button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Videos por semana</p>
          {sortedWeeks.map((week) => {
            const wVideos = videosByWeek[week] || [];
            const summary = weekSummary(wVideos);
            const isOpen = expandedWeeks.has(week);
            const weekEnd = getWeekEnd(week);
            return (
              <div key={week} className="bg-[#151521] border border-white/8 rounded-2xl overflow-hidden">
                {/* Week header */}
                <button onClick={() => toggleWeek(week)}
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/3 transition text-left">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-bold text-white text-sm">
                        {fmtDate(week)} – {fmtDate(weekEnd)}
                      </span>
                      <span className="text-[10px] text-gray-500 bg-white/5 px-2 py-0.5 rounded-full">
                        {wVideos.length} video{wVideos.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 mt-1.5 flex-wrap">
                      <span className="text-xs text-gray-300">👁️ {fmtNum(summary.views)}</span>
                      <span className="text-xs text-gray-400">❤️ {fmtNum(summary.likes)}</span>
                      {summary.eng && (
                        <span className={`text-xs font-semibold ${Number(summary.eng) >= 5 ? 'text-green-400' : Number(summary.eng) >= 2 ? 'text-yellow-400' : 'text-gray-400'}`}>
                          💥 {summary.eng}% eng.
                        </span>
                      )}
                      {/* type breakdown pills */}
                      {Object.entries(
                        wVideos.reduce((acc, v) => { acc[v.video_type] = (acc[v.video_type] || 0) + 1; return acc; }, {})
                      ).map(([type, count]) => (
                        <span key={type} className="text-[10px] text-gray-500">{TYPE_ICON[type]} {count}</span>
                      ))}
                    </div>
                  </div>
                  <span className={`text-gray-600 transition-transform duration-200 flex-shrink-0 ${isOpen ? 'rotate-180' : ''}`}>▾</span>
                </button>

                {/* Week videos */}
                {isOpen && (
                  <div className="border-t border-white/5 divide-y divide-white/3">
                    {[...wVideos].sort((a, b) => (b.views || 0) - (a.views || 0)).map((v) => (
                      <VideoCard key={v.id} video={v}
                        account={accounts.find((a) => a.id === v.account_id)}
                        onEdit={(v) => { setEditingVideo(v); setShowVideoForm(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                        onDelete={handleDeleteVideo} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Top videos + type breakdown — only when enough data */}
      {videos.length >= 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top 5 videos */}
          <div className="bg-[#151521] border border-white/8 rounded-2xl p-5 space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">🏆 Top 5 videos</p>
            {allTimeTopVideos.map((v, i) => (
              <div key={v.id} className="flex items-center gap-3">
                <span className="text-sm w-5 text-center font-black text-gray-600">#{i + 1}</span>
                <span>{TYPE_ICON[v.video_type] || '📱'}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-white font-medium truncate">{v.title}</p>
                  <p className="text-[10px] text-gray-600 mt-0.5">{fmtDate(v.published_date)} · {v.video_type}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xs font-bold text-brand-300">{fmtNum(v.views)}</p>
                  <p className="text-[9px] text-gray-600">views</p>
                </div>
              </div>
            ))}
          </div>

          {/* Type performance */}
          <div className="bg-[#151521] border border-white/8 rounded-2xl p-5 space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">📊 Rendimiento por tipo</p>
            {typeStats.map((t, i) => {
              const maxAvg = typeStats[0]?.avgViews || 1;
              const pct = (t.avgViews / maxAvg) * 100;
              return (
                <div key={t.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-300">{t.icon} {t.key} <span className="text-gray-600">({t.count} vid.)</span></span>
                    <span className="text-white font-semibold">{fmtNum(t.avgViews)} views/vid</span>
                  </div>
                  <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Weekly views chart */}
      {sortedWeeks.length >= 2 && accounts.length > 0 && (
        <div className="bg-[#151521] border border-white/8 rounded-2xl p-5 space-y-3">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">📈 Views semanales por cuenta</p>
          <WeeklyBarChart videos={videos} accounts={accounts} />
          <div className="flex gap-3 flex-wrap">
            {accounts.map((acc, i) => (
              <div key={acc.id} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                <span className="text-[10px] text-gray-500">{acc.username}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Analysis */}
      {videos.length >= 3 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Análisis con IA</p>
              <p className="text-xs text-gray-600 mt-0.5">Claude analiza tus videos y da recomendaciones específicas</p>
            </div>
            <motion.button onClick={handleAiAnalysis} disabled={aiLoading}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600
                hover:from-fuchsia-500 hover:to-purple-500 disabled:opacity-60 text-white font-bold text-sm transition shadow-lg shadow-fuchsia-900/30">
              {aiLoading
                ? <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Analizando…</>
                : '🤖 Analizar con IA'}
            </motion.button>
          </div>

          <AnimatePresence>
            {aiAnalysis && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                className="bg-[#151521] border border-fuchsia-700/30 rounded-2xl p-6 space-y-4">
                <p className="text-xs font-bold text-fuchsia-400 uppercase tracking-widest">🤖 Análisis de Claude</p>
                <MD text={aiAnalysis} />
                <div className="pt-2 border-t border-white/5">
                  <motion.button onClick={handleAiPlan} disabled={aiPlanLoading}
                    whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl
                      bg-sky-900/30 border border-sky-700/40 hover:border-sky-500/60
                      text-sky-300 font-semibold text-sm transition disabled:opacity-60">
                    {aiPlanLoading
                      ? <><span className="w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />Generando…</>
                      : '📅 Generar plan de contenido para esta semana'}
                  </motion.button>
                </div>
              </motion.div>
            )}
            {aiPlan && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                className="bg-[#151521] border border-sky-700/30 rounded-2xl p-6 space-y-3">
                <p className="text-xs font-bold text-sky-400 uppercase tracking-widest">📅 Plan de contenido — esta semana</p>
                <MD text={aiPlan} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Modals */}
      <AnimatePresence>
        {showAddModal && (
          <AccountModal
            initial={editingAccount}
            onSave={handleSaveAccount}
            onClose={() => { setShowAddModal(false); setEditingAccount(null); }}
            saving={savingAccount}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
