import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Layers,
  LocateFixed,
  MapPin,
  MapPinPlus,
  Menu,
  Move,
  Navigation,
  RotateCcw,
  RotateCw,
  Search,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import RadarMap from './components/RadarMap';
import NavigationHud from './components/NavigationHud';
import ReportModal from './components/ReportModal';
import UserMenuDropdown from './components/UserMenuDropdown';
import PermissionsModal from './components/PermissionsModal';
import {
  confirmRadar,
  createRadar,
  createTrafficIncident,
  fetchRadars,
  fetchSyncProfile,
  fetchTrafficIncidents,
  fetchTrafficStatus,
  reportRemovedRadar,
  saveRoute,
  saveSyncProfile,
  updateRadarLocation,
  uploadRadarPhoto,
} from './services/api';
import {
  fetchDrivingRoute,
  fetchRoadSpeedLimit,
  findClosestStepIndex,
  findNearestRadar,
  findUpcomingRadarOnPath,
  formatDistance,
  haversineMeters,
  inferSpeedLimitFromRoad,
  searchPlacesPeru,
} from './services/navigation';
import {
  addVisitToTimeline,
  clearGmailAccount,
  clearVisitTimeline,
  loadGmailAccount,
  loadSavedPlaces,
  loadVisitTimeline,
  mergeCloudAndLocalPlaces,
  persistSavedPlaces,
  persistTimeline,
  saveGmailAccount,
} from './services/placesStorage';
import {
  checkAllPermissions,
  hasPromptedPermissions,
  markPermissionsPrompted,
  requestAudioPermission,
  requestCameraPermission,
  requestGpsPermission,
} from './services/permissions';
import {
  formatStepForVoice,
  speakSpanish,
  unlockVoiceGuidance,
} from './services/voice';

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
  const alertDismissTimerRef = useRef(null);
  const lastSpeedAlertAtRef = useRef(0);
  const lastSpokenStepRef = useRef('');
  const [activeRadarAlert, setActiveRadarAlert] = useState(null);
  const [roadSpeedInfo, setRoadSpeedInfo] = useState(null);
  const lastRoadLookupRef = useRef({ lat: null, lng: null, at: 0 });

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
  const [bearing, setBearing] = useState(0);
  const [autoRotateGps, setAutoRotateGps] = useState(true);
  const [mapZoom, setMapZoom] = useState(13);
  const [drivingMode, setDrivingMode] = useState(false);
  const drivingDismissedRef = useRef(false);
  const [reportCoords, setReportCoords] = useState(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [savedPlaces, setSavedPlaces] = useState(() => loadSavedPlaces());
  const [timeline, setTimeline] = useState(() => loadVisitTimeline());
  const [gmailAccount, setGmailAccount] = useState(() => loadGmailAccount());
  const [syncingPlaces, setSyncingPlaces] = useState(false);
  const skipAutoSyncRef = useRef(true);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [permStatuses, setPermStatuses] = useState({
    gps: 'prompt',
    camera: 'prompt',
    audio: 'prompt',
  });
  const [permBusyKey, setPermBusyKey] = useState('');
  const [pickingPlaceId, setPickingPlaceId] = useState(null);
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
    const timer = setInterval(loadData, 30000);
    return () => clearInterval(timer);
  }, [loadData]);

  // Verificar permisos del dispositivo (GPS, Cámara y Audio) al iniciar
  useEffect(() => {
    let active = true;
    checkAllPermissions().then((statuses) => {
      if (!active) return;
      setPermStatuses(statuses);
      const needsPrompt =
        statuses.gps !== 'granted' ||
        statuses.camera !== 'granted' ||
        statuses.audio !== 'granted';
      if (needsPrompt && !hasPromptedPermissions()) {
        setPermissionsOpen(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Descargar sitios y cronología sincronizados al iniciar si hay correo Gmail vinculado
  useEffect(() => {
    if (!gmailAccount?.email) {
      skipAutoSyncRef.current = false;
      return;
    }
    let active = true;
    setSyncingPlaces(true);
    fetchSyncProfile(gmailAccount.email)
      .then((res) => {
        if (!active || !res?.ok) return;
        const cloudPlaces = res.profile?.saved_places || [];
        const cloudTimeline = res.profile?.timeline || [];
        if (res.exists && cloudPlaces.length) {
          const merged = mergeCloudAndLocalPlaces(cloudPlaces, loadSavedPlaces());
          skipAutoSyncRef.current = true;
          setSavedPlaces(merged);
          persistSavedPlaces(merged);
        }
        if (res.exists && cloudTimeline.length) {
          skipAutoSyncRef.current = true;
          setTimeline(cloudTimeline);
          persistTimeline(cloudTimeline);
        }
        const updatedAcc = saveGmailAccount({
          ...gmailAccount,
          lastSyncedAt: new Date().toISOString(),
        });
        if (updatedAcc) setGmailAccount(updatedAcc);
      })
      .catch(() => {
        // En modo offline se mantienen los datos locales
      })
      .finally(() => {
        if (active) {
          setSyncingPlaces(false);
          setTimeout(() => {
            skipAutoSyncRef.current = false;
          }, 150);
        }
      });
    return () => {
      active = false;
    };
    // Solo al montar o cambiar de cuenta vinculada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gmailAccount?.email]);

  // Sincronizar automáticamente Casa, Trabajo y Favoritos con el correo Gmail vinculado
  useEffect(() => {
    if (skipAutoSyncRef.current || !gmailAccount?.email) return;
    const timer = setTimeout(() => {
      setSyncingPlaces(true);
      saveSyncProfile({
        email: gmailAccount.email,
        display_name: gmailAccount.displayName || null,
        saved_places: savedPlaces,
        timeline,
      })
        .then(() => {
          const updatedAcc = saveGmailAccount({
            ...gmailAccount,
            lastSyncedAt: new Date().toISOString(),
          });
          if (updatedAcc) setGmailAccount(updatedAcc);
        })
        .catch((err) => {
          if (!offlineMode) {
            showToast(`Error al guardar en la nube: ${err?.message || 'servidor no disponible'}`);
          }
        })
        .finally(() => setSyncingPlaces(false));
    }, 600);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedPlaces, timeline]);

  const handleConnectGmail = async (email) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      showToast('Ingresa un correo Gmail válido');
      return;
    }

    setSyncingPlaces(true);
    try {
      const res = await fetchSyncProfile(cleanEmail);
      const cloudPlaces = res?.profile?.saved_places || [];
      const cloudTimeline = res?.profile?.timeline || [];
      const mergedPlaces = mergeCloudAndLocalPlaces(cloudPlaces, savedPlaces);
      const mergedTimeline = cloudTimeline.length ? cloudTimeline : timeline;

      skipAutoSyncRef.current = true;
      setSavedPlaces(mergedPlaces);
      persistSavedPlaces(mergedPlaces);
      setTimeline(mergedTimeline);
      persistTimeline(mergedTimeline);

      await saveSyncProfile({
        email: cleanEmail,
        saved_places: mergedPlaces,
        timeline: mergedTimeline,
      });

      const acc = saveGmailAccount({
        email: cleanEmail,
        lastSyncedAt: new Date().toISOString(),
      });
      setGmailAccount(acc);
      showToast(`Sincronizado con ${cleanEmail}`);
    } catch {
      const acc = saveGmailAccount({ email: cleanEmail });
      setGmailAccount(acc);
      showToast('Correo vinculado localmente (se sincronizará al conectar con el servidor)');
    } finally {
      setSyncingPlaces(false);
      setTimeout(() => {
        skipAutoSyncRef.current = false;
      }, 150);
    }
  };

  const handleSyncNow = async () => {
    if (!gmailAccount?.email) return;
    setSyncingPlaces(true);
    try {
      const res = await fetchSyncProfile(gmailAccount.email);
      const mergedPlaces = mergeCloudAndLocalPlaces(
        res?.profile?.saved_places || [],
        savedPlaces
      );
      skipAutoSyncRef.current = true;
      setSavedPlaces(mergedPlaces);
      persistSavedPlaces(mergedPlaces);

      await saveSyncProfile({
        email: gmailAccount.email,
        saved_places: mergedPlaces,
        timeline,
      });
      const acc = saveGmailAccount({
        ...gmailAccount,
        lastSyncedAt: new Date().toISOString(),
      });
      setGmailAccount(acc);
      showToast('Casa, Trabajo y sitios sincronizados');
    } catch (err) {
      showToast(`No se pudo sincronizar: ${err?.message || 'error de conexión'}`);
    } finally {
      setSyncingPlaces(false);
      setTimeout(() => {
        skipAutoSyncRef.current = false;
      }, 150);
    }
  };

  const handleDisconnectGmail = () => {
    clearGmailAccount();
    setGmailAccount(null);
    showToast('Correo desvinculado de este dispositivo');
  };

  const handleRequestGps = async () => {
    setPermBusyKey('gps');
    const res = await requestGpsPermission();
    setPermStatuses((prev) => ({ ...prev, gps: res.status }));
    if (res.coords) {
      setUserPosition(res.coords);
    }
    setPermBusyKey('');
    if (res.status === 'granted') {
      showToast('Permiso de ubicación GPS activado');
    }
  };

  const handleRequestCamera = async () => {
    setPermBusyKey('camera');
    const status = await requestCameraPermission();
    setPermStatuses((prev) => ({ ...prev, camera: status }));
    setPermBusyKey('');
    if (status === 'granted') {
      showToast('Permiso de cámara activado');
    }
  };

  const handleRequestAudio = async () => {
    setPermBusyKey('audio');
    const status = await requestAudioPermission();
    setPermStatuses((prev) => ({ ...prev, audio: status }));
    setPermBusyKey('');
    if (status === 'granted') {
      showToast('Permiso de audio y micrófono activado');
    }
  };

  const handleRequestAllPermissions = async () => {
    setPermBusyKey('all');
    const gpsRes = await requestGpsPermission();
    if (gpsRes.coords) {
      setUserPosition(gpsRes.coords);
    }
    const camStatus = await requestCameraPermission();
    const audioStatus = await requestAudioPermission();

    setPermStatuses({
      gps: gpsRes.status,
      camera: camStatus,
      audio: audioStatus,
    });
    setPermBusyKey('');
    markPermissionsPrompted();
    showToast('Permisos actualizados');
  };

  // Detectar si abrieron un enlace de ubicación compartida (?lat=...&lng=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lat = parseFloat(params.get('lat'));
    const lng = parseFloat(params.get('lng'));
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      const shared = {
        lat,
        lng,
        label: `Ubicación compartida (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      };
      setDestination(shared);
      setDestQuery(shared.label);
      showToast('Ubicación compartida cargada en el mapa');
    }
  }, [showToast]);

  // Mostrar incidentes de tráfico solo cerca de la ruta, del GPS o con zoom cercano
  const visibleTrafficIncidents = useMemo(() => {
    if (!showTrafficLayer || !trafficIncidents.length) return [];

    // 1. Si hay una ruta activa, mostrar solo incidentes a <= 400m de la ruta
    if (route?.polyline?.length) {
      const sampleStep = Math.max(1, Math.floor(route.polyline.length / 80));
      return trafficIncidents.filter((inc) => {
        const lat = Number(inc.latitude);
        const lng = Number(inc.longitude);
        for (let i = 0; i < route.polyline.length; i += sampleStep) {
          const [pLat, pLng] = route.polyline[i];
          if (haversineMeters(lat, lng, pLat, pLng) <= 400) {
            return true;
          }
        }
        return false;
      });
    }

    // 2. Si el GPS está activo, mostrar incidentes a <= 2.5 km del conductor
    if (gpsActive && userPosition) {
      return trafficIncidents.filter(
        (inc) =>
          haversineMeters(
            userPosition.lat,
            userPosition.lng,
            Number(inc.latitude),
            Number(inc.longitude)
          ) <= 2500
      );
    }

    // 3. Sin ruta ni GPS: mostrar siempre reportes comunitarios; TomTom solo al acercar (zoom >= 15)
    return trafficIncidents.filter((inc) => inc.source !== 'tomtom' || mapZoom >= 15);
  }, [showTrafficLayer, trafficIncidents, route, gpsActive, userPosition, mapZoom]);

  // Alerta inteligente de proximidad (< 500 m) y límite de velocidad de la vía
  const nearestRadar = useMemo(
    () => findNearestRadar(userPosition, radars),
    [userPosition, radars]
  );

  // Consultar límite real de la vía en OpenStreetMap (Overpass) según posición GPS
  useEffect(() => {
    if (!gpsActive || !userPosition) {
      if (!userPosition) setRoadSpeedInfo(null);
      return;
    }

    const now = Date.now();
    const prev = lastRoadLookupRef.current;
    const movedMeters =
      prev.lat !== null && prev.lng !== null
        ? haversineMeters(prev.lat, prev.lng, userPosition.lat, userPosition.lng)
        : Infinity;
    const elapsedMs = now - prev.at;

    if (prev.at > 0 && movedMeters < 250 && (elapsedMs < 15000 || movedMeters < 50)) {
      return;
    }

    lastRoadLookupRef.current = { lat: userPosition.lat, lng: userPosition.lng, at: now };
    const controller = new AbortController();

    fetchRoadSpeedLimit(userPosition.lat, userPosition.lng, controller.signal)
      .then((info) => {
        if (info) setRoadSpeedInfo(info);
      })
      .catch(() => {
        // Silencioso: si Overpass falla o se aborta, se usa el respaldo por nombre de vía
      });

    return () => controller.abort();
  }, [gpsActive, userPosition]);

  // Límite vigente: radar cercano (<= 1200 m) -> OSM maxspeed/vía -> nombre de vía en ruta -> 60 km/h
  const activeSpeedLimit = useMemo(() => {
    if (nearestRadar && nearestRadar.distanceMeters <= 1200 && nearestRadar.speed_limit_kmh) {
      return Number(nearestRadar.speed_limit_kmh);
    }
    if (roadSpeedInfo?.speedLimit) {
      return roadSpeedInfo.speedLimit;
    }
    const currentStepRoad = route?.steps?.[activeStepIdx]?.roadName;
    if (currentStepRoad) {
      return inferSpeedLimitFromRoad({ roadName: currentStepRoad });
    }
    return 60;
  }, [nearestRadar, roadSpeedInfo, route, activeStepIdx]);

  // Radar a <= 300 m delante del vehículo en su misma vía (ida o regreso)
  const upcomingRadar = useMemo(
    () => findUpcomingRadarOnPath(userPosition, radars, 300),
    [userPosition, radars]
  );

  useEffect(() => {
    if (!upcomingRadar) {
      // Si se alejó más de 350 m del último radar avisado, permitir nuevo aviso al regreso
      if (
        lastWarnedRadarRef.current !== null &&
        (!nearestRadar ||
          nearestRadar.id !== lastWarnedRadarRef.current ||
          nearestRadar.distanceMeters > 350)
      ) {
        lastWarnedRadarRef.current = null;
      }
      return;
    }

    if (lastWarnedRadarRef.current === upcomingRadar.id) {
      // Actualizar distancia en vivo mientras el aviso siga visible
      setActiveRadarAlert((prev) =>
        prev && prev.id === upcomingRadar.id ? upcomingRadar : prev
      );
      return;
    }

    lastWarnedRadarRef.current = upcomingRadar.id;
    setActiveRadarAlert(upcomingRadar);

    if (alertDismissTimerRef.current) {
      clearTimeout(alertDismissTimerRef.current);
    }
    alertDismissTimerRef.current = setTimeout(() => {
      setActiveRadarAlert(null);
      alertDismissTimerRef.current = null;
    }, 30000);

    if (navigator.vibrate) {
      navigator.vibrate([180, 90, 180]);
    }
    if (voiceAlerts) {
      const typePrefix =
        upcomingRadar.type === 'red_light_camera'
          ? 'Cámara de semáforo'
          : upcomingRadar.type === 'police_control'
            ? 'Control policial'
            : 'Radar de velocidad';
      const limitText = upcomingRadar.speed_limit_kmh
        ? ` Límite ${upcomingRadar.speed_limit_kmh} kilómetros por hora.`
        : '';
      speakSpanish(
        `Atención, ${typePrefix}: ${upcomingRadar.title} a ${upcomingRadar.distanceMeters} metros.${limitText}`,
        { interrupt: true }
      );
    }
  }, [upcomingRadar, nearestRadar, voiceAlerts]);

  useEffect(() => {
    return () => {
      if (alertDismissTimerRef.current) {
        clearTimeout(alertDismissTimerRef.current);
      }
    };
  }, []);

  // Aviso por voz/vibración al superar el límite permitido (cooldown 12s)
  useEffect(() => {
    if (!gpsActive || !userPosition || activeSpeedLimit <= 0) return;
    const speedKmh = userPosition.speedKmh ?? 0;
    if (speedKmh <= activeSpeedLimit) return;

    const now = Date.now();
    if (now - lastSpeedAlertAtRef.current < 12000) return;
    lastSpeedAlertAtRef.current = now;

    if (navigator.vibrate) {
      navigator.vibrate([250, 100, 250]);
    }
    if (voiceAlerts) {
      speakSpanish(
        `Exceso de velocidad. El límite permitido es ${activeSpeedLimit} kilómetros por hora.`
      );
    }
  }, [gpsActive, userPosition, activeSpeedLimit, voiceAlerts]);

  // Guía por voz paso a paso al trazar ruta y al avanzar en cada maniobra
  useEffect(() => {
    if (!voiceAlerts || !route?.steps?.length) return;
    const step = route.steps[activeStepIdx];
    if (!step) return;

    const routeSignature = `${route.distanceKm}-${route.durationMin}-${route.steps.length}`;
    const stepKey = `${routeSignature}:${activeStepIdx}`;
    if (lastSpokenStepRef.current === stepKey) return;
    lastSpokenStepRef.current = stepKey;

    const text = formatStepForVoice(step);
    if (text) {
      speakSpanish(text, { interrupt: activeStepIdx === 0 });
    }
  }, [route, activeStepIdx, voiceAlerts]);

  // Avance automático de indicaciones cuando el GPS está activo
  useEffect(() => {
    if (gpsActive && userPosition && route?.steps?.length) {
      setActiveStepIdx(findClosestStepIndex(userPosition, route.steps));
    }
  }, [gpsActive, userPosition, route]);

  // Orientar el mapa automáticamente según el rumbo del GPS en movimiento
  useEffect(() => {
    if (
      autoRotateGps &&
      gpsActive &&
      typeof userPosition?.heading === 'number' &&
      !Number.isNaN(userPosition.heading) &&
      (userPosition.speedKmh ?? 0) >= 3
    ) {
      setBearing(Math.round(-userPosition.heading));
    }
  }, [autoRotateGps, gpsActive, userPosition]);

  // Activar Modo Conducción automáticamente al superar 10 km/h
  useEffect(() => {
    if (!gpsActive) {
      setDrivingMode(false);
      drivingDismissedRef.current = false;
      return;
    }

    const speedKmh = userPosition?.speedKmh ?? 0;
    if (speedKmh >= 10 && !drivingMode && !drivingDismissedRef.current) {
      setDrivingMode(true);
      setVoiceAlerts(true);
      setFollowGps(true);
      setAutoRotateGps(true);
      setMenuOpen(false);
      setMobileSheetOpen(false);
      showToast('Modo Conducción activado automáticamente');
    }
  }, [gpsActive, userPosition, drivingMode, showToast]);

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

    unlockVoiceGuidance();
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

  const resolveCurrentOrigin = useCallback(async () => {
    if (userPosition) {
      return { ...userPosition, label: userPosition.label || 'Mi ubicación actual' };
    }
    const gpsRes = await requestGpsPermission();
    if (gpsRes.coords) {
      const current = { ...gpsRes.coords, label: 'Mi ubicación actual' };
      setUserPosition(current);
      setPermStatuses((prev) => ({ ...prev, gps: 'granted' }));
      return current;
    }
    showToast('No se pudo obtener tu GPS; usando Centro de Lima');
    return LIMA_CENTER;
  }, [userPosition, showToast]);

  const calculateRoute = useCallback(
    async (customOrigin, customDest) => {
      unlockVoiceGuidance();
      const hasTypedOrigin = Boolean(originQuery.trim()) && Boolean(origin);
      const start = customOrigin || (hasTypedOrigin ? origin : await resolveCurrentOrigin());
      const end = customDest || destination;
      if (!end) {
        setRouteError('Selecciona un punto de llegada para trazar la ruta.');
        return;
      }

      setRouteError('');
      try {
        const computed = await fetchDrivingRoute(start, end);
        setOrigin(start);
        if (!originQuery.trim() || !customOrigin) {
          setOriginQuery(start.label || 'Mi ubicación actual');
        }
        setDestination(end);
        setRoute(computed);
        setActiveStepIdx(0);
        setFollowGps(false);
        setMobileSheetOpen(false);
        setTimeline(addVisitToTimeline({ label: end.label || 'Destino', lat: end.lat, lng: end.lng }));
        showToast(`Ruta lista: ${computed.distanceKm} km (${computed.durationMin} min)`);

        saveRoute({
          origin_label: start.label || 'Mi ubicación actual',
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
    [origin, destination, originQuery, resolveCurrentOrigin, showToast]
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
    calculateRoute(originQuery.trim() && origin ? origin : null, place);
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
      calculateRoute(originQuery.trim() && origin ? origin : null, picked);
      return;
    }

    if (mapPickTarget === 'saved_place' && pickingPlaceId) {
      const updated = savedPlaces.map((p) =>
        p.id === pickingPlaceId
          ? {
              ...p,
              lat: coords.lat,
              lng: coords.lng,
              label: `${p.name} (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
            }
          : p
      );
      setSavedPlaces(updated);
      persistSavedPlaces(updated);
      setPickingPlaceId(null);
      setMapPickTarget(null);
      setMenuOpen(true);
      showToast('Sitio guardado correctamente');
    }
  };

  const handleNavigateToSavedPlace = (place) => {
    const target = {
      lat: Number(place.lat),
      lng: Number(place.lng),
      label: place.name || place.label,
    };
    setDestination(target);
    setDestQuery(target.label);
    setMenuOpen(false);
    calculateRoute(originQuery.trim() && origin ? origin : null, target);
  };

  const handleSavePlaceHere = async (placeId) => {
    const coords = userPosition || (originQuery.trim() && origin ? origin : await resolveCurrentOrigin());
    const updated = savedPlaces.map((p) =>
      p.id === placeId
        ? { ...p, lat: coords.lat, lng: coords.lng, label: p.name }
        : p
    );
    setSavedPlaces(updated);
    persistSavedPlaces(updated);
    showToast('Ubicación actual guardada en el sitio');
  };

  const handleAddCustomPlace = (name) => {
    const newId = `place-${Date.now()}`;
    const coords = userPosition || destination || null;
    const newPlace = {
      id: newId,
      tag: 'custom',
      name,
      label: name,
      lat: coords ? coords.lat : null,
      lng: coords ? coords.lng : null,
    };
    const updated = [...savedPlaces, newPlace];
    setSavedPlaces(updated);
    persistSavedPlaces(updated);
    if (!coords) {
      setPickingPlaceId(newId);
      setMapPickTarget('saved_place');
      setMenuOpen(false);
      setMobileSheetOpen(false);
      showToast(`Toca el mapa para ubicar "${name}"`);
    } else {
      showToast(`Sitio "${name}" guardado`);
    }
  };

  const handleDeletePlace = (placeId) => {
    const updated = savedPlaces.filter((p) => p.id !== placeId);
    setSavedPlaces(updated);
    persistSavedPlaces(updated);
    showToast('Sitio eliminado');
  };

  const handleRecordVisitHere = () => {
    const coords = userPosition || destination || origin || LIMA_CENTER;
    const next = addVisitToTimeline({
      label: coords.label || `Visita (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
      lat: coords.lat,
      lng: coords.lng,
    });
    setTimeline(next);
    showToast('Visita registrada en tu cronología');
  };

  const handleShareLocation = async (shareUrl, copyOnly) => {
    if (!copyOnly && navigator.share) {
      try {
        await navigator.share({
          title: 'Mi ubicación en Radar Perú',
          text: 'Te comparto mi ubicación actual en Radar Perú:',
          url: shareUrl,
        });
        return;
      } catch {
        // Si cancela o no soporta, cae a copiar al portapapeles
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Enlace de ubicación copiado al portapapeles');
    } catch {
      showToast('Copia el enlace manualmente de la caja');
    }
  };

  const handleCreateRadar = async (payload, photoFile) => {
    try {
      const created = await createRadar(payload);
      if (photoFile && created?.id) {
        await uploadRadarPhoto(created.id, photoFile).catch(() => {});
      }
      await loadData();
      showToast('Radar guardado en la base de datos');
    } catch (err) {
      showToast(`No se pudo guardar: ${err.message}`);
    }
  };

  const handleCreateTraffic = async (payload) => {
    try {
      await createTrafficIncident(payload);
      await loadData();
      showToast('Reporte de tráfico publicado en vivo');
    } catch (err) {
      showToast(`No se pudo publicar: ${err.message}`);
    }
  };

  const handleConfirmRadar = async (id) => {
    try {
      await confirmRadar(id);
      await loadData();
      showToast('Confirmación y avistamiento registrados');
    } catch {
      showToast('Backend desconectado: no se pudo confirmar');
    }
  };

  const handleReportRemovedRadar = async (id) => {
    try {
      await reportRemovedRadar(id);
      await loadData();
      showToast('Reporte de cámara retirada registrado');
    } catch {
      showToast('No se pudo reportar el estado');
    }
  };

  const handleUploadRadarPhoto = async (id, file) => {
    try {
      await uploadRadarPhoto(id, file);
      await loadData();
      showToast('Fotografía subida correctamente');
    } catch (err) {
      showToast(`Error al subir foto: ${err.message}`);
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
    <div className={`app-shell ${drivingMode ? 'driving-mode' : ''}`}>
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
            <div className="header-right-actions">
              <span className={`status-pill ${offlineMode ? 'warn' : 'ok'}`}>
                {offlineMode ? 'Modo local' : 'MySQL OK'}
              </span>
              <button
                type="button"
                className={`menu-toggle-btn ${menuOpen ? 'active' : ''}`}
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Abrir menú de sitios, cronología y compartir"
                title="Sitios guardados, cronología y compartir"
              >
                {menuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </header>

          {menuOpen && (
            <UserMenuDropdown
              savedPlaces={savedPlaces}
              timeline={timeline}
              currentCoords={userPosition || origin || LIMA_CENTER}
              gmailAccount={gmailAccount}
              syncing={syncingPlaces}
              onConnectGmail={handleConnectGmail}
              onSyncNow={handleSyncNow}
              onDisconnectGmail={handleDisconnectGmail}
              onOpenPermissions={() => {
                setMenuOpen(false);
                checkAllPermissions().then(setPermStatuses);
                setPermissionsOpen(true);
              }}
              onNavigateToPlace={handleNavigateToSavedPlace}
              onPickPlaceOnMap={(placeId) => {
                setPickingPlaceId(placeId);
                setMapPickTarget('saved_place');
                setMenuOpen(false);
                setMobileSheetOpen(false);
                showToast('Toca el mapa para fijar este sitio');
              }}
              onSavePlaceHere={handleSavePlaceHere}
              onAddCustomPlace={handleAddCustomPlace}
              onDeletePlace={handleDeletePlace}
              onRecordVisitHere={handleRecordVisitHere}
              onClearTimeline={() => {
                setTimeline(clearVisitTimeline());
                showToast('Cronología limpiada');
              }}
              onShareLocation={handleShareLocation}
            />
          )}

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
              <option value="red_light_camera">Cámaras de semáforo</option>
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
              className={`action-btn ${repositionMode ? 'active' : ''}`}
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

            <button
              type="button"
              className={`action-btn ${drivingMode ? 'active' : ''}`}
              onClick={() => {
                drivingDismissedRef.current = false;
                setDrivingMode(true);
                setVoiceAlerts(true);
                setFollowGps(true);
                setAutoRotateGps(true);
                setMenuOpen(false);
                setMobileSheetOpen(false);
                showToast('Modo Conducción activado');
              }}
            >
              <Navigation size={18} />
              <span>Modo conducir</span>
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
          trafficIncidents={visibleTrafficIncidents}
          route={route}
          origin={origin && origin.label !== 'Mi ubicación GPS' ? origin : null}
          destination={destination}
          onConfirmRadar={handleConfirmRadar}
          onReportRemovedRadar={handleReportRemovedRadar}
          onUploadRadarPhoto={handleUploadRadarPhoto}
          onMoveRadar={handleMoveRadar}
          repositionMode={repositionMode}
          bearing={bearing}
          onBearingChange={setBearing}
          onZoomChange={setMapZoom}
          onMapClick={handleMapClick}
          showTrafficLayer={showTrafficLayer}
        />

        <NavigationHud
          gpsActive={gpsActive}
          userPosition={userPosition}
          radarAlert={activeRadarAlert}
          activeSpeedLimit={activeSpeedLimit}
          route={route}
          nextStep={route?.steps?.[activeStepIdx]}
          stepIndex={activeStepIdx}
          totalSteps={route?.steps?.length || 0}
          onPrevStep={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
          onNextStep={() =>
            setActiveStepIdx((i) => Math.min((route?.steps?.length || 1) - 1, i + 1))
          }
        />

        {/* Botones flotantes táctiles para Android / tablet y giro de mapa */}
        <div className="floating-controls">
          <div className="rotate-controls" title="Girar mapa (en celular también con 2 dedos; en PC con Shift + mouse)">
            <button
              type="button"
              className="fab fab-sm"
              onClick={() => {
                setAutoRotateGps(false);
                setBearing((b) => b - 30);
              }}
              aria-label="Girar mapa a la izquierda"
              title="Girar izquierda (-30°)"
            >
              <RotateCcw size={18} />
            </button>
            <button
              type="button"
              className={`fab fab-sm ${autoRotateGps && gpsActive ? 'fab-active' : ''}`}
              onClick={() => {
                if (bearing !== 0) {
                  setBearing(0);
                  showToast('Mapa orientado al Norte');
                } else {
                  setAutoRotateGps((v) => {
                    const next = !v;
                    showToast(next ? 'Auto-giro GPS activado' : 'Auto-giro GPS desactivado');
                    return next;
                  });
                }
              }}
              aria-label="Restablecer Norte / Auto-giro GPS"
              title="Tocar para orientar al Norte (o activar auto-giro GPS)"
            >
              <Compass
                size={20}
                style={{ transform: `rotate(${bearing}deg)`, transition: 'transform 0.2s ease' }}
              />
            </button>
            <button
              type="button"
              className="fab fab-sm"
              onClick={() => {
                setAutoRotateGps(false);
                setBearing((b) => b + 30);
              }}
              aria-label="Girar mapa a la derecha"
              title="Girar derecha (+30°)"
            >
              <RotateCw size={18} />
            </button>
          </div>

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

        {/* Barra inferior de botones grandes para Modo Conducción */}
        {drivingMode && (
          <div className="driving-dock">
            <button
              type="button"
              className={`driving-btn ${voiceAlerts ? 'active' : ''}`}
              onClick={() => setVoiceAlerts((v) => !v)}
            >
              {voiceAlerts ? <Volume2 size={24} /> : <VolumeX size={24} />}
              <span>{voiceAlerts ? 'Voz ON' : 'Voz OFF'}</span>
            </button>

            <button
              type="button"
              className="driving-btn primary"
              onClick={() => {
                if (userPosition) {
                  setReportCoords({ lat: userPosition.lat, lng: userPosition.lng });
                } else {
                  setMapPickTarget('report');
                  showToast('Toca el mapa para reportar');
                }
              }}
            >
              <MapPinPlus size={24} />
              <span>Reportar</span>
            </button>

            <button
              type="button"
              className="driving-btn exit"
              onClick={() => {
                drivingDismissedRef.current = true;
                setDrivingMode(false);
                showToast('Modo Conducción cerrado');
              }}
            >
              <X size={24} />
              <span>Salir</span>
            </button>
          </div>
        )}

        {toast && <div className="toast-banner">{toast}</div>}
      </main>

      {reportCoords && (
        <ReportModal
          coords={reportCoords}
          onClose={() => setReportCoords(null)}
          onSubmitRadar={handleCreateRadar}
          onSubmitTraffic={handleCreateTraffic}
        />
      )}

      <PermissionsModal
        open={permissionsOpen}
        statuses={permStatuses}
        busyKey={permBusyKey}
        onRequestGps={handleRequestGps}
        onRequestCamera={handleRequestCamera}
        onRequestAudio={handleRequestAudio}
        onRequestAll={handleRequestAllPermissions}
        onClose={() => {
          markPermissionsPrompted();
          setPermissionsOpen(false);
        }}
      />
    </div>
  );
}
