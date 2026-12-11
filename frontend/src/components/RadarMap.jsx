import { useEffect } from 'react';
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet-rotate';
import { getTomTomTrafficConfig } from '../services/trafficTomTom';

const RADAR_META = {
  speed_camera: { label: 'Cámara fija', color: '#ef4444', badge: '📷' },
  mobile_radar: { label: 'Radar móvil', color: '#f97316', badge: '📡' },
  red_light_camera: { label: 'Cámara de semáforo', color: '#dc2626', badge: '🚦' },
  police_control: { label: 'Control policial', color: '#3b82f6', badge: '🚓' },
  school_zone: { label: 'Zona escolar', color: '#eab308', badge: '🚸' },
  hazard: { label: 'Peligro vial', color: '#a855f7', badge: '⚠️' },
  toll_booth: { label: 'Peaje', color: '#0d9488', badge: '💰' },
};

function TollRates({ description }) {
  const lines = String(description || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const tariffLine = lines.find((line) => /^Tarifas:/i.test(line));
  const otherDesc = lines.filter((line) => !/^Tarifas:/i.test(line)).join(' ');
  const rates = tariffLine
    ? tariffLine
        .replace(/^Tarifas:/i, '')
        .split('|')
        .map((r) => r.trim())
        .filter(Boolean)
        .slice(0, 3)
    : [];

  return (
    <>
      {otherDesc && <p className="popup-desc">{otherDesc}</p>}
      <div className="toll-rates">
        <strong>💰 Tarifas de peaje</strong>
        {rates.length > 0 ? (
          <ul>
            {rates.map((rate, i) => (
              <li key={i}>{rate}</li>
            ))}
          </ul>
        ) : (
          <span className="toll-rates-empty">Tarifa oficial por confirmar</span>
        )}
      </div>
    </>
  );
}

const VERIFICATION_META = {
  verified: { label: '✅ Verificada', className: 'badge-verified' },
  pending: { label: '⏳ Pendiente', className: 'badge-pending' },
  removed: { label: '🚫 Retirada', className: 'badge-removed' },
};

function formatLastSeen(dateStr) {
  if (!dateStr) return 'Sin registro';
  try {
    return new Intl.DateTimeFormat('es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateStr.replace(' ', 'T')));
  } catch {
    return dateStr;
  }
}

function createRadarIcon(type, draggable = false) {
  const meta = RADAR_META[type] || RADAR_META.speed_camera;
  return L.divIcon({
    className: 'custom-radar-icon',
    html: `<div class="radar-pin ${draggable ? 'radar-pin-draggable' : ''}" style="background:${meta.color}"><span>${meta.badge}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
  });
}

const userGpsIcon = L.divIcon({
  className: 'custom-gps-icon',
  html: `<div class="gps-dot"><div class="gps-pulse"></div></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const originIcon = L.divIcon({
  className: 'custom-origin-icon',
  html: `<div class="origin-pin">A</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

const destinationIcon = L.divIcon({
  className: 'custom-dest-icon',
  html: `<div class="dest-pin">🏁</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const TRAFFIC_META = {
  accident: { label: 'Accidente', color: '#dc2626', badge: '💥' },
  broken_vehicle: { label: 'Vehículo averiado', color: '#d97706', badge: '🔧' },
  congestion: { label: 'Congestión', color: '#ea580c', badge: '🚗' },
  construction: { label: 'Obras en la pista', color: '#ca8a04', badge: '🚧' },
  road_closed: { label: 'Calle cerrada', color: '#991b1b', badge: '⛔' },
  detour: { label: 'Desvío temporal', color: '#7c3aed', badge: '↪️' },
  weather: { label: 'Clima adverso', color: '#0284c7', badge: '🌧️' },
};

function createTrafficIcon(category) {
  const meta = TRAFFIC_META[category] || TRAFFIC_META.congestion;
  return L.divIcon({
    className: 'custom-traffic-icon',
    html: `<div class="radar-pin traffic-pin" style="background:${meta.color}"><span>${meta.badge}</span></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}

function MapController({ center, followGps, routePolyline, bearing, onBearingChange, onZoomChange }) {
  const map = useMap();

  useEffect(() => {
    if (followGps && center) {
      map.flyTo([center.lat, center.lng], Math.max(map.getZoom(), 15), {
        duration: 0.6,
      });
    }
  }, [center, followGps, map]);

  useEffect(() => {
    if (routePolyline && routePolyline.length > 1) {
      map.fitBounds(routePolyline, { padding: [48, 48] });
    }
  }, [routePolyline, map]);

  useEffect(() => {
    if (typeof map.setBearing === 'function' && typeof bearing === 'number') {
      const current = typeof map.getBearing === 'function' ? map.getBearing() : 0;
      if (Math.abs(current - bearing) > 0.5) {
        map.setBearing(bearing);
      }
    }
  }, [bearing, map]);

  useEffect(() => {
    const handleRotate = () => {
      if (typeof map.getBearing === 'function' && onBearingChange) {
        onBearingChange(Math.round(map.getBearing()));
      }
    };
    const handleZoom = () => {
      if (onZoomChange) {
        onZoomChange(map.getZoom());
      }
    };
    map.on('rotate', handleRotate);
    map.on('zoomend', handleZoom);
    return () => {
      map.off('rotate', handleRotate);
      map.off('zoomend', handleZoom);
    };
  }, [map, onBearingChange, onZoomChange]);

  return null;
}

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(e) {
      onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

export default function RadarMap({
  center,
  userPosition,
  followGps,
  radars,
  trafficIncidents,
  route,
  origin,
  destination,
  onConfirmRadar,
  onReportRemovedRadar,
  onUploadRadarPhoto,
  onMoveRadar,
  repositionMode,
  bearing,
  onBearingChange,
  onZoomChange,
  onMapClick,
  showTrafficLayer,
}) {
  const tomtom = getTomTomTrafficConfig();

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={13}
      className="radar-map"
      zoomControl={false}
      rotate={true}
      touchRotate={true}
      shiftKeyRotate={true}
      rotateControl={false}
      bearing={bearing}
    >
      {/* Capa base OpenStreetMap */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {/* Capa futura TomTom Traffic Tiles cuando se active en .env */}
      {showTrafficLayer && tomtom.enabled && tomtom.tileUrl && (
        <TileLayer url={tomtom.tileUrl} opacity={0.75} />
      )}

      <MapController
        center={userPosition || center}
        followGps={followGps}
        routePolyline={route?.polyline}
        bearing={bearing}
        onBearingChange={onBearingChange}
        onZoomChange={onZoomChange}
      />
      <MapClickHandler onMapClick={onMapClick} />

      {/* Posición GPS del conductor */}
      {userPosition && (
        <>
          <Circle
            center={[userPosition.lat, userPosition.lng]}
            radius={Math.min(userPosition.accuracy || 35, 120)}
            pathOptions={{ color: '#38bdf8', fillColor: '#38bdf8', fillOpacity: 0.14, weight: 1 }}
          />
          <Marker position={[userPosition.lat, userPosition.lng]} icon={userGpsIcon}>
            <Popup>
              <strong>Tu ubicación GPS</strong>
              <br />
              Velocidad: {userPosition.speedKmh ?? 0} km/h
            </Popup>
          </Marker>
        </>
      )}

      {/* Origen, Destino y ruta OSRM */}
      {origin && (
        <Marker position={[origin.lat, origin.lng]} icon={originIcon}>
          <Popup>
            <strong>Punto de salida</strong>
            <br />
            {origin.label}
          </Popup>
        </Marker>
      )}

      {destination && (
        <Marker position={[destination.lat, destination.lng]} icon={destinationIcon}>
          <Popup>
            <strong>Punto de llegada</strong>
            <br />
            {destination.label}
          </Popup>
        </Marker>
      )}

      {route?.polyline && (
        <Polyline
          positions={route.polyline}
          pathOptions={{ color: '#2563eb', weight: 6, opacity: 0.85 }}
        />
      )}

      {/* Radares y controles */}
      {radars.map((radar) => {
        const meta = RADAR_META[radar.type] || RADAR_META.speed_camera;
        const vMeta = VERIFICATION_META[radar.verification_status] || VERIFICATION_META.pending;
        return (
          <Marker
            key={radar.id}
            position={[Number(radar.latitude), Number(radar.longitude)]}
            icon={createRadarIcon(radar.type, repositionMode)}
            draggable={repositionMode}
            eventHandlers={
              repositionMode
                ? {
                    dragend: (e) => {
                      const pos = e.target.getLatLng();
                      onMoveRadar(radar.id, pos.lat, pos.lng);
                    },
                  }
                : undefined
            }
          >
            <Popup>
              <div className="radar-popup">
                <div className="popup-badges">
                  <span className="popup-tag" style={{ background: meta.color }}>
                    {meta.label}
                  </span>
                  <span className={`popup-verify ${vMeta.className}`}>{vMeta.label}</span>
                </div>
                <h4>{radar.title}</h4>
                {radar.road_name && <p className="popup-road">{radar.road_name}</p>}
                {radar.speed_limit_kmh && (
                  <p className="popup-limit">Límite: {radar.speed_limit_kmh} km/h</p>
                )}
                {radar.type === 'toll_booth' ? (
                  <TollRates description={radar.description} />
                ) : (
                  radar.description && <p className="popup-desc">{radar.description}</p>
                )}

                <div className="popup-reliability">
                  <span>🕒 Último avistamiento: {formatLastSeen(radar.last_seen_at || radar.created_at)}</span>
                  <span>👍 {radar.confirmations ?? 1} usuarios la confirmaron</span>
                </div>

                {radar.photo_url && (
                  <a href={radar.photo_url} target="_blank" rel="noreferrer" className="popup-photo-link">
                    <img src={radar.photo_url} alt={radar.title} className="popup-photo" />
                  </a>
                )}

                <div className="popup-actions">
                  <button
                    type="button"
                    className="btn-confirm-popup"
                    onClick={() => onConfirmRadar(radar.id)}
                  >
                    Confirmar
                  </button>
                  <label className="btn-photo-popup">
                    📷 Foto
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onUploadRadarPhoto(radar.id, file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn-removed-popup"
                    onClick={() => onReportRemovedRadar(radar.id)}
                  >
                    Retirada
                  </button>
                </div>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {/* Incidentes de tráfico comunitario en vivo (y TomTom) */}
      {showTrafficLayer &&
        trafficIncidents.map((inc, idx) => {
          const tMeta = TRAFFIC_META[inc.category] || TRAFFIC_META.congestion;
          return (
            <Marker
              key={`traffic-${inc.id || idx}`}
              position={[Number(inc.latitude), Number(inc.longitude)]}
              icon={createTrafficIcon(inc.category)}
            >
              <Popup>
                <div className="radar-popup">
                  <span className="popup-tag" style={{ background: tMeta.color }}>
                    {tMeta.label} ({inc.source === 'tomtom' ? 'TomTom' : 'Comunidad'})
                  </span>
                  {inc.road_name && <h4>{inc.road_name}</h4>}
                  <p className="popup-desc">{inc.description}</p>
                </div>
              </Popup>
            </Marker>
          );
        })}
    </MapContainer>
  );
}
