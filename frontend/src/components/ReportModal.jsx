import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { fetchRoadSpeedLimit, haversineMeters } from '../services/navigation';

const DEPARTMENTS = [
  'Lima',
  'Callao',
  'Arequipa',
  'La Libertad',
  'Cusco',
  'Piura',
  'Lambayeque',
  'Junín',
  'Áncash',
  'Ica',
];

export default function ReportModal({
  coords, onClose, onSubmitRadar, onSubmitTraffic, speedCorrections, onSaveSpeedCorrection,
}) {
  const [mode, setMode] = useState('traffic');
  const [selectedRoad, setSelectedRoad] = useState(null);
  const [roadError, setRoadError] = useState('');
  const [correctedLimit, setCorrectedLimit] = useState(null);
  const [school, setSchool] = useState(false);

  useEffect(() => {
    if (mode !== 'limit') return;
    const controller = new AbortController();
    setSelectedRoad(null);
    setRoadError('');
    fetchRoadSpeedLimit(coords.lat, coords.lng, controller.signal)
      .then((road) => {
        if (controller.signal.aborted) return;
        if (!road?.wayId) {
          setRoadError('No se pudo identificar el tramo. Vuelve a intentarlo marcando la vía en el mapa.');
          return;
        }
        setSelectedRoad(road);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRoadError('No se pudo consultar la vía. Inténtalo de nuevo.');
      });
    return () => controller.abort();
  }, [mode, coords]);

  const existingCorrection = selectedRoad && speedCorrections.find((item) =>
    item.wayId === selectedRoad.wayId && item.school === school &&
    (!school || haversineMeters(coords.lat, coords.lng, item.lat, item.lng) <= 80)
  );

  // Campos de radar/control
  const [title, setTitle] = useState('');
  const [type, setType] = useState('speed_camera');
  const [speedLimit, setSpeedLimit] = useState('60');
  const [department, setDepartment] = useState('Lima');

  // Campos de tráfico comunitario
  const [category, setCategory] = useState('accident');
  const [severity, setSeverity] = useState('high');

  // Compartidos
  const [roadName, setRoadName] = useState('');
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (mode === 'limit') {
        if (!selectedRoad) return;
        onSaveSpeedCorrection({
          wayId: selectedRoad.wayId,
          speedLimit: school ? 30 : Number(correctedLimit ?? existingCorrection?.speedLimit),
          school,
          lat: coords.lat,
          lng: coords.lng,
        }, existingCorrection);
      } else if (mode === 'radar') {
        if (!title.trim()) return;
        await onSubmitRadar(
          {
            title: title.trim(),
            type,
            latitude: coords.lat,
            longitude: coords.lng,
            speed_limit_kmh: type === 'school_zone' ? 30 : (speedLimit ? Number(speedLimit) : null),
            department,
            road_name: roadName.trim(),
            description: description.trim(),
          },
          photoFile
        );
      } else {
        await onSubmitTraffic({
          category,
          severity,
          latitude: coords.lat,
          longitude: coords.lng,
          road_name: roadName.trim(),
          description: description.trim() || `Reporte comunitario: ${category}`,
        });
      }
      onClose();
    } catch (error) {
      if (mode !== 'limit') throw error;
      setRoadError('No se pudo guardar la corrección en este dispositivo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Reportar en Radar Perú</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={mode === 'traffic' ? 'active' : ''}
            onClick={() => setMode('traffic')}
          >
            🚦 Tráfico en vivo
          </button>
          <button
            type="button"
            className={mode === 'radar' ? 'active' : ''}
            onClick={() => setMode('radar')}
          >
            📷 Radar / Control
          </button>
          <button type="button" className={mode === 'limit' ? 'active' : ''} onClick={() => setMode('limit')}>
            Corregir límite
          </button>
        </div>

        <p className="modal-coords">
          Ubicación: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
        </p>

        <form onSubmit={handleSubmit} className="modal-form">
          {mode === 'limit' ? (
            <>
              {roadError && <p role="alert" className="error-text">{roadError}</p>}
              {!roadError && !selectedRoad && <p>Identificando el tramo…</p>}
              {selectedRoad && (
                <>
                  <p>Tramo: <strong>{selectedRoad.roadName || 'Vía sin nombre'}</strong></p>
                  <label>
                    Tipo de corrección
                    <select value={school ? 'school' : 'road'} onChange={(e) => {
                      setSchool(e.target.value === 'school');
                      setCorrectedLimit(null);
                    }}>
                      <option value="road">Límite señalizado del tramo</option>
                      <option value="school">Zona escolar (30 km/h)</option>
                    </select>
                  </label>
                  {!school && (
                    <label>
                      Límite señalizado (km/h)
                      <input type="number" required min="10" max="130"
                        value={correctedLimit ?? existingCorrection?.speedLimit ?? ''}
                        onChange={(e) => setCorrectedLimit(e.target.value)} />
                    </label>
                  )}
                  <p>{school ? 'Se aplica cerca del punto marcado, sobre esta vía.' : 'Se aplica a este tramo del mapa.'} Se guarda en este dispositivo.</p>
                  {existingCorrection && (
                    <button type="button" className="btn-secondary" onClick={() => {
                      try {
                        onSaveSpeedCorrection(null, existingCorrection);
                        onClose();
                      } catch {
                        setRoadError('No se pudo retirar la corrección.');
                      }
                    }}>Quitar corrección</button>
                  )}
                </>
              )}
            </>
          ) : mode === 'traffic' ? (
            <>
              <div className="form-row">
                <label>
                  Incidente comunitario
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="accident">💥 Accidente</option>
                    <option value="broken_vehicle">🔧 Vehículo averiado</option>
                    <option value="congestion">🚗 Congestión</option>
                    <option value="construction">🚧 Obras en las pistas</option>
                    <option value="road_closed">⛔ Calle cerrada</option>
                    <option value="detour">↪️ Desvío temporal</option>
                  </select>
                </label>

                <label>
                  Nivel / Impacto
                  <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
                    <option value="low">Leve</option>
                    <option value="moderate">Moderado</option>
                    <option value="high">Alto</option>
                    <option value="critical">Crítico (vía bloqueada)</option>
                  </select>
                </label>
              </div>

              <label>
                Avenida / Calle
                <input
                  type="text"
                  placeholder="Ej. Av. Javier Prado altura Navarrete"
                  value={roadName}
                  onChange={(e) => setRoadName(e.target.value)}
                />
              </label>

              <label>
                Descripción breve
                <textarea
                  rows={2}
                  required
                  placeholder="Ej. Choque en carril derecho, tráfico lento..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Título / Referencia
                <input
                  type="text"
                  required
                  placeholder="Ej. Cámara Av. Javier Prado Oeste"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>

              <div className="form-row">
                <label>
                  Tipo
                  <select value={type} onChange={(e) => setType(e.target.value)}>
                    <option value="speed_camera">Cámara de velocidad</option>
                    <option value="red_light_camera">Cámara de semáforo</option>
                    <option value="mobile_radar">Radar móvil</option>
                    <option value="police_control">Control policial</option>
                    <option value="school_zone">Zona escolar</option>
                    <option value="hazard">Peligro / Curva / Neblina</option>
                    <option value="toll_booth">💰 Peaje</option>
                  </select>
                </label>

                <label>
                  Límite (km/h)
                  <input
                    type="number"
                    min="10"
                    max="130"
                    value={type === 'school_zone' ? '30' : speedLimit}
                    disabled={type === 'school_zone'}
                    onChange={(e) => setSpeedLimit(e.target.value)}
                  />
                </label>
              </div>

              <div className="form-row">
                <label>
                  Departamento
                  <select value={department} onChange={(e) => setDepartment(e.target.value)}>
                    {DEPARTMENTS.map((dep) => (
                      <option key={dep} value={dep}>
                        {dep}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Vía / Avenida
                  <input
                    type="text"
                    placeholder="Ej. Panamericana Sur"
                    value={roadName}
                    onChange={(e) => setRoadName(e.target.value)}
                  />
                </label>
              </div>

              <label>
                Detalles (opcional)
                <textarea
                  rows={2}
                  placeholder="Sentido de la vía, horario habitual..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>

              <label>
                Fotografía (opcional, JPG/PNG/WEBP)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                />
              </label>
            </>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={saving || (mode === 'limit' && !selectedRoad)}>
              {mode === 'limit' ? 'Guardar corrección' : saving ? 'Publicando...' : 'Publicar en vivo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
