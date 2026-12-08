import { AlertTriangle, ChevronLeft, ChevronRight, Compass, Navigation } from 'lucide-react';
import { formatDistance } from '../services/navigation';

export default function NavigationHud({
  gpsActive,
  userPosition,
  nearestRadar,
  route,
  nextStep,
  stepIndex = 0,
  totalSteps = 0,
  onPrevStep,
  onNextStep,
}) {
  const showRadarWarning = nearestRadar && nearestRadar.distanceMeters <= 700;
  const speedKmh = userPosition?.speedKmh ?? 0;

  return (
    <div className="hud-container">
      {/* Alerta de proximidad a radar */}
      {showRadarWarning && (
        <div className="hud-alert" role="alert">
          <AlertTriangle size={22} />
          <div>
            <strong>Radar a {nearestRadar.distanceMeters} m</strong>
            <span>
              {nearestRadar.title}
              {nearestRadar.speed_limit_kmh ? ` • Máx ${nearestRadar.speed_limit_kmh} km/h` : ''}
            </span>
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
                  <ChevronLeft size={16} />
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
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Velocímetro GPS */}
      <div className={`hud-speedometer ${gpsActive ? 'active' : ''}`}>
        <div className="speed-value">{speedKmh}</div>
        <div className="speed-unit">km/h</div>
        <div className="gps-badge">
          <Compass size={12} />
          <span>{gpsActive ? 'GPS activo' : 'GPS en espera'}</span>
        </div>
      </div>
    </div>
  );
}
