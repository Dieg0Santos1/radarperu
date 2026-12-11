import { useEffect, useState } from 'react';
import { AlertTriangle, Compass, Navigation, OctagonAlert } from 'lucide-react';
import { formatDistance, formatDuration } from '../services/navigation';
import { VOICE_STARTED_EVENT } from '../services/voice';

const CONTROL_LABELS = {
  speed_camera: '📷 Cámara de velocidad',
  red_light_camera: '🚦 Cámara de semáforo',
  mobile_radar: '📡 Radar móvil',
  police_control: '🚓 Control policial',
  school_zone: '🚸 Zona escolar',
  hazard: '⚠️ Peligro vial',
  toll_booth: '💰 Peaje',
};

const TRAFFIC_ALERT_LABELS = {
  road_closed: '⛔ Vía cerrada',
  accident: '💥 Accidente en la vía',
  construction: '🚧 Obras en la pista',
  detour: '↪️ Desvío en la ruta',
  broken_vehicle: '🔧 Vehículo averiado',
  congestion: '🚗 Congestión vehicular',
  weather: '🌧️ Clima adverso',
};

export default function NavigationHud({
  gpsActive,
  userPosition,
  radarAlert,
  trafficAlert,
  activeSpeedLimit,
  route,
  tripActive = false,
  onGetDirections,
  calculatingDirections,
  directionsError,
  onStartTrip,
  onStopTrip,
  nextStep,
  stepIndex = 0,
  totalSteps = 0,
  onPrevStep,
  onNextStep,
}) {
  const [spokenMessage, setSpokenMessage] = useState('');

  useEffect(() => {
    let hideTimer;
    function showSpokenMessage(event) {
      clearTimeout(hideTimer);
      setSpokenMessage(event.detail);
      hideTimer = setTimeout(() => setSpokenMessage(''), 10_000);
    }

    window.addEventListener(VOICE_STARTED_EVENT, showSpokenMessage);
    return () => {
      window.removeEventListener(VOICE_STARTED_EVENT, showSpokenMessage);
      clearTimeout(hideTimer);
    };
  }, []);

  const speedKmh = userPosition?.speedKmh ?? 0;
  const isSpeeding = gpsActive && activeSpeedLimit > 0 && speedKmh > activeSpeedLimit;
  const showControlCard = Boolean(radarAlert);
  const isUrgentControl = Boolean(radarAlert && radarAlert.distanceMeters <= 300);
  const proximityPct = radarAlert
    ? Math.max(8, Math.min(100, Math.round(((300 - radarAlert.distanceMeters) / 300) * 100)))
    : 0;

  return (
    <div className="hud-container">
      {/* Aviso cuando superas el límite permitido */}
      {isSpeeding && (
        <div className="hud-speeding-alert" role="alert">
          <OctagonAlert size={22} />
          <div>
            <strong>¡Exceso de velocidad! ({speedKmh} km/h)</strong>
            <span>Reduce la velocidad al límite permitido de {activeSpeedLimit} km/h</span>
          </div>
        </div>
      )}

      {/* Alerta inteligente de cámara de velocidad / semáforo / punto de control */}
      {showControlCard && (
        <div className={`hud-alert ${isUrgentControl ? 'urgent' : 'upcoming'}`} role="alert">
          <AlertTriangle size={22} />
          <div className="hud-alert-body">
            <div className="hud-alert-top">
              <strong>
                {CONTROL_LABELS[radarAlert.type] || 'Punto de control'} a{' '}
                {formatDistance(radarAlert.distanceMeters)}
              </strong>
              {radarAlert.speed_limit_kmh && (
                <span className="hud-limit-chip">Máx {radarAlert.speed_limit_kmh} km/h</span>
              )}
            </div>
            <span>{radarAlert.title}</span>
            <div className="proximity-bar">
              <div className="proximity-fill" style={{ width: `${proximityPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Alerta de incidente de tráfico / vía cerrada sobre la ruta marcada */}
      {trafficAlert && (
        <div className="hud-alert upcoming" role="alert">
          <AlertTriangle size={22} />
          <div className="hud-alert-body">
            <div className="hud-alert-top">
              <strong>
                {TRAFFIC_ALERT_LABELS[trafficAlert.category] || '⚠️ Altercado en la ruta'} a{' '}
                {formatDistance(trafficAlert.distanceMeters)}
              </strong>
            </div>
            <span>{trafficAlert.description || trafficAlert.road_name || 'Precaución en tu ruta'}</span>
          </div>
        </div>
      )}

      {spokenMessage && (
        <div className="hud-route-bar">
          <div className="hud-instruction">{spokenMessage}</div>
        </div>
      )}

      {/* Indicaciones de ruta */}
      {route && (
        <div className="hud-route-bar">
          {!tripActive && !spokenMessage && (
            <div className="hud-instruction">
              <Navigation size={18} />
              <div>
                <span>{nextStep?.instruction || 'Sigue la ruta trazada'}</span>
                {nextStep?.distanceMeters > 0 && (
                  <small className="hud-step-dist">
                    En {formatDistance(nextStep.distanceMeters)}
                  </small>
                )}
              </div>
            </div>
          )}

          <div className="hud-right-col">
            <div className="hud-metrics">
              <span>{route.distanceKm} km</span>
              <span>•</span>
              <span>{formatDuration(route.durationMin)}</span>
              {route.etaText && (
                <>
                  <span>•</span>
                  <span>Llegas {route.etaText}</span>
                </>
              )}
            </div>

            {totalSteps > 1 && (
              <div className="hud-step-nav">
                <button
                  type="button"
                  onClick={onPrevStep}
                  disabled={stepIndex <= 0}
                  aria-label="Indicación anterior"
                >
                  ‹
                </button>
                <span>
                  {stepIndex + 1}/{totalSteps}
                </span>
                <button
                  type="button"
                  onClick={onNextStep}
                  disabled={stepIndex >= totalSteps - 1}
                  aria-label="Siguiente indicación"
                >
                  ›
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {onGetDirections && (
        <div className="hud-trip-cta">
          <button type="button" className="btn-hud-start-trip" onClick={onGetDirections} disabled={calculatingDirections}>
            <Navigation size={16} />
            <span>{calculatingDirections ? 'Calculando…' : 'Cómo llegar'}</span>
          </button>
          {directionsError && <p role="alert" className="hud-route-bar">{directionsError}</p>}
        </div>
      )}

      {route && (onStartTrip || onStopTrip) && (
        <div className="hud-trip-cta">
          {!tripActive ? (
            <button type="button" className="btn-hud-start-trip" onClick={onStartTrip}>
              <Navigation size={16} />
              <span>Iniciar viaje</span>
            </button>
          ) : (
            <button type="button" className="btn-hud-stop-trip" onClick={onStopTrip}>
              <span>Viaje en curso • Pausar</span>
            </button>
          )}
        </div>
      )}

      {/* Velocímetro GPS + Señal de límite de velocidad de la vía */}
      <div className="hud-speed-cluster">
        {activeSpeedLimit > 0 && (
          <div className="speed-limit-sign" title="Límite máximo permitido en esta vía">
            <span className="sign-num">{activeSpeedLimit}</span>
            <span className="sign-label">MÁX</span>
          </div>
        )}

        <div className={`hud-speedometer ${gpsActive ? 'active' : ''} ${isSpeeding ? 'speeding' : ''}`}>
          <div className="speed-value">{speedKmh}</div>
          <div className="speed-unit">km/h</div>
          <div className="gps-badge">
            <Compass size={12} />
            <span>{gpsActive ? 'GPS activo' : 'GPS en espera'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
