/**
 * Servicios de geocodificación (Nominatim OSM), enrutamiento (OSRM) y cálculo GPS.
 */

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function searchPlacesPeru(query) {
  if (!query || query.trim().length < 3) return [];

  const params = new URLSearchParams({
    q: query.trim(),
    format: 'json',
    addressdetails: '1',
    limit: '6',
    countrycodes: 'pe',
  });

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error('No se pudo consultar Nominatim OpenStreetMap.');
  }

  const results = await res.json();
  return results.map((item) => ({
    id: item.place_id,
    label: item.display_name,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
  }));
}

export async function fetchDrivingRoute(origin, destination) {
  const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('No se pudo calcular la ruta GPS en OSRM.');
  }

  const data = await res.json();
  if (data.code !== 'Ok' || !data.routes?.length) {
    throw new Error('No se encontró una ruta vehicular disponible.');
  }

  const route = data.routes[0];
  const polyline = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
  const steps = (route.legs?.[0]?.steps || []).map((step) => ({
    instruction: formatManeuver(step.maneuver, step.name),
    roadName: step.name || '',
    maneuverType: step.maneuver?.type || 'continue',
    modifier: step.maneuver?.modifier || '',
    distanceMeters: Math.round(step.distance),
    durationSeconds: Math.round(step.duration),
    location: [step.maneuver.location[1], step.maneuver.location[0]],
  }));

  return {
    distanceKm: Number((route.distance / 1000).toFixed(2)),
    durationMin: Math.max(1, Math.round(route.duration / 60)),
    polyline,
    steps,
  };
}

export function formatDistance(meters) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.max(10, Math.round(meters))} m`;
}

function formatManeuver(maneuver, roadName) {
  const street = roadName ? ` por ${roadName}` : '';
  const type = maneuver?.type || 'continue';
  const modifier = maneuver?.modifier || '';

  if (type === 'depart') return `Inicia el recorrido${street}`;
  if (type === 'arrive') return 'Has llegado a tu destino';
  if (type === 'roundabout' || type === 'rotary') {
    const exit = maneuver?.exit ? ` (salida ${maneuver.exit})` : '';
    return `En el óvalo, toma la salida${exit}${street}`;
  }
  if (modifier === 'slight left') return `Mantente a la izquierda${street}`;
  if (modifier === 'slight right') return `Mantente a la derecha${street}`;
  if (modifier.includes('left')) return `Gira a la izquierda${street}`;
  if (modifier.includes('right')) return `Gira a la derecha${street}`;
  if (modifier === 'uturn') return `Realiza un giro en U${street}`;
  return `Continúa recto${street}`;
}

export function findClosestStepIndex(position, steps) {
  if (!position || !steps?.length) return 0;
  let bestIdx = 0;
  let minDist = Infinity;
  for (let i = 0; i < steps.length; i += 1) {
    const [lat, lng] = steps[i].location;
    const d = haversineMeters(position.lat, position.lng, lat, lng);
    if (d < minDist) {
      minDist = d;
      bestIdx = i;
    }
  }
  // Si ya pasó muy cerca del punto actual (< 35m), apunta al siguiente paso
  if (minDist < 35 && bestIdx + 1 < steps.length) {
    return bestIdx + 1;
  }
  return bestIdx;
}

export function findNearestRadar(position, radars) {
  if (!position || !radars.length) return null;

  let nearest = null;
  let minDistance = Infinity;

  for (const radar of radars) {
    const dist = haversineMeters(
      position.lat,
      position.lng,
      Number(radar.latitude),
      Number(radar.longitude)
    );
    if (dist < minDistance) {
      minDistance = dist;
      nearest = { ...radar, distanceMeters: Math.round(dist) };
    }
  }

  return nearest;
}

export function bearingDegrees(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLon = toRad(lon2 - lon1);

  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function angleDifferenceDeg(a, b) {
  const diff = Math.abs(((a % 360) + 360) % 360 - (((b % 360) + 360) % 360));
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Verifica si un radar está dentro de maxDistanceMeters, delante del vehículo
 * y alineado con su sentido de circulación (ida o regreso).
 */
export function isRadarOnVehiclePath(position, radar, maxDistanceMeters = 300) {
  if (!position || !radar) return false;

  const dist =
    typeof radar.distanceMeters === 'number'
      ? radar.distanceMeters
      : Math.round(
          haversineMeters(
            position.lat,
            position.lng,
            Number(radar.latitude),
            Number(radar.longitude)
          )
        );

  if (dist > maxDistanceMeters) return false;

  const hasHeading =
    typeof position.heading === 'number' && !Number.isNaN(position.heading);

  if (!hasHeading) {
    return true;
  }

  // Verificar que el radar esté por delante del vehículo (no detrás ni en vía perpendicular)
  if (dist > 35) {
    const toRadar = bearingDegrees(
      position.lat,
      position.lng,
      Number(radar.latitude),
      Number(radar.longitude)
    );
    if (angleDifferenceDeg(position.heading, toRadar) > 60) {
      return false;
    }
  }

  // Si el radar tiene dirección registrada, aceptar tanto sentido de ida como de regreso (+180°)
  if (radar.direction_deg !== null && radar.direction_deg !== undefined) {
    const dir = Number(radar.direction_deg);
    const reverseDir = (dir + 180) % 360;
    const alignedForward = angleDifferenceDeg(position.heading, dir) <= 60;
    const alignedReturn = angleDifferenceDeg(position.heading, reverseDir) <= 60;
    if (!alignedForward && !alignedReturn) {
      return false;
    }
  }

  return true;
}

/**
 * Encuentra el radar más cercano dentro de maxDistanceMeters que esté en la vía
 * y por delante del vehículo (tanto de ida como de regreso).
 */
export function findUpcomingRadarOnPath(position, radars, maxDistanceMeters = 300) {
  if (!position || !radars?.length) return null;

  let best = null;
  let minDistance = Infinity;

  for (const radar of radars) {
    const dist = haversineMeters(
      position.lat,
      position.lng,
      Number(radar.latitude),
      Number(radar.longitude)
    );
    if (dist > maxDistanceMeters || dist >= minDistance) continue;

    const candidate = { ...radar, distanceMeters: Math.round(dist) };
    if (isRadarOnVehiclePath(position, candidate, maxDistanceMeters)) {
      minDistance = dist;
      best = candidate;
    }
  }

  return best;
}

const HIGHWAY_PRIORITY = {
  motorway: 6,
  trunk: 5,
  primary: 4,
  secondary: 3,
  tertiary: 2,
  unclassified: 1,
  residential: 1,
  living_street: 0,
};

function parseMaxspeedTag(raw) {
  if (!raw) return null;
  const match = String(raw).match(/\d+/);
  if (!match) return null;
  const val = Number(match[0]);
  return val >= 10 && val <= 140 ? val : null;
}

function normalizeRoadText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Determina el límite de velocidad (km/h) según etiqueta OSM maxspeed,
 * nombre de la vía o clasificación vial peruana (MTC).
 */
export function inferSpeedLimitFromRoad({ roadName, highway, maxspeed } = {}) {
  const parsedMax = parseMaxspeedTag(maxspeed);
  if (parsedMax) return parsedMax;

  const name = normalizeRoadText(roadName);
  if (name) {
    if (
      /\b(panamericana|pe-1n|pe-1s|pe-1|interoceanica|carretera)\b/.test(name)
    ) {
      return 100;
    }
    if (/\bautopista\b/.test(name)) {
      return 90;
    }
    if (/\b(via expresa|evitamiento|linea amarilla|ramiro priale)\b/.test(name)) {
      return 80;
    }
    if (/\bcosta verde\b/.test(name)) {
      return 60;
    }
    if (/\b(jr\.?|jiron|calle|pasaje|psje)\b/.test(name)) {
      return 30;
    }
    if (/\b(av\.?|avenida|prolongacion)\b/.test(name)) {
      return 50;
    }
  }

  const hw = String(highway || '').replace(/_link$/, '');
  if (hw === 'motorway') return 100;
  if (hw === 'trunk') return 90;
  if (hw === 'primary') return 60;
  if (hw === 'secondary') return 50;
  if (hw === 'tertiary') return 40;
  if (hw === 'residential' || hw === 'living_street' || hw === 'unclassified') {
    return 30;
  }

  return 60;
}

/**
 * Consulta Overpass (OpenStreetMap) para obtener el límite de velocidad real
 * de la vía más relevante alrededor de las coordenadas actuales.
 */
export async function fetchRoadSpeedLimit(lat, lng, signal) {
  const query = `[out:json][timeout:6];way(around:45,${lat},${lng})["highway"];out tags;`;
  const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;

  const res = await fetch(url, { signal });
  if (!res.ok) return null;

  const data = await res.json();
  const ways = (data.elements || []).filter((el) => el.tags?.highway);
  if (!ways.length) return null;

  // Priorizar vías principales (motorway/trunk/primary) y aquellas con maxspeed explícito
  ways.sort((a, b) => {
    const hwA = a.tags.highway.replace(/_link$/, '');
    const hwB = b.tags.highway.replace(/_link$/, '');
    const prioDiff = (HIGHWAY_PRIORITY[hwB] ?? 0) - (HIGHWAY_PRIORITY[hwA] ?? 0);
    if (prioDiff !== 0) return prioDiff;
    return (b.tags.maxspeed ? 1 : 0) - (a.tags.maxspeed ? 1 : 0);
  });

  const best = ways[0].tags;
  return {
    speedLimit: inferSpeedLimitFromRoad({
      roadName: best.name || best.ref,
      highway: best.highway,
      maxspeed: best.maxspeed,
    }),
    roadName: best.name || best.ref || '',
    source: best.maxspeed ? 'osm_maxspeed' : 'osm_highway',
  };
}
