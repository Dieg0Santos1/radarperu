import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  LocateFixed,
  MapPinPlus,
  Move,
  Navigation,
  Search,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import RadarMap from './components/RadarMap';
import NavigationHud from './components/NavigationHud';
import ReportModal from './components/ReportModal';
import {
  confirmRadar,
  createRadar,
  fetchRadars,
  fetchTrafficIncidents,
  fetchTrafficStatus,
  saveRoute,
  updateRadarLocation,
} from './services/api';
import {
  fetchDrivingRoute,
  findNearestRadar,
  searchPlacesPeru,
} from './services/navigation';

const LIMA_CENTER = { lat: -12.046374, lng: -77.042793 };

export default function App() {
  const [radars, setRadars] = useState([]);
  const [trafficIncidents, setTrafficIncidents] = useState([]);
  const [trafficStatus, setTrafficStatus] = useState({ provider: 'community', configured: false });
  const [offlineMode, setOfflineMode] = useState(false);

  const [filterType, setFilterType] = useState('all');
  const [showTrafficLayer, setShowTrafficLayer] = useState(true);
  const [voiceAlerts, setVoiceAlerts] = useState(true);

  const [gpsActive, setGpsActive] = useState(false);
  const [followGps, setFollowGps] = useState(true);
  const [userPosition, setUserPosition] = useState(null);
  const watchIdRef = useRef(null);
  const lastWarnedRadarRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [destination, setDestination] = useState(null);
  const [route, setRoute] = useState(null);
  const [routeError, setRouteError] = useState('');

  const [reportMode, setReportMode] = useState(false);
  const [repositionMode, setRepositionMode] = useState(false);
  const [reportCoords, setReportCoords] = useState(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const loadData = useCallback(async () => {
    const [radarRes, incidents, tStatus] = await Promise.all([
      fetchRadars({ type: filterType }),
      fetchTrafficIncidents(),
      fetchTrafficStatus(),
    ]);
    setRadars(radarRes.items);
    setOfflineMode(radarRes.offlineFallback);
    setTrafficIncidents(incidents);
    setTrafficStatus(tStatus);
  }, [filterType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Alerta de voz/vibración al acercarse a un radar (< 500 m)
  const nearestRadar = useMemo(
    () => findNearestRadar(userPosition, radars),
    [userPosition, radars]
  );

  useEffect(() => {
    if (!nearestRadar || nearestRadar.distanceMeters > 500) return;
    if (lastWarnedRadarRef.current === nearestRadar.id) return;

    lastWarnedRadarRef.current = nearestRadar.id;
    if (navigator.vibrate) {
      navigator.vibrate([180, 90, 180]);
    }
    if (voiceAlerts && 'speechSynthesis' in window) {
      const limitText = nearestRadar.speed_limit_kmh
        ? ` Límite ${nearestRadar.speed_limit_kmh} kilómetros por hora.`
        : '';
      const utterance = new SpeechSynthesisUtterance(
        `Atención, ${nearestRadar.title} a ${nearestRadar.distanceMeters} metros.${limitText}`
      );
      utterance.lang = 'es-PE';
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }, [nearestRadar, voiceAlerts]);

  const toggleGps = () => {
    if (gpsActive) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsActive(false);
      showToast('Navegación GPS pausada');
      return;
    }

    if (!('geolocation' in navigator)) {
      showToast('Este dispositivo no soporta geolocalización GPS');
      return;
    }

    setGpsActive(true);
    setFollowGps(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const speedMs = pos.coords.speed;
        const speedKmh = speedMs && speedMs > 0 ? Math.round(speedMs * 3.6) : 0;
        setUserPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          speedKmh,
        });
      },
      (err) => {
        setGpsActive(false);
        showToast(`Error GPS: ${err.message}`);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 10000,
      }
    );
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (searchQuery.trim().length < 3) return;
    setSearching(true);
    setRouteError('');
    try {
      const places = await searchPlacesPeru(searchQuery);
      setSearchResults(places);
      if (!places.length) {
        showToast('No se encontraron direcciones en Perú');
      }
    } catch (err) {
      setRouteError(err.message);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectDestination = async (place) => {
    setDestination(place);
    setSearchResults([]);
    setRouteError('');

    const origin = userPosition || LIMA_CENTER;
    try {
      const computed = await fetchDrivingRoute(origin, place);
      setRoute(computed);
      setFollowGps(false);
      setMobileSheetOpen(false);
      showToast(`Ruta lista: ${computed.distanceKm} km (${computed.durationMin} min)`);

      saveRoute({
        origin_label: userPosition ? 'Mi ubicación GPS' : 'Centro de Lima',
        origin_lat: origin.lat,
        origin_lng: origin.lng,
        dest_label: place.label,
        dest_lat: place.lat,
        dest_lng: place.lng,
        distance_km: computed.distanceKm,
        duration_min: computed.durationMin,
      }).catch(() => {});
    } catch (err) {
      setRouteError(err.message);
    }
  };

  const handleMapClick = (coords) => {
    if (reportMode) {
      setReportCoords(coords);
      setReportMode(false);
    }
  };

  const handleCreateRadar = async (payload) => {
    try {
      await createRadar(payload);
      await loadData();
      showToast('Radar guardado en la base de datos');
    } catch (err) {
      showToast(`No se pudo guardar: ${err.message}`);
    }
  };

  const handleConfirmRadar = async (id) => {
    try {
      await confirmRadar(id);
      await loadData();
      showToast('Confirmación registrada');
    } catch {
      showToast('Backend desconectado: no se pudo confirmar');
    }
  };

  const handleMoveRadar = async (id, lat, lng) => {
    setRadars((prev) =>
      prev.map((r) => (r.id === id ? { ...r, latitude: lat, longitude: lng } : r))
    );
    try {
      await updateRadarLocation(id, lat, lng);
      showToast('Ubicación exacta guardada en MySQL');
    } catch {
      showToast('Error al guardar nueva ubicación en MySQL');
      loadData();
    }
  };

  return (
    <div className="app-shell">
      {/* Panel lateral (Desktop) / Bottom Sheet (Android) */}
      <aside className={`control-panel ${mobileSheetOpen ? 'open' : ''}`}>
        <div
          className="sheet-handle"
          onClick={() => setMobileSheetOpen((prev) => !prev)}
          role="button"
          tabIndex={0}
        >
          <span className="handle-bar" />
          <div className="sheet-summary">
            <strong>Radar Perú GPS</strong>
            <span>{radars.length} alertas • {trafficStatus.provider === 'tomtom' ? 'TomTom' : 'Comunidad'}</span>
          </div>
          {mobileSheetOpen ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
        </div>

        <div className="panel-content">
          <header className="brand-header">
            <div>
              <h1>Radar Perú</h1>
              <p>OpenStreetMap • GPS • Tráfico</p>
            </div>
            <span className={`status-pill ${offlineMode ? 'warn' : 'ok'}`}>
              {offlineMode ? 'Modo local' : 'MySQL OK'}
            </span>
          </header>

          {/* Buscador de destino en Perú */}
          <form onSubmit={handleSearch} className="search-box">
            <input
              type="text"
              placeholder="Buscar destino en Perú (ej. Miraflores)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="submit" disabled={searching} aria-label="Buscar">
              <Search size={18} />
            </button>
          </form>

          {routeError && <p className="error-text">{routeError}</p>}

          {searchResults.length > 0 && (
            <ul className="search-results">
              {searchResults.map((place) => (
                <li key={place.id}>
                  <button type="button" onClick={() => handleSelectDestination(place)}>
                    <Navigation size={15} />
                    <span>{place.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* Filtros de radares */}
          <div className="filter-group">
            <label htmlFor="radar-filter">Filtrar alertas</label>
            <select
              id="radar-filter"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="all">Todas las alertas</option>
              <option value="speed_camera">Cámaras de velocidad</option>
              <option value="mobile_radar">Radares móviles</option>
              <option value="police_control">Controles policiales</option>
              <option value="school_zone">Zonas escolares</option>
              <option value="hazard">Peligros en vía</option>
            </select>
          </div>

          {/* Acciones rápidas */}
          <div className="quick-actions">
            <button
              type="button"
              className={`action-btn ${gpsActive ? 'active' : ''}`}
              onClick={toggleGps}
            >
              <LocateFixed size={18} />
              <span>{gpsActive ? 'Detener GPS' : 'Iniciar GPS'}</span>
            </button>

            <button
              type="button"
              className={`action-btn ${reportMode ? 'active' : ''}`}
              onClick={() => {
                if (userPosition) {
                  setReportCoords({ lat: userPosition.lat, lng: userPosition.lng });
                } else {
                  setReportMode(true);
                  setMobileSheetOpen(false);
                  showToast('Toca un punto del mapa para ubicar el radar');
                }
              }}
            >
              <MapPinPlus size={18} />
              <span>Reportar radar</span>
            </button>

            <button
              type="button"
              className={`action-btn ${showTrafficLayer ? 'active' : ''}`}
              onClick={() => setShowTrafficLayer((v) => !v)}
            >
              <Layers size={18} />
              <span>Tráfico</span>
            </button>

            <button
              type="button"
              className={`action-btn ${voiceAlerts ? 'active' : ''}`}
              onClick={() => setVoiceAlerts((v) => !v)}
            >
              {voiceAlerts ? <Volume2 size={18} /> : <VolumeX size={18} />}
              <span>Voz {voiceAlerts ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              className={`action-btn action-btn-wide ${repositionMode ? 'active' : ''}`}
              onClick={() => {
                setRepositionMode((v) => {
                  const next = !v;
                  showToast(
                    next
                      ? 'Modo reubicación activo: arrastra cualquier cámara con el mouse'
                      : 'Modo reubicación desactivado'
                  );
                  return next;
                });
              }}
            >
              <Move size={18} />
              <span>{repositionMode ? 'Finalizar reubicación' : 'Mover radares'}</span>
            </button>
          </div>

          {/* Estado de integración futura TomTom */}
          <div className="tomtom-card">
            <div className="tomtom-title">
              <ShieldAlert size={16} />
              <strong>Integración TomTom Traffic</strong>
            </div>
            <p>
              {trafficStatus.provider === 'tomtom' && trafficStatus.configured
                ? 'Conectado en vivo con TomTom Traffic API.'
                : 'Arquitectura lista. Agrega TOMTOM_API_KEY en backend/.env para activar flujo e incidentes en tiempo real.'}
            </p>
          </div>

          {route && (
            <div className="route-summary-card">
              <div>
                <strong>Ruta activa</strong>
                <p>
                  {route.distanceKm} km • {route.durationMin} min estimados
                </p>
              </div>
              <button
                type="button"
                className="btn-clear-route"
                onClick={() => {
                  setRoute(null);
                  setDestination(null);
                }}
              >
                Limpiar
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Área principal del mapa */}
      <main className="map-stage">
        <RadarMap
          center={LIMA_CENTER}
          userPosition={userPosition}
          followGps={followGps}
          radars={radars}
          trafficIncidents={trafficIncidents}
          route={route}
          destination={destination}
          onConfirmRadar={handleConfirmRadar}
          onMoveRadar={handleMoveRadar}
          repositionMode={repositionMode}
          onMapClick={handleMapClick}
          showTrafficLayer={showTrafficLayer}
        />

        <NavigationHud
          gpsActive={gpsActive}
          userPosition={userPosition}
          nearestRadar={nearestRadar}
          route={route}
          nextStep={route?.steps?.[0]}
        />

        {/* Botones flotantes táctiles para Android / tablet */}
        <div className="floating-controls">
          <button
            type="button"
            className={`fab ${gpsActive ? 'fab-active' : ''}`}
            onClick={toggleGps}
            title="Activar / centrar GPS"
          >
            <LocateFixed size={22} />
          </button>
          <button
            type="button"
            className="fab"
            onClick={() => {
              setReportMode(true);
              showToast('Toca el mapa donde deseas reportar el radar');
            }}
            title="Reportar en el mapa"
          >
            <MapPinPlus size={22} />
          </button>
        </div>

        {toast && <div className="toast-banner">{toast}</div>}
      </main>

      {reportCoords && (
        <ReportModal
          coords={reportCoords}
          onClose={() => setReportCoords(null)}
          onSubmit={handleCreateRadar}
        />
      )}
    </div>
  );
}
