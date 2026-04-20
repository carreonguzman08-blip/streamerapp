/**
 * EmptyState.jsx — Consistent empty state component with illustrations.
 */
import { motion } from 'framer-motion';

const ILLUSTRATIONS = {
  streams: (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="36" fill="rgba(99,102,241,0.08)" stroke="rgba(99,102,241,0.2)" strokeWidth="1.5" />
      <rect x="22" y="28" width="36" height="24" rx="4" stroke="rgba(99,102,241,0.4)" strokeWidth="1.5" fill="none" />
      <line x1="28" y1="36" x2="52" y2="36" stroke="rgba(99,102,241,0.3)" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="28" y1="42" x2="44" y2="42" stroke="rgba(99,102,241,0.2)" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="52" cy="50" r="8" fill="#1E1E2E" stroke="rgba(99,102,241,0.4)" strokeWidth="1.5" />
      <line x1="52" y1="46" x2="52" y2="50" stroke="rgba(99,102,241,0.6)" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="52" y1="50" x2="55" y2="52" stroke="rgba(99,102,241,0.6)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
  ideas: (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="36" fill="rgba(234,179,8,0.06)" stroke="rgba(234,179,8,0.2)" strokeWidth="1.5" />
      <circle cx="40" cy="34" r="10" stroke="rgba(234,179,8,0.4)" strokeWidth="1.5" fill="none" />
      <path d="M35 44 C35 48 45 48 45 44" stroke="rgba(234,179,8,0.3)" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <line x1="37" y1="50" x2="43" y2="50" stroke="rgba(234,179,8,0.3)" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="38" y1="53" x2="42" y2="53" stroke="rgba(234,179,8,0.2)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
  analytics: (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="36" fill="rgba(236,72,153,0.06)" stroke="rgba(236,72,153,0.2)" strokeWidth="1.5" />
      <line x1="22" y1="54" x2="58" y2="54" stroke="rgba(236,72,153,0.3)" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="26" y="42" width="8" height="12" rx="2" fill="rgba(236,72,153,0.2)" stroke="rgba(236,72,153,0.3)" strokeWidth="1" />
      <rect x="36" y="34" width="8" height="20" rx="2" fill="rgba(236,72,153,0.3)" stroke="rgba(236,72,153,0.4)" strokeWidth="1" />
      <rect x="46" y="28" width="8" height="26" rx="2" fill="rgba(236,72,153,0.4)" stroke="rgba(236,72,153,0.5)" strokeWidth="1" />
    </svg>
  ),
  goals: (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="36" fill="rgba(34,197,94,0.06)" stroke="rgba(34,197,94,0.2)" strokeWidth="1.5" />
      <circle cx="40" cy="40" r="16" stroke="rgba(34,197,94,0.2)" strokeWidth="1.5" fill="none" />
      <circle cx="40" cy="40" r="10" stroke="rgba(34,197,94,0.3)" strokeWidth="1.5" fill="none" />
      <circle cx="40" cy="40" r="4" fill="rgba(34,197,94,0.5)" stroke="rgba(34,197,94,0.6)" strokeWidth="1" />
    </svg>
  ),
  default: (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="36" fill="rgba(148,163,184,0.06)" stroke="rgba(148,163,184,0.15)" strokeWidth="1.5" />
      <circle cx="40" cy="34" r="10" stroke="rgba(148,163,184,0.3)" strokeWidth="1.5" fill="none" />
      <path d="M24 56 C24 48 56 48 56 56" stroke="rgba(148,163,184,0.25)" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </svg>
  ),
};

export default function EmptyState({
  type = 'default',
  title = 'Nada por aquí',
  description,
  action,
  actionLabel,
  size = 'md',
}) {
  const sizes = {
    sm: { container: 'py-8', img: 'w-14 h-14', title: 'text-sm', desc: 'text-xs' },
    md: { container: 'py-12', img: 'w-20 h-20', title: 'text-base', desc: 'text-sm' },
    lg: { container: 'py-16', img: 'w-24 h-24', title: 'text-lg', desc: 'text-sm' },
  };
  const s = sizes[size];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex flex-col items-center justify-center text-center ${s.container} space-y-3 px-4`}
    >
      <div className={`${s.img} opacity-80`}>
        {ILLUSTRATIONS[type] || ILLUSTRATIONS.default}
      </div>
      <div className="space-y-1">
        <p className={`font-semibold text-gray-300 ${s.title}`}>{title}</p>
        {description && <p className={`text-gray-600 max-w-xs leading-relaxed ${s.desc}`}>{description}</p>}
      </div>
      {action && (
        <button
          onClick={action}
          className="mt-2 px-4 py-2 rounded-xl bg-brand-600/20 hover:bg-brand-600/30 text-brand-300 hover:text-brand-200 text-sm font-semibold border border-brand-500/20 transition"
        >
          {actionLabel || 'Crear'}
        </button>
      )}
    </motion.div>
  );
}
