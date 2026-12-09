import { Camera, CheckCircle2, LocateFixed, Mic, ShieldCheck, X } from 'lucide-react';

const STATUS_TEXT = {
  granted: 'Concedido',
  denied: 'Bloqueado',
  prompt: 'Pendiente',
  unsupported: 'No disponible',
};

export default function PermissionsModal({
  open,
  statuses,
  busyKey,
  onRequestGps,
  onRequestCamera,
  onRequestAudio,
  onRequestAll,
  onClose,
}) {
  if (!open) return null;

  const items = [
    {
      key: 'gps',
      title: 'Ubicación GPS',
      desc: 'Para detectar radares a 300 m, límite de velocidad real y navegación en tiempo real.',
      icon: LocateFixed,
      state: statuses.gps,
      onRequest: onRequestGps,
    },
    {
      key: 'camera',
      title: 'Cámara',
      desc: 'Para tomar fotos de radares, cámaras fijas, operativos o incidentes en la vía.',
      icon: Camera,
      state: statuses.camera,
      onRequest: onRequestCamera,
    },
    {
      key: 'audio',
      title: 'Audio y Micrófono',
      desc: 'Para alertas de voz en ruta y reportes rápidos manos libres.',
      icon: Mic,
      state: statuses.audio,
      onRequest: onRequestAudio,
    },
  ];

  const allGranted =
    statuses.gps === 'granted' &&
    statuses.camera === 'granted' &&
    statuses.audio === 'granted';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Permisos de Radar Perú">
      <div className="modal-card permissions-modal-card">
        <div className="modal-header">
          <div className="perms-modal-title">
            <ShieldCheck size={20} />
            <h3>Permisos para mejorar Radar Perú</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <p className="perms-intro">
          Activa estos permisos en tu celular, tablet o PC para recibir alertas precisas y aportar fotos o reportes viales:
        </p>

        <div className="perms-list">
          {items.map((item) => {
            const Icon = item.icon;
            const isGranted = item.state === 'granted';
            const isBusy = busyKey === item.key || busyKey === 'all';
            return (
              <div key={item.key} className={`perm-item ${item.state}`}>
                <div className="perm-icon-wrap">
                  <Icon size={20} />
                </div>
                <div className="perm-info">
                  <div className="perm-title-row">
                    <strong>{item.title}</strong>
                    <span className={`perm-badge ${item.state}`}>
                      {isGranted && <CheckCircle2 size={12} />}
                      {STATUS_TEXT[item.state] || 'Pendiente'}
                    </span>
                  </div>
                  <p>{item.desc}</p>
                </div>
                {!isGranted && item.state !== 'unsupported' && (
                  <button
                    type="button"
                    className="btn-perm-enable"
                    onClick={item.onRequest}
                    disabled={isBusy}
                  >
                    {isBusy ? '...' : 'Activar'}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="modal-actions perms-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {allGranted ? 'Listo' : 'Ahora no'}
          </button>
          {!allGranted && (
            <button
              type="button"
              className="btn-primary"
              onClick={onRequestAll}
              disabled={Boolean(busyKey)}
            >
              {busyKey === 'all' ? 'Solicitando...' : 'Permitir todo'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
