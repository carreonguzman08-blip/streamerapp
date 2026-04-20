/**
 * Groups — user-customizable list stored in localStorage.
 * Each stream is tagged with a group_id that maps to a name + color here.
 */

const STORAGE_KEY = 'sc:groups';

export const DEFAULT_GROUPS = [
  { id: 'matias-co',    name: 'Matías & co.',    color: '#6366f1' },
  { id: 'rorro-rancho', name: 'Rorro + rancho',  color: '#22c55e' },
  { id: 'sara-ali',     name: 'Sara & Ali',      color: '#f97316' },
  { id: 'mariana-toni', name: 'Mariana & Toni',  color: '#ec4899' },
  { id: 'camila-grupo', name: 'Camila & grupo',  color: '#eab308' },
  { id: 'solo',         name: 'Solo',            color: '#94a3b8' },
];

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export function loadGroups() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) {
        // Backfill id for groups that were saved before ids existed
        return parsed.map((g) => ({ id: g.id || slugify(g.name), ...g }));
      }
    }
  } catch {}
  return [...DEFAULT_GROUPS];
}

export function saveGroups(groups) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
}

/** Lookup by name (legacy helper) */
export function getGroupColor(name, groups) {
  const g = (groups || loadGroups()).find((x) => x.name === name);
  return g?.color || '#6366f1';
}

/** Lookup group object by id (or name for backward compat) */
export function getGroupById(id, groups) {
  if (!id) return null;
  const list = groups || loadGroups();
  return list.find((x) => x.id === id) || list.find((x) => x.name === id) || null;
}

/** Return hex color for a group_id */
export function getGroupColorById(id, groups) {
  return getGroupById(id, groups)?.color || '#6366f1';
}

/** Return display name for a group_id */
export function getGroupNameById(id, groups) {
  return getGroupById(id, groups)?.name || id || '';
}
