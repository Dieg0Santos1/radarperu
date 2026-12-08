import { AlertTriangle, Compass, Navigation } from 'lucide-react';

export default function NavigationHud({
  gpsActive,
  userPosition,
  nearestRadar,
  route,
  nextStep,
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
            <span>{nextStep?.instruction || 'Sigue la ruta trazada'}</span>
          </div>
          <div className="hud-metrics">
            <span>{route.distanceKm} km</span>
            <span>•</span>
            <span>{route.durationMin} min</span>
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
