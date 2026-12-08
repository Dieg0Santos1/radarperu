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
