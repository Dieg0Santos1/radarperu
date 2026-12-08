import { AlertTriangle, Compass, Navigation, OctagonAlert } from 'lucide-react';
import { formatDistance } from '../services/navigation';

const CONTROL_LABELS = {
  speed_camera: '📷 Cámara de velocidad',
  red_light_camera: '🚦 Cámara de semáforo',
  mobile_radar: '📡 Radar móvil',
  police_control: '🚓 Control policial',
  school_zone: '🚸 Zona escolar',
  hazard: '⚠️ Peligro vial',
};

export default function NavigationHud({
  gpsActive,
  userPosition,
  nearestRadar,
  activeSpeedLimit,
  route,
  nextStep,
  stepIndex = 0,
  totalSteps = 0,
  onPrevStep,
  onNextStep,
}) {
  const speedKmh = userPosition?.speedKmh ?? 0;
  const isSpeeding = gpsActive && activeSpeedLimit > 0 && speedKmh > activeSpeedLimit;
  const showControlCard = nearestRadar && nearestRadar.distanceMeters <= 1500;
  const isUrgentControl = nearestRadar && nearestRadar.distanceMeters <= 500;
  const proximityPct = showControlCard
    ? Math.max(8, Math.min(100, Math.round(((1500 - nearestRadar.distanceMeters) / 1500) * 100)))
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
                {CONTROL_LABELS[nearestRadar.type] || 'Punto de control'} a{' '}
                {formatDistance(nearestRadar.distanceMeters)}
              </strong>
              {nearestRadar.speed_limit_kmh && (
                <span className="hud-limit-chip">Máx {nearestRadar.speed_limit_kmh} km/h</span>
              )}
            </div>
            <span>{nearestRadar.title}</span>
            <div className="proximity-bar">
              <div className="proximity-fill" style={{ width: `${proximityPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Indicaciones de ruta */}
      {route && (
        <div className="hud-route-bar">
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

          <div className="hud-right-col">
            <div className="hud-metrics">
              <span>{route.distanceKm} km</span>
              <span>•</span>
              <span>{route.durationMin} min</span>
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
