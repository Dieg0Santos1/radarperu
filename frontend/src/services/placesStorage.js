/**
 * Gestión local (localStorage) de sitios guardados (Casa, Trabajo, Favoritos)
 * y cronología de lugares visitados para Radar Perú.
 */

const PLACES_KEY = 'radar_peru_saved_places_v1';
const TIMELINE_KEY = 'radar_peru_visit_timeline_v1';
const GMAIL_KEY = 'radar_peru_gmail_account_v1';
const RECENT_KEY = 'radar_peru_recent_places_v1';

export function loadRecentPlaces() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((p) => p && p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng))
      : [];
  } catch {
    return [];
  }
}

export function addRecentPlace(place) {
  if (!place || !place.label || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) {
    return loadRecentPlaces();
  }
  const entry = {
    id: `recent-${place.lat.toFixed(5)}-${place.lng.toFixed(5)}`,
    label: place.label,
    lat: place.lat,
    lng: place.lng,
    note: 'Reciente',
  };
  const next = [
    entry,
    ...loadRecentPlaces().filter((p) => p.id !== entry.id),
  ].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignorar si el almacenamiento está bloqueado
  }
  return next;
}

const DEFAULT_PLACES = [
  {
    id: 'home',
    tag: 'home',
    name: 'Mi Casa',
    label: 'Definir ubicación de Casa',
    lat: null,
    lng: null,
  },
  {
    id: 'work',
    tag: 'work',
    name: 'Mi Trabajo',
    label: 'Definir ubicación de Trabajo',
    lat: null,
    lng: null,
  },
];

export function loadSavedPlaces() {
  try {
    const raw = localStorage.getItem(PLACES_KEY);
    if (!raw) return DEFAULT_PLACES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_PLACES;
  } catch {
    return DEFAULT_PLACES;
  }
}

export function persistSavedPlaces(places) {
  localStorage.setItem(PLACES_KEY, JSON.stringify(places));
}

export function loadVisitTimeline() {
  try {
    const raw = localStorage.getItem(TIMELINE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addVisitToTimeline(entry) {
  const current = loadVisitTimeline();
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: entry.label || 'Lugar visitado',
    lat: Number(entry.lat),
    lng: Number(entry.lng),
    visitedAt: new Date().toISOString(),
  };

  // Evita duplicar exactamente el mismo lugar consecutivo en menos de 2 minutos
  const latest = current[0];
  if (
    latest &&
    Math.abs(latest.lat - item.lat) < 0.0003 &&
    Math.abs(latest.lng - item.lng) < 0.0003 &&
    Date.now() - new Date(latest.visitedAt).getTime() < 120000
  ) {
    return current;
  }

  const next = [item, ...current].slice(0, 40);
  localStorage.setItem(TIMELINE_KEY, JSON.stringify(next));
  return next;
}

export function clearVisitTimeline() {
  localStorage.removeItem(TIMELINE_KEY);
  return [];
}

export function persistTimeline(timeline) {
  localStorage.setItem(TIMELINE_KEY, JSON.stringify((timeline || []).slice(0, 40)));
}

export function loadGmailAccount() {
  try {
    const raw = localStorage.getItem(GMAIL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGmailAccount(account) {
  if (!account?.email) return null;
  const normalized = {
    email: String(account.email).trim().toLowerCase(),
    displayName: account.displayName ? String(account.displayName).trim() : '',
    lastSyncedAt: account.lastSyncedAt || null,
  };
  localStorage.setItem(GMAIL_KEY, JSON.stringify(normalized));
  return normalized;
}

export function clearGmailAccount() {
  localStorage.removeItem(GMAIL_KEY);
}

/**
 * Combina sitios de la nube con los locales, priorizando coordenadas válidas
 * y conservando favoritos personalizados de ambos dispositivos.
 */
export function mergeCloudAndLocalPlaces(cloudPlaces = [], localPlaces = DEFAULT_PLACES) {
  const byId = new Map();

  for (const item of DEFAULT_PLACES) {
    byId.set(item.id, { ...item });
  }
  for (const item of localPlaces || []) {
    if (item?.id) byId.set(item.id, { ...item });
  }
  for (const item of cloudPlaces || []) {
    if (!item?.id) continue;
    const existing = byId.get(item.id);
    const cloudHasCoords = item.lat !== null && item.lng !== null;
    const localHasCoords = existing && existing.lat !== null && existing.lng !== null;
    if (!existing || cloudHasCoords || !localHasCoords) {
      byId.set(item.id, { ...item });
    }
  }

  return Array.from(byId.values());
}

