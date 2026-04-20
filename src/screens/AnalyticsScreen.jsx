/**
 * AnalyticsScreen.jsx — Global stats, debrief history, and monthly bar chart.
 */
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';

const MONTHS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

function StatCard({ icon, label, value, color = '#6366f1' }) {
  return (
    <div className="card p-5" style={{ borderColor: `${color}33` }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-2xl">{icon}</span>
        <div className="w-2 h-2 rounded-full" style={{ background: color }} />
      </div>
      <p className="text-2xl font-black text-white">{value ?? '–'}</p>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
    </div>
  );
}

function BarChart({ data }) {
  if (!data.length) return null;
  const max = Math.max(...data.map((d) => d.avg_ccv || 0), 1);
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">CCV medio por mes</h3>
      <div className="flex items-end gap-2 h-32">
        {data.map((d) => {
          const h = max > 0 ? Math.max(4, Math.round((d.avg_ccv / max) * 100)) : 4;
          return (
            <div key={d.month} className="flex-1 flex flex-col items-center gap-1">
              <span className="text-[9px] text-gray-600">{d.avg_ccv || 0}</span>
              <div className="w-full rounded-t-md bg-gradient-to-t from-brand-700 to-brand-400 transition-all duration-700"
                style={{ height: `${h}%` }} />
              <span className="text-[8px] text-gray-600">{d.month}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AnalyticsScreen() {
  const { user } = useAuth();
  const [debriefs, setDebriefs] = useState([]);
  const [streams, setStreams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      supabase.from('debriefs').select('*, streams(title, date)').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('streams').select('id, date, completed').eq('user_id', user.id),
    ]).then(([{ data: d }, { data: s }]) => {
      setDebriefs(d || []);
      setStreams(s || []);
      setLoading(false);
    });
  }, [user.id]);

  // Global metrics
  const avgCcv  = debriefs.length ? Math.round(debriefs.reduce((a, d) => a + (d.avg_ccv || 0), 0) / debriefs.length) : null;
  const peakMax = debriefs.length ? Math.max(...debriefs.map((d) => d.peak_viewers || 0)) : null;
  const totalSubs = debriefs.reduce((a, d) => a + (d.new_subs || 0), 0);
  const avgRating = debriefs.length ? (debriefs.reduce((a, d) => a + (d.rating || 0), 0) / debriefs.length).toFixed(1) : null;

  // Monthly chart data (last 8 months)
  const now = new Date();
  const chartData = [];
  for (let i = 7; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthDebriefs = debriefs.filter((db) => db.streams?.date?.startsWith(key));
    const avg = monthDebriefs.length
      ? Math.round(monthDebriefs.reduce((a, db) => a + (db.avg_ccv || 0), 0) / monthDebriefs.length)
      : 0;
    chartData.push({ month: MONTHS[d.getMonth()], avg_ccv: avg, count: monthDebriefs.length });
  }

  const ratingColor = (r) => {
    if (r >= 8) return 'text-green-400';
    if (r >= 6) return 'text-yellow-400';
    return 'text-red-400';
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-white">📊 Analíticas</h1>

      {loading ? (
        <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon="👁️" label="Media CCV histórica" value={avgCcv} color="#6366f1" />
            <StatCard icon="🔝" label="Pico histórico" value={peakMax} color="#22c55e" />
            <StatCard icon="🎯" label="Total subs" value={totalSubs} color="#f97316" />
            <StatCard icon="⭐" label="Rating promedio" value={avgRating ? `${avgRating}/10` : null} color="#eab308" />
          </div>

          {/* Chart */}
          {chartData.some((d) => d.avg_ccv > 0) && (
            <div className="card p-5">
              <BarChart data={chartData} />
            </div>
          )}

          {/* Debrief history */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-white/5">
              <h2 className="text-sm font-bold text-white">Historial de debriefs</h2>
              <p className="text-xs text-gray-600 mt-0.5">{debriefs.length} registros</p>
            </div>
            {debriefs.length === 0 ? (
              <div className="py-12 text-center text-gray-600">
                <p className="text-2xl mb-2">📊</p>
                <p className="text-sm">Sin debriefs todavía · Completa un stream para registrar métricas</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-xs text-gray-600 uppercase tracking-wide">
                      {['Fecha', 'Stream', 'CCV medio', 'Pico', 'Subs', 'Rating', 'Notas'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left font-semibold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {debriefs.map((d) => (
                      <tr key={d.id} className="border-t border-white/3 hover:bg-white/2 transition">
                        <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                          {d.streams?.date ? new Date(d.streams.date + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' }) : '–'}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-200 max-w-[150px] truncate">{d.streams?.title || '–'}</td>
                        <td className="px-4 py-3 text-sm font-bold text-white">{d.avg_ccv ?? '–'}</td>
                        <td className="px-4 py-3 text-sm text-gray-300">{d.peak_viewers ?? '–'}</td>
                        <td className="px-4 py-3 text-sm text-gray-300">{d.new_subs ?? '–'}</td>
                        <td className="px-4 py-3">
                          <span className={`text-sm font-bold ${ratingColor(d.rating)}`}>{d.rating ?? '–'}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-600 max-w-[140px] truncate">{d.notes || '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
