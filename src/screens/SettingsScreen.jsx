/**
 * SettingsScreen.jsx — 5-tab Settings: Cuenta, Apariencia, Integraciones, Grupos, Datos.
 */
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  User, Palette, Plug, Users, Database, Settings,
  Key, CheckCircle, AlertCircle, Trash2, Download, Upload,
  Plus, X, ChevronRight, Eye, EyeOff, RefreshCw, Sparkles,
  Copy, Check, Bot, Shield, Mail, Lock,
} from 'lucide-react';
import { getApiKey, setApiKey, askClaude, hasApiKey } from '../lib/anthropic';
import { loadGroups, saveGroups, DEFAULT_GROUPS } from '../lib/groups';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { THEMES, getTheme, applyTheme } from '../lib/theme';
import { ChevronDown } from 'lucide-react';

const COLOR_PRESETS = ['#6366f1','#22c55e','#f97316','#ec4899','#eab308','#94a3b8','#06b6d4','#8b5cf6','#ef4444','#14b8a6'];

const TABS = [
  { id: 'cuenta',        label: 'Cuenta',       icon: User },
  { id: 'apariencia',    label: 'Apariencia',   icon: Palette },
  { id: 'integraciones', label: 'Integraciones',icon: Plug },
  { id: 'grupos',        label: 'Grupos',       icon: Users },
  { id: 'datos',         label: 'Datos',        icon: Database },
];

function formatSupabaseError(error) {
  const msg = error?.message || String(error);
  if (/column .* does not exist|Could not find/.test(msg)) {
    const col = msg.match(/["']([^"']+)["']/)?.[1] || 'desconocida';
    return `Error de estructura: la columna "${col}" no existe.`;
  }
  if (/row.level security|permission denied|not authorized/i.test(msg)) {
    return 'Error de autenticación: verifica que estés logueado.';
  }
  if (/invalid input syntax for type uuid/i.test(msg)) {
    const val = msg.match(/: "([^"]+)"/)?.[1] || '?';
    return `ID inválido: "${val}" no es un UUID. Elimina los ids del JSON.`;
  }
  return msg;
}

function isValidUUID(str) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

function normalizeStream(s, userId) {
  const {
    id, groupId, group_color, group_name,
    micro_activities, microActivities, completed,
    doneAt, avgViewers, peakViewers, newSubs, createdAt,
    ...rest
  } = s;
  const cleaned = {
    ...(id && isValidUUID(id) ? { id } : {}),
    ...rest,
    group_id: rest.group_id || groupId || null,
    done_at: rest.done_at || doneAt || null,
    avg_viewers: rest.avg_viewers ?? avgViewers ?? null,
    peak_viewers: rest.peak_viewers ?? peakViewers ?? null,
    new_subs: rest.new_subs ?? newSubs ?? null,
    created_at: rest.created_at || createdAt || null,
    user_id: userId,
  };
  return Object.fromEntries(Object.entries(cleaned).filter(([, v]) => v !== undefined && v !== null));
}

// ─── Tab: Cuenta ──────────────────────────────────────────────────────────────
function TabCuenta({ user }) {
  const [displayName, setDisplayName] = useState(user?.user_metadata?.display_name || '');
  const [savingName, setSavingName] = useState(false);
  const [showPassModal, setShowPassModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [deleteStep, setDeleteStep] = useState(0);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const initial = (user?.email?.[0] || 'U').toUpperCase();

  const handleSaveName = async () => {
    setSavingName(true);
    const { error } = await supabase.auth.updateUser({ data: { display_name: displayName } });
    setSavingName(false);
    if (error) toast.error('Error al guardar nombre');
    else toast.success('Nombre actualizado');
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 8) { toast.error('Mínimo 8 caracteres'); return; }
    setSavingPass(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPass(false);
    if (error) toast.error(error.message);
    else { toast.success('Contraseña actualizada'); setShowPassModal(false); setNewPassword(''); }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'ELIMINAR') { toast.error('Escribe ELIMINAR para confirmar'); return; }
    toast.error('Contacta soporte para eliminar tu cuenta permanentemente.');
    setDeleteStep(0);
  };

  return (
    <div className="space-y-5">
      {/* Avatar + nombre */}
      <div className="card p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <User size={15} className="text-brand-400" /> Perfil
        </h3>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-600 to-purple-600 flex items-center justify-center text-2xl font-black text-white flex-shrink-0">
            {initial}
          </div>
          <div className="flex-1 space-y-2">
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Tu nombre o alias"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-brand-500 transition"
            />
            <p className="text-xs text-gray-600">{user?.email}</p>
          </div>
        </div>
        <button onClick={handleSaveName} disabled={savingName}
          className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition disabled:opacity-60">
          {savingName ? 'Guardando...' : 'Guardar nombre'}
        </button>
      </div>

      {/* Seguridad */}
      <div className="card p-5 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Lock size={15} className="text-brand-400" /> Seguridad
        </h3>
        <button onClick={() => setShowPassModal(true)}
          className="w-full flex items-center justify-between p-3 rounded-xl border border-white/10 hover:border-white/20 text-gray-300 hover:text-white transition text-sm">
          <span className="flex items-center gap-2"><Lock size={14} /> Cambiar contraseña</span>
          <ChevronRight size={14} className="text-gray-600" />
        </button>
      </div>

      {/* Zona peligrosa */}
      <div className="card p-5 space-y-3 border border-red-900/30 bg-red-950/10">
        <h3 className="text-sm font-bold text-red-400 flex items-center gap-2">
          <AlertCircle size={15} /> Zona peligrosa
        </h3>
        {deleteStep === 0 && (
          <button onClick={() => setDeleteStep(1)}
            className="w-full py-2.5 rounded-xl border border-red-800/40 hover:border-red-600/60 text-red-400 hover:text-red-300 text-sm transition flex items-center justify-center gap-2">
            <Trash2 size={14} /> Eliminar cuenta
          </button>
        )}
        {deleteStep === 1 && (
          <div className="space-y-3">
            <p className="text-xs text-red-300">Esta acción es irreversible. Escribe <span className="font-bold font-mono">ELIMINAR</span> para confirmar:</p>
            <input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="ELIMINAR"
              className="w-full bg-red-950/30 border border-red-800/40 rounded-xl px-4 py-2.5 text-red-300 text-sm font-mono focus:outline-none focus:border-red-500 transition" />
            <div className="flex gap-2">
              <button onClick={() => { setDeleteStep(0); setDeleteConfirm(''); }}
                className="flex-1 py-2 rounded-xl border border-white/10 text-gray-400 text-sm transition hover:text-white">Cancelar</button>
              <button onClick={handleDeleteAccount}
                className="flex-1 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white text-sm font-bold transition">Confirmar</button>
            </div>
          </div>
        )}
      </div>

      {/* Change password modal */}
      <AnimatePresence>
        {showPassModal && (
          <>
            <motion.div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPassModal(false)} />
            <motion.div className="fixed inset-0 flex items-center justify-center z-50 p-4"
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <div className="bg-surface border border-white/10 rounded-2xl p-6 w-full max-w-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white">Nueva contraseña</h3>
                  <button onClick={() => setShowPassModal(false)} className="text-gray-500 hover:text-white transition">
                    <X size={18} />
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-brand-500 transition pr-10"
                  />
                  <button onClick={() => setShowPass((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition">
                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <button onClick={handleChangePassword} disabled={savingPass}
                  className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition disabled:opacity-60">
                  {savingPass ? 'Guardando...' : 'Cambiar contraseña'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Tab: Apariencia ──────────────────────────────────────────────────────────
function TabApariencia() {
  const [activeTheme, setActiveTheme] = useState(getTheme);

  const handleSelectTheme = (id) => {
    setActiveTheme(id);
    applyTheme(id);
    toast.success(`Tema "${THEMES.find((t) => t.id === id)?.label}" aplicado`);
  };

  const themeIcons = {
    dark:  { icon: '🌑', desc: 'Clásico oscuro' },
    abyss: { icon: '🖤', desc: 'Más profundo' },
    warm:  { icon: '🔥', desc: 'Tonos ámbar cálidos' },
    light: { icon: '☀️', desc: 'Modo claro' },
  };

  return (
    <div className="space-y-5">
      <div className="card p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Palette size={15} className="text-brand-400" /> Tema de la aplicación
        </h3>
        <p className="text-xs text-gray-500">El cambio se aplica inmediatamente en toda la app y se guarda para la próxima vez que entres.</p>

        <div className="grid grid-cols-2 gap-3">
          {THEMES.map((t) => {
            const isActive = activeTheme === t.id;
            const meta = themeIcons[t.id];
            return (
              <motion.button
                key={t.id}
                onClick={() => handleSelectTheme(t.id)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className={`relative p-3 rounded-xl border-2 transition-all text-left space-y-2 overflow-hidden
                  ${isActive ? 'border-brand-500 ring-1 ring-brand-500/30' : 'border-white/10 hover:border-white/25'}`}
              >
                {/* Mini preview */}
                <div className="w-full h-14 rounded-lg overflow-hidden relative"
                  style={{ background: t.bg, border: '1px solid rgba(255,255,255,0.08)' }}>
                  {/* Fake sidebar */}
                  <div className="absolute left-0 top-0 bottom-0 w-6" style={{ background: t.surface }} />
                  {/* Fake content */}
                  <div className="absolute left-8 top-2 right-2 space-y-1.5">
                    <div className="h-1.5 rounded-full w-12" style={{ background: t.accent, opacity: 0.8 }} />
                    <div className="h-1 rounded-full w-16" style={{ background: t.surface, opacity: 0.6 }} />
                    <div className="h-1 rounded-full w-10" style={{ background: t.surface, opacity: 0.4 }} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base leading-none">{meta.icon}</span>
                  <div>
                    <p className="text-xs font-bold text-white">{t.label}</p>
                    <p className="text-[10px] text-gray-500">{meta.desc}</p>
                  </div>
                  {isActive && (
                    <div className="ml-auto w-4 h-4 rounded-full bg-brand-500 flex items-center justify-center flex-shrink-0">
                      <Check size={9} className="text-white" strokeWidth={3} />
                    </div>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Tab: Integraciones ───────────────────────────────────────────────────────
function TabIntegraciones() {
  const [apiKey, setApiKeyState] = useState(getApiKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const handleSave = () => {
    setApiKey(apiKey.trim());
    toast.success('API Key guardada');
    setTestResult(null);
  };

  const handleTest = async () => {
    if (!apiKey.trim()) { toast.error('Ingresa tu API Key primero'); return; }
    setTesting(true);
    setTestResult(null);
    try {
      setApiKey(apiKey.trim());
      const res = await askClaude('Responde solo con "OK"', { maxTokens: 10 });
      setTestResult({ ok: true, msg: `Conexión exitosa · ${res.trim()}` });
    } catch (e) {
      setTestResult({ ok: false, msg: e.message });
    } finally {
      setTesting(false);
    }
  };

  const maskedKey = apiKey ? apiKey.slice(0, 12) + '•'.repeat(Math.max(0, apiKey.length - 16)) + apiKey.slice(-4) : '';

  return (
    <div className="space-y-5">
      {/* Anthropic */}
      <div className="card p-5 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Bot size={15} className="text-fuchsia-400" /> Anthropic Claude
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">Para AI Magic: títulos, tweets, ideas y más. Se guarda solo en tu navegador.</p>
          </div>
          {apiKey && <span className="text-[10px] bg-green-900/30 text-green-400 border border-green-800/30 px-2 py-0.5 rounded-full flex items-center gap-1">
            <CheckCircle size={9} /> Activa
          </span>}
        </div>

        <div className="space-y-2">
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => { setApiKeyState(e.target.value); setTestResult(null); }}
              placeholder="sk-ant-api03-..."
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-brand-500 transition font-mono pr-10"
            />
            <button onClick={() => setShowKey((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition">
              {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {apiKey && !showKey && (
            <p className="text-[11px] text-gray-600 font-mono px-1">{maskedKey}</p>
          )}
        </div>

        <div className="flex gap-2">
          <button onClick={handleTest} disabled={testing || !apiKey.trim()}
            className="flex-1 py-2.5 rounded-xl border border-white/10 hover:border-white/20 text-gray-300 hover:text-white text-sm transition disabled:opacity-50 flex items-center justify-center gap-2">
            {testing ? <RefreshCw size={13} className="animate-spin" /> : <Shield size={13} />}
            Probar
          </button>
          <button onClick={handleSave} disabled={!apiKey.trim()}
            className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition disabled:opacity-50">
            Guardar
          </button>
          {apiKey && <button onClick={() => { setApiKey(''); setApiKeyState(''); toast.success('API Key eliminada'); }}
            className="w-10 h-10 rounded-xl border border-red-800/40 hover:border-red-600 text-red-400 hover:text-red-300 transition flex items-center justify-center">
            <Trash2 size={14} />
          </button>}
        </div>

        <AnimatePresence>
          {testResult && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${testResult.ok
                ? 'bg-green-900/20 border-green-800/30 text-green-400'
                : 'bg-red-900/20 border-red-800/30 text-red-400'}`}>
              {testResult.ok ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
              {testResult.msg}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Supabase status */}
      <div className="card p-5 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Database size={15} className="text-brand-400" /> Supabase
        </h3>
        <div className="flex items-center gap-2 text-xs text-green-400 bg-green-900/20 border border-green-800/30 rounded-xl px-3 py-2">
          <CheckCircle size={12} /> Base de datos conectada
        </div>
      </div>

      {/* Future */}
      <div className="card p-5 space-y-3 opacity-50">
        <h3 className="text-sm font-bold text-gray-400">Próximamente</h3>
        {['Twitch API', 'YouTube Analytics', 'Discord Webhook', 'Streamlabs OBS'].map((s) => (
          <div key={s} className="flex items-center justify-between p-3 rounded-xl border border-white/5 text-gray-500 text-sm">
            <span>{s}</span>
            <span className="text-[10px] bg-white/5 px-2 py-0.5 rounded-full">Soon</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Tab: Grupos ──────────────────────────────────────────────────────────────
function TabGrupos() {
  const [groups, setGroups] = useState(loadGroups);

  const updateGroup = (i, field, val) =>
    setGroups((prev) => prev.map((g, idx) => idx === i ? { ...g, [field]: val } : g));

  const addGroup = () => {
    setGroups((prev) => [...prev, { id: `grupo-${Date.now()}`, name: 'Nuevo grupo', color: '#6366f1' }]);
  };

  const removeGroup = (i) => setGroups((prev) => prev.filter((_, idx) => idx !== i));

  const handleSave = () => {
    saveGroups(groups);
    toast.success('Grupos guardados');
  };

  return (
    <div className="space-y-5">
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Users size={15} className="text-brand-400" /> Grupos personalizados
          </h3>
          <button onClick={() => { setGroups([...DEFAULT_GROUPS]); }}
            className="text-xs text-gray-600 hover:text-gray-400 transition flex items-center gap-1">
            <RefreshCw size={11} /> Restablecer
          </button>
        </div>
        <p className="text-xs text-gray-500">Organiza tus streams por grupo o personas. El color y nombre se muestran en toda la app.</p>

        <div className="space-y-2">
          {groups.map((g, i) => (
            <motion.div key={g.id || i} layout
              className="flex items-center gap-2 bg-white/3 rounded-xl p-2">
              <div className="relative flex-shrink-0">
                <input type="color" value={g.color} onChange={(e) => updateGroup(i, 'color', e.target.value)}
                  className="w-9 h-9 rounded-lg cursor-pointer border-0 bg-transparent p-0 opacity-0 absolute inset-0" />
                <div className="w-9 h-9 rounded-lg border-2 border-white/10 pointer-events-none transition"
                  style={{ background: g.color }} />
              </div>
              <input value={g.name} onChange={(e) => updateGroup(i, 'name', e.target.value)}
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand-500 transition" />
              <span className="text-[10px] text-gray-700 font-mono w-20 truncate flex-shrink-0 hidden sm:block">{g.id}</span>
              <button onClick={() => removeGroup(i)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-900/20 transition flex-shrink-0">
                <X size={15} />
              </button>
            </motion.div>
          ))}
        </div>

        <div className="flex gap-1.5 flex-wrap">
          {COLOR_PRESETS.map((c) => (
            <button key={c} onClick={() => {}} className="w-5 h-5 rounded-full border-2 border-white/10 hover:scale-110 transition" style={{ background: c }} />
          ))}
        </div>

        <div className="flex gap-2">
          <button onClick={addGroup}
            className="flex-1 py-2.5 rounded-xl border border-white/10 hover:border-white/20 text-gray-400 hover:text-white text-sm transition flex items-center justify-center gap-2">
            <Plus size={14} /> Agregar grupo
          </button>
          <button onClick={handleSave}
            className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition">
            Guardar grupos
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Tab: Datos ───────────────────────────────────────────────────────────────
function TabDatos({ user }) {
  const [exportLoading, setExportLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [rawText, setRawText] = useState('');
  const [generatedJSON, setGeneratedJSON] = useState('');
  const [converting, setConverting] = useState(false);
  const [importingGenerated, setImportingGenerated] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const groups = loadGroups();

  const importData = async (data) => {
    const ideasArray = data.ideas || data.soloIdeas || [];
    if (!data.streams?.length && !data.debriefs?.length && !data.goals?.length && !ideasArray.length) {
      throw new Error('El JSON no contiene datos válidos.');
    }

    if (Array.isArray(data.groups) && data.groups.length) {
      const validGroups = data.groups.filter((g) => g.id && g.name && g.color);
      if (validGroups.length) { saveGroups(validGroups); }
    }

    if (data.streams?.length) {
      const normalized = data.streams.map((s) => normalizeStream(s, user.id));
      const withId = normalized.filter((s) => s.id);
      const withoutId = normalized.filter((s) => !s.id);
      if (withId.length) {
        const { error } = await supabase.from('streams').upsert(withId, { onConflict: 'id' });
        if (error) throw new Error(formatSupabaseError(error));
      }
      if (withoutId.length) {
        const { error } = await supabase.from('streams').insert(withoutId);
        if (error) throw new Error(formatSupabaseError(error));
      }
    }

    if (data.debriefs?.length) {
      const normalized = data.debriefs.map(({ id, ...d }) => ({
        ...(id && isValidUUID(id) ? { id } : {}), ...d, user_id: user.id,
      }));
      const withId = normalized.filter((d) => d.id);
      const withoutId = normalized.filter((d) => !d.id);
      if (withId.length) { const { error } = await supabase.from('debriefs').upsert(withId, { onConflict: 'id' }); if (error) throw new Error(formatSupabaseError(error)); }
      if (withoutId.length) { const { error } = await supabase.from('debriefs').insert(withoutId); if (error) throw new Error(formatSupabaseError(error)); }
    }

    if (data.goals?.length) {
      const normalized = data.goals.map(({ id, ...g }) => ({
        ...(id && isValidUUID(id) ? { id } : {}), ...g, user_id: user.id,
      }));
      const withId = normalized.filter((g) => g.id);
      const withoutId = normalized.filter((g) => !g.id);
      if (withId.length) { const { error } = await supabase.from('setup_goals').upsert(withId, { onConflict: 'id' }); if (error) throw new Error(formatSupabaseError(error)); }
      if (withoutId.length) { const { error } = await supabase.from('setup_goals').insert(withoutId); if (error) throw new Error(formatSupabaseError(error)); }
    }

    if (ideasArray.length) {
      const normalized = ideasArray.map(({ id, title, category, notes, description }) => ({
        ...(id && isValidUUID(id) ? { id } : {}),
        title: title || '', category: category || 'Otro',
        notes: notes || description || null, user_id: user.id,
      })).filter((i) => i.title);
      const withId = normalized.filter((i) => i.id);
      const withoutId = normalized.filter((i) => !i.id);
      if (withId.length) { const { error } = await supabase.from('solo_ideas').upsert(withId, { onConflict: 'id' }); if (error) throw new Error(formatSupabaseError(error)); }
      if (withoutId.length) { const { error } = await supabase.from('solo_ideas').insert(withoutId); if (error) throw new Error(formatSupabaseError(error)); }
    }

    window.dispatchEvent(new CustomEvent('importCompleted'));
  };

  const handleExport = async () => {
    setExportLoading(true);
    try {
      const [{ data: streams }, { data: debriefs }, { data: goals }, { data: ideas }] = await Promise.all([
        supabase.from('streams').select('*').eq('user_id', user.id),
        supabase.from('debriefs').select('*').eq('user_id', user.id),
        supabase.from('setup_goals').select('*').eq('user_id', user.id),
        supabase.from('solo_ideas').select('*').eq('user_id', user.id),
      ]);
      const blob = new Blob([JSON.stringify({
        streams: streams || [], debriefs: debriefs || [],
        goals: goals || [], ideas: ideas || [],
        exportedAt: new Date().toISOString(),
      }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `scc-export-${new Date().toISOString().slice(0,10)}.json`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Datos exportados`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExportLoading(false);
    }
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImporting(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        await importData(data);
        toast.success('Datos importados correctamente');
      } catch (err) {
        toast.error(err.message);
      } finally {
        setImporting(false);
      }
    };
    reader.onerror = () => { toast.error('Error al leer el archivo'); setImporting(false); };
    reader.readAsText(file);
    e.target.value = '';
  };

  const buildPromptTemplate = () => {
    const today = new Date().toISOString().slice(0, 10);
    const groupLines = groups.map((g) => `  - "${g.id}" → ${g.name}`).join('\n');
    return `Convierte mis ideas de streams al siguiente formato JSON exacto. NO añadas texto extra, solo devuelve el JSON válido.

FORMATO REQUERIDO:
{
  "streams": [
    {
      "title": "Título del stream",
      "date": "YYYY-MM-DD",
      "group_id": "id-del-grupo",
      "description": "Descripción breve (opcional)",
      "tags": ["tag1", "tag2"],
      "notes": "Notas adicionales (opcional)"
    }
  ]
}

GRUPOS DISPONIBLES (usa exactamente el id entre comillas):
${groupLines}

REGLAS IMPORTANTES:
- Las fechas deben ser en formato YYYY-MM-DD (hoy es ${today})
- group_id debe ser EXACTAMENTE uno de los ids listados arriba
- tags debe ser un array de strings (puede estar vacío: [])
- Si no se menciona fecha, usa fechas futuras cercanas a hoy
- Infiere el group_id por los nombres de personas mencionados
- NO incluyas campos: id, micro_activities, completed, groupId
- Devuelve SOLO el JSON, sin markdown, sin explicaciones

MIS IDEAS:
[PEGA AQUÍ TUS IDEAS DE STREAMS]`;
  };

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(buildPromptTemplate());
    setPromptCopied(true);
    setTimeout(() => setPromptCopied(false), 2500);
    toast.success('Prompt copiado al portapapeles');
  };

  const handleConvertText = async () => {
    if (!rawText.trim()) { toast.error('Pega texto antes de convertir'); return; }
    if (!hasApiKey()) { toast.error('Configura tu Anthropic API Key en Integraciones'); return; }
    setConverting(true);
    setGeneratedJSON('');
    try {
      const groupList = groups.map((g) => `"${g.id}" (${g.name})`).join(', ');
      const prompt = `Convierte este texto en JSON para una app de gestión de streams.\n\nTexto: ${rawText}\n\nFormato: {"streams":[{"title":"...","date":"YYYY-MM-DD","group_id":"...","description":"...","tags":["..."]}]}\nGrupos: ${groupList}\nFecha base: ${new Date().toISOString().slice(0,10)}\n\nResponde SOLO con el JSON válido.`;
      const text = await askClaude(prompt, { maxTokens: 1500 });
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('La IA no devolvió un JSON válido.');
      const parsed = JSON.parse(jsonMatch[0]);
      setGeneratedJSON(JSON.stringify(parsed, null, 2));
      toast.success(`${parsed.streams?.length || 0} streams generados`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setConverting(false);
    }
  };

  const handleImportGenerated = async () => {
    if (!generatedJSON.trim()) return;
    setImportingGenerated(true);
    try {
      const data = JSON.parse(generatedJSON);
      await importData(data);
      toast.success('Streams importados correctamente');
      setGeneratedJSON('');
      setRawText('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImportingGenerated(false);
    }
  };

  return (
    <div className="space-y-5">

      {/* ── Copia de seguridad ── */}
      <div className="card p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Database size={15} className="text-brand-400" /> Copia de seguridad
          </h3>
          <p className="text-xs text-gray-500 mt-1">Guarda todos tus streams, stats y metas en un archivo, o recupéralos desde uno anterior.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Export */}
          <motion.button onClick={handleExport} disabled={exportLoading}
            whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.97 }}
            className="flex flex-col items-center gap-2 p-4 rounded-xl border border-white/10 hover:border-brand-500/40 hover:bg-brand-900/10 transition disabled:opacity-50 group">
            <div className="w-10 h-10 rounded-xl bg-brand-900/30 border border-brand-700/30 flex items-center justify-center group-hover:scale-105 transition">
              <Download size={18} className="text-brand-400" strokeWidth={1.75} />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-white">{exportLoading ? 'Exportando...' : 'Descargar'}</p>
              <p className="text-[11px] text-gray-500">Guardar mis datos</p>
            </div>
          </motion.button>

          {/* Import */}
          <label className={`flex flex-col items-center gap-2 p-4 rounded-xl border border-white/10 hover:border-green-500/40 hover:bg-green-900/10 transition cursor-pointer group ${importing ? 'opacity-50 pointer-events-none' : ''}`}>
            <div className="w-10 h-10 rounded-xl bg-green-900/30 border border-green-700/30 flex items-center justify-center group-hover:scale-105 transition">
              <Upload size={18} className="text-green-400" strokeWidth={1.75} />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-white">{importing ? 'Cargando...' : 'Restaurar'}</p>
              <p className="text-[11px] text-gray-500">Subir mis datos</p>
            </div>
            <input type="file" accept=".json" className="hidden" onChange={handleImport} />
          </label>
        </div>

        <div className="flex items-start gap-2 bg-brand-900/20 border border-brand-700/20 rounded-xl px-3 py-2.5">
          <CheckCircle size={13} className="text-brand-400 flex-shrink-0 mt-0.5" />
          <p className="text-[11px] text-brand-300 leading-relaxed">
            <span className="font-semibold">Tip:</span> Descarga una copia de vez en cuando por si algo sale mal. El archivo se guarda en tu computadora.
          </p>
        </div>
      </div>

      {/* ── Importar muchos streams de golpe ── */}
      <div className="card p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles size={15} className="text-fuchsia-400" /> Agregar streams en lote con IA
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            ¿Tienes muchos streams que ingresar de una? Escribe tus ideas en texto normal y la IA los convierte automáticamente. No necesitas saber de tecnología.
          </p>
        </div>

        {/* How it works */}
        <div className="space-y-2">
          {[
            { n: '1', text: 'Escribe tus ideas aquí abajo en español normal', color: 'text-brand-400' },
            { n: '2', text: 'La IA las convierte en el formato correcto automáticamente', color: 'text-fuchsia-400' },
            { n: '3', text: 'Revisa y haz clic en "Importar" — ¡listo!', color: 'text-green-400' },
          ].map(({ n, text, color }) => (
            <div key={n} className="flex items-start gap-2.5">
              <div className={`w-5 h-5 rounded-full bg-white/5 flex items-center justify-center flex-shrink-0 text-[10px] font-bold ${color}`}>{n}</div>
              <p className="text-xs text-gray-400 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={4}
          placeholder={"Ejemplo:\n• Stream con Matías el viernes jugando Warzone\n• El sábado stream solo viendo películas\n• Torneo de ranked el lunes con los chicos"}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-fuchsia-500 transition resize-none leading-relaxed"
        />

        {!hasApiKey() && (
          <div className="flex items-start gap-2 bg-amber-900/20 border border-amber-700/30 rounded-xl px-3 py-2.5">
            <AlertCircle size={13} className="text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-300">
              Necesitas configurar tu API Key de IA en la pestaña <span className="font-bold">Integraciones</span> para usar esta función. Es gratis si tienes cuenta en Anthropic.
            </p>
          </div>
        )}

        <button onClick={handleConvertText} disabled={converting || !rawText.trim() || !hasApiKey()}
          className="w-full py-3 rounded-xl bg-gradient-to-r from-fuchsia-600/20 to-purple-600/20 border border-fuchsia-500/30 hover:from-fuchsia-600/30 hover:to-purple-600/30 text-fuchsia-300 font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50">
          {converting
            ? <><span className="w-4 h-4 border-2 border-fuchsia-400 border-t-transparent rounded-full animate-spin" />Convirtiendo con IA...</>
            : <><Bot size={15} /> Convertir mis ideas a streams</>}
        </button>

        <AnimatePresence>
          {generatedJSON && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle size={14} className="text-green-400" />
                <p className="text-sm font-semibold text-white">¡Streams listos! Revísalos antes de importar</p>
              </div>
              <textarea
                value={generatedJSON}
                onChange={(e) => setGeneratedJSON(e.target.value)}
                rows={8}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-green-300 text-xs font-mono focus:outline-none focus:border-brand-500 transition resize-none"
              />
              <button onClick={handleImportGenerated} disabled={importingGenerated}
                className="w-full py-3 rounded-xl bg-green-600 hover:bg-green-500 text-white font-bold text-sm transition disabled:opacity-50 flex items-center justify-center gap-2">
                {importingGenerated
                  ? <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Importando...</>
                  : <><Upload size={14} /> Agregar estos streams a mi agenda</>}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Herramientas avanzadas (colapsable) ── */}
      <div className="card overflow-hidden">
        <button
          onClick={() => setShowAdvanced((s) => !s)}
          className="w-full flex items-center justify-between p-5 text-left hover:bg-white/3 transition">
          <div>
            <p className="text-sm font-semibold text-gray-400">Herramientas avanzadas</p>
            <p className="text-xs text-gray-600 mt-0.5">Importar JSON manualmente, prompt para ChatGPT/Gemini</p>
          </div>
          <motion.div animate={{ rotate: showAdvanced ? 180 : 0 }} transition={{ duration: 0.2 }}>
            <ChevronDown size={16} className="text-gray-600" />
          </motion.div>
        </button>

        <AnimatePresence>
          {showAdvanced && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="p-5 pt-0 space-y-4 border-t border-white/5">
                <p className="text-xs text-gray-500">
                  Si prefieres usar ChatGPT, Gemini u otra IA: copia este prompt, pégalo ahí, añade tus ideas al final y luego importa el JSON que te devuelva con el botón de arriba.
                </p>
                <div className="bg-white/3 border border-white/10 rounded-xl p-3 max-h-36 overflow-y-auto">
                  <pre className="text-[10px] text-gray-500 font-mono whitespace-pre-wrap leading-relaxed">{buildPromptTemplate()}</pre>
                </div>
                <button onClick={handleCopyPrompt}
                  className={`w-full py-2.5 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2
                    ${promptCopied ? 'bg-green-600 text-white' : 'bg-white/5 border border-white/15 hover:border-white/30 text-gray-300 hover:text-white'}`}>
                  {promptCopied ? <><Check size={14} /> ¡Prompt copiado!</> : <><Copy size={14} /> Copiar prompt para ChatGPT/Gemini</>}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function SettingsScreen() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('cuenta');

  const tabContent = {
    cuenta:        <TabCuenta user={user} />,
    apariencia:    <TabApariencia />,
    integraciones: <TabIntegraciones />,
    grupos:        <TabGrupos />,
    datos:         <TabDatos user={user} />,
  };

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-9 h-9 rounded-xl bg-brand-600/20 border border-brand-500/30 flex items-center justify-center">
          <Settings size={18} className="text-brand-400" strokeWidth={1.75} />
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-white">Settings</h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white/3 rounded-2xl p-1 mb-6 overflow-x-auto no-scrollbar">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex-shrink-0
              ${activeTab === id
                ? 'bg-surface text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-300'}`}
          >
            <Icon size={13} strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          {tabContent[activeTab]}
        </motion.div>
      </AnimatePresence>

      <p className="text-center text-xs text-gray-700 mt-8 pb-4">
        Streamer Control Center · {user?.email}
      </p>
    </div>
  );
}
