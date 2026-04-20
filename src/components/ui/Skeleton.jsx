/**
 * Skeleton.jsx — Animated skeleton loaders for content placeholders.
 */

export function Skeleton({ className = '' }) {
  return (
    <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />
  );
}

export function SkeletonCard({ lines = 2 }) {
  return (
    <div className="card p-4 space-y-3 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white/5 flex-shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 bg-white/5 rounded-lg w-3/4" />
          <div className="h-2.5 bg-white/5 rounded-lg w-1/2" />
        </div>
      </div>
      {Array.from({ length: lines - 1 }).map((_, i) => (
        <div key={i} className="h-2.5 bg-white/5 rounded-lg" style={{ width: `${85 - i * 15}%` }} />
      ))}
    </div>
  );
}

export function SkeletonStreamList({ count = 4 }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-3 rounded-2xl border border-white/5 animate-pulse">
          <div className="w-10 h-10 rounded-xl bg-white/5 flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 bg-white/5 rounded-lg" style={{ width: `${60 + (i % 3) * 10}%` }} />
            <div className="h-2.5 bg-white/5 rounded-lg w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonStatCards() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="card p-5 animate-pulse space-y-3">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <div className="h-2 bg-white/5 rounded w-20" />
              <div className="h-7 bg-white/5 rounded w-12" />
            </div>
            <div className="w-9 h-9 rounded-xl bg-white/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
