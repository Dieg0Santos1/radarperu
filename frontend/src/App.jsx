import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Layers,
  LocateFixed,
  MapPin,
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
  findClosestStepIndex,
  findNearestRadar,
  formatDistance,
  searchPlacesPeru,
} from './services/navigation';

const LIMA_CENTER = { lat: -12.046374, lng: -77.042793, label: 'Centro de Lima' };

function getStepIcon(step) {
  if (step.maneuverType === 'arrive') return <Flag size={15} />;
  if (step.modifier?.includes('left')) return <CornerUpLeft size={15} />;
  if (step.modifier?.includes('right')) return <CornerUpRight size={15} />;
  return <Navigation size={15} />;
}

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

  // Planificador: punto de salida (origen) y punto de llegada (destino)
  const [originQuery, setOriginQuery] = useState('');
  const [originResults, setOriginResults] = useState([]);
  const [origin, setOrigin] = useState(null);

  const [destQuery, setDestQuery] = useState('');
  const [destResults, setDestResults] = useState([]);
  const [destination, setDestination] = useState(null);

  const [searchingTarget, setSearchingTarget] = useState(null);
  const [mapPickTarget, setMapPickTarget] = useState(null);

  const [route, setRoute] = useState(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [routeError, setRouteError] = useState('');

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

  // Avance automático de indicaciones cuando el GPS está activo
  useEffect(() => {
    if (gpsActive && userPosition && route?.steps?.length) {
      setActiveStepIdx(findClosestStepIndex(userPosition, route.steps));
    }
  }, [gpsActive, userPosition, route]);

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
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          speedKmh,
          label: 'Mi ubicación GPS',
        };
        setUserPosition(coords);
        if (!origin) {
          setOrigin(coords);
          setOriginQuery('Mi ubicación GPS');
        }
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

  const calculateRoute = useCallback(
    async (customOrigin, customDest) => {
      const start = customOrigin || origin || userPosition || LIMA_CENTER;
      const end = customDest || destination;
      if (!end) {
        setRouteError('Selecciona un punto de llegada para trazar la ruta.');
        return;
      }

      setRouteError('');
      try {
        const computed = await fetchDrivingRoute(start, end);
        setOrigin(start);
        if (!originQuery) setOriginQuery(start.label || 'Punto de salida');
        setDestination(end);
        setRoute(computed);
        setActiveStepIdx(0);
        setFollowGps(false);
        setMobileSheetOpen(false);
        showToast(`Ruta lista: ${computed.distanceKm} km (${computed.durationMin} min)`);

        saveRoute({
          origin_label: start.label || 'Punto de salida',
          origin_lat: start.lat,
          origin_lng: start.lng,
          dest_label: end.label || 'Punto de llegada',
          dest_lat: end.lat,
          dest_lng: end.lng,
          distance_km: computed.distanceKm,
          duration_min: computed.durationMin,
        }).catch(() => {});
      } catch (err) {
        setRouteError(err.message);
      }
    },
    [origin, destination, userPosition, originQuery, showToast]
  );

  const handleSearchPlace = async (target, e) => {
    e.preventDefault();
    const query = target === 'origin' ? originQuery : destQuery;
    if (query.trim().length < 3) return;

    setSearchingTarget(target);
    setRouteError('');
    try {
      const places = await searchPlacesPeru(query);
      if (target === 'origin') {
        setOriginResults(places);
      } else {
        setDestResults(places);
      }
      if (!places.length) {
        showToast('No se encontraron direcciones en Perú');
      }
    } catch (err) {
      setRouteError(err.message);
    } finally {
      setSearchingTarget(null);
    }
  };

  const handleSelectOrigin = (place) => {
    setOrigin(place);
    setOriginQuery(place.label);
    setOriginResults([]);
    if (destination) {
      calculateRoute(place, destination);
    }
  };

  const handleSelectDestination = (place) => {
    setDestination(place);
    setDestQuery(place.label);
    setDestResults([]);
    calculateRoute(origin || userPosition || LIMA_CENTER, place);
  };

  const handleSwapPoints = () => {
    if (!origin && !destination) return;
    const prevOrigin = origin;
    const prevDest = destination;
    const prevOriginQ = originQuery;
    const prevDestQ = destQuery;

    setOrigin(prevDest);
    setDestination(prevOrigin);
    setOriginQuery(prevDestQ);
    setDestQuery(prevOriginQ);

    if (prevDest && prevOrigin) {
      calculateRoute(prevDest, prevOrigin);
    }
  };

  const handleMapClick = (coords) => {
    if (mapPickTarget === 'report') {
      setReportCoords(coords);
      setMapPickTarget(null);
      return;
    }

    if (mapPickTarget === 'origin') {
      const picked = {
        lat: coords.lat,
        lng: coords.lng,
        label: `Salida (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
      };
      setOrigin(picked);
      setOriginQuery(picked.label);
      setOriginResults([]);
      setMapPickTarget(null);
      showToast('Punto de salida fijado en el mapa');
      if (destination) calculateRoute(picked, destination);
      return;
    }

    if (mapPickTarget === 'dest') {
      const picked = {
        lat: coords.lat,
        lng: coords.lng,
        label: `Llegada (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
      };
      setDestination(picked);
      setDestQuery(picked.label);
      setDestResults([]);
      setMapPickTarget(null);
      calculateRoute(origin || userPosition || LIMA_CENTER, picked);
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

          {/* Planificador: Punto de salida (A) y Punto de llegada (B) */}
          <div className="route-planner-box">
            <div className="planner-header">
              <span>Planificar ruta</span>
              <button
                type="button"
                className="mini-btn"
                onClick={handleSwapPoints}
                title="Intercambiar salida y llegada"
              >
                <ArrowUpDown size={14} />
                <span>Invertir</span>
              </button>
            </div>

            {/* Punto de salida */}
            <form onSubmit={(e) => handleSearchPlace('origin', e)} className="search-box">
              <span className="point-badge origin-badge">A</span>
              <input
                type="text"
                placeholder="Punto de salida (o GPS / mapa)..."
                value={originQuery}
                onChange={(e) => setOriginQuery(e.target.value)}
              />
              <button
                type="button"
                className={`sub-icon-btn ${mapPickTarget === 'origin' ? 'active' : ''}`}
                onClick={() => {
                  setMapPickTarget('origin');
                  setMobileSheetOpen(false);
                  showToast('Toca en el mapa el punto de salida (A)');
                }}
                title="Elegir salida en el mapa"
              >
                <MapPin size={16} />
              </button>
              <button type="submit" disabled={searchingTarget === 'origin'} aria-label="Buscar salida">
                <Search size={16} />
              </button>
            </form>

            {originResults.length > 0 && (
              <ul className="search-results">
                {originResults.map((place) => (
                  <li key={place.id}>
                    <button type="button" onClick={() => handleSelectOrigin(place)}>
                      <MapPin size={15} />
                      <span>{place.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Punto de llegada */}
            <form onSubmit={(e) => handleSearchPlace('dest', e)} className="search-box">
              <span className="point-badge dest-badge">B</span>
              <input
                type="text"
                placeholder="Punto de llegada en Perú..."
                value={destQuery}
                onChange={(e) => setDestQuery(e.target.value)}
              />
              <button
                type="button"
                className={`sub-icon-btn ${mapPickTarget === 'dest' ? 'active' : ''}`}
                onClick={() => {
                  setMapPickTarget('dest');
                  setMobileSheetOpen(false);
                  showToast('Toca en el mapa el punto de llegada (B)');
                }}
                title="Elegir llegada en el mapa"
              >
                <MapPin size={16} />
              </button>
              <button type="submit" disabled={searchingTarget === 'dest'} aria-label="Buscar llegada">
                <Search size={16} />
              </button>
            </form>

            {destResults.length > 0 && (
              <ul className="search-results">
                {destResults.map((place) => (
                  <li key={place.id}>
                    <button type="button" onClick={() => handleSelectDestination(place)}>
                      <Navigation size={15} />
                      <span>{place.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {userPosition && (
              <button
                type="button"
                className="use-gps-link"
                onClick={() => {
                  setOrigin(userPosition);
                  setOriginQuery('Mi ubicación GPS');
                  if (destination) calculateRoute(userPosition, destination);
                }}
              >
                <LocateFixed size={13} />
                <span>Usar mi ubicación GPS como salida</span>
              </button>
            )}
          </div>

          {routeError && <p className="error-text">{routeError}</p>}

          {/* Resumen de ruta e indicaciones paso a paso */}
          {route && (
            <div className="directions-panel">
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
                    setDestQuery('');
                    setActiveStepIdx(0);
                  }}
                >
                  Limpiar
                </button>
              </div>

              <div className="steps-list">
                {route.steps.map((step, idx) => (
                  <button
                    key={`${idx}-${step.instruction}`}
                    type="button"
                    className={`step-item ${idx === activeStepIdx ? 'active' : ''}`}
                    onClick={() => setActiveStepIdx(idx)}
                  >
                    <span className="step-icon">{getStepIcon(step)}</span>
                    <span className="step-text">{step.instruction}</span>
                    <span className="step-dist">
                      {step.distanceMeters > 0 ? formatDistance(step.distanceMeters) : ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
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
              className={`action-btn ${mapPickTarget === 'report' ? 'active' : ''}`}
              onClick={() => {
                if (userPosition) {
                  setReportCoords({ lat: userPosition.lat, lng: userPosition.lng });
                } else {
                  setMapPickTarget('report');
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

          {/* Estado de integración TomTom */}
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
          origin={origin && origin.label !== 'Mi ubicación GPS' ? origin : null}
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
          nextStep={route?.steps?.[activeStepIdx]}
          stepIndex={activeStepIdx}
          totalSteps={route?.steps?.length || 0}
          onPrevStep={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
          onNextStep={() =>
            setActiveStepIdx((i) => Math.min((route?.steps?.length || 1) - 1, i + 1))
          }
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
              setMapPickTarget('report');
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
