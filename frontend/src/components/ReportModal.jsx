import { useState } from 'react';
import { X } from 'lucide-react';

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

export default function ReportModal({ coords, onClose, onSubmit }) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState('speed_camera');
  const [speedLimit, setSpeedLimit] = useState('60');
  const [department, setDepartment] = useState('Lima');
  const [roadName, setRoadName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        type,
        latitude: coords.lat,
        longitude: coords.lng,
        speed_limit_kmh: speedLimit ? Number(speedLimit) : null,
        department,
        road_name: roadName.trim(),
        description: description.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Reportar Radar o Alerta</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <p className="modal-coords">
          Coordenadas: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
        </p>

        <form onSubmit={handleSubmit} className="modal-form">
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
              </select>
            </label>

            <label>
              Límite (km/h)
              <input
                type="number"
                min="10"
                max="130"
                value={speedLimit}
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

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar en MySQL'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
