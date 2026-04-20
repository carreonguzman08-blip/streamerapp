/**
 * theme.js — Theme utilities for Streamer Control Center.
 * Themes are applied via data-theme on <html> and persisted in localStorage.
 */

export const THEMES = [
  {
    id: 'dark',
    label: 'Oscuro',
    desc: 'El clásico',
    bg: '#0B0B14',
    surface: '#151521',
    accent: '#6366f1',
  },
  {
    id: 'abyss',
    label: 'Abyss',
    desc: 'Más profundo',
    bg: '#050508',
    surface: '#0B0B12',
    accent: '#6366f1',
  },
  {
    id: 'warm',
    label: 'Cálido',
    desc: 'Tonos ámbar',
    bg: '#0E0905',
    surface: '#160F0A',
    accent: '#f97316',
  },
  {
    id: 'light',
    label: 'Claro',
    desc: 'Modo luz',
    bg: '#F1F5F9',
    surface: '#FFFFFF',
    accent: '#6366f1',
  },
];

const STORAGE_KEY = 'sc:theme';

export function getTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY) || 'dark';
  } catch {
    return 'dark';
  }
}

export function applyTheme(themeId) {
  const id = THEMES.find((t) => t.id === themeId) ? themeId : 'dark';
  document.documentElement.setAttribute('data-theme', id);
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {}
}

/** Call once on app startup to restore saved theme */
export function initTheme() {
  applyTheme(getTheme());
}
