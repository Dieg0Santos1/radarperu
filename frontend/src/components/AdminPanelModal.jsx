import { useState } from 'react';
import {
  Activity,
  Laptop,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { fetchAdminOverview } from '../services/api';

const PERM_LABEL = {
  granted: 'Sí',
  denied: 'No',
  prompt: 'Pend.',
  unsupported: 'N/D',
};

function DeviceIcon({ type }) {
  if (type === 'mobile') return <Smartphone size={15} />;
  if (type === 'tablet') return <Tablet size={15} />;
  return <Laptop size={15} />;
}

function formatAgo(secondsAgo) {
  const s = Number(secondsAgo ?? 0);
  if (s < 60) return `Hace ${Math.max(1, s)}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `Hace ${m} min`;
  const h = Math.floor(m / 60);
  return `Hace ${h} h`;
}

export default function AdminPanelModal({ open, onClose }) {
  const [pin, setPin] = useState('');
  const [unlockedPin, setUnlockedPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('devices'); // 'devices' | 'users'

  if (!open) return null;

  const loadOverview = async (pinToUse) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminOverview(pinToUse);
      setData(res);
      setUnlockedPin(pinToUse);
    } catch (err) {
      setError(err.message || 'No se pudo cargar el Panel Admin');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e) => {
    e.preventDefault();
    if (!pin.trim()) return;
    loadOverview(pin.trim());
  };

  const summary = data?.summary || {};
  const devices = data?.devices || [];
  const users = data?.users || [];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Panel Admin Radar Perú">
      <div className="modal-card admin-modal-card">
        <div className="modal-header">
          <div className="perms-modal-title">
            <ShieldCheck size={20} />
            <h3>Panel Admin — Radar Perú</h3>
          </div>
          <div className="admin-header-actions">
            {unlockedPin && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => loadOverview(unlockedPin)}
                disabled={loading}
                title="Actualizar datos"
              >
                <RefreshCw size={17} className={loading ? 'spin' : ''} />
              </button>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
              <X size={18} />
            </button>
          </div>
        </div>

        {!data ? (
          <form onSubmit={handleLogin} className="admin-login-form">
            <p className="perms-intro">
              Ingresa el PIN de administrador (`ADMIN_PIN` en <code>backend/.env</code>) para ver los celulares activos, correos Gmail y permisos.
            </p>
            <div className="admin-pin-row">
              <Lock size={16} />
              <input
                type="password"
                placeholder="PIN de administrador"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoFocus
              />
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Verificando...' : 'Entrar'}
              </button>
            </div>
            {error && <p className="error-text">{error}</p>}
          </form>
        ) : (
          <div className="admin-dashboard">
            <div className="admin-kpi-grid">
              <div className="admin-kpi">
                <Activity size={16} />
                <strong>{summary.active_devices ?? 0}</strong>
                <span>Activos ahora ({summary.active_mobiles ?? 0} cél.)</span>
              </div>
              <div className="admin-kpi">
                <Mail size={16} />
                <strong>{summary.connected_emails ?? 0}</strong>
                <span>Correos Gmail</span>
              </div>
              <div className="admin-kpi">
                <Smartphone size={16} />
                <strong>{summary.total_devices ?? 0}</strong>
                <span>Dispositivos totales</span>
              </div>
              <div className="admin-kpi">
                <ShieldCheck size={16} />
                <strong>
                  {summary.perm_gps_granted ?? 0}/{summary.perm_camera_granted ?? 0}/{summary.perm_audio_granted ?? 0}
                </strong>
                <span>Perm. GPS/Cám/Aud</span>
              </div>
            </div>

            <div className="admin-tabs">
              <button
                type="button"
                className={tab === 'devices' ? 'active' : ''}
                onClick={() => setTab('devices')}
              >
                Celulares y Dispositivos ({devices.length})
              </button>
              <button
                type="button"
                className={tab === 'users' ? 'active' : ''}
                onClick={() => setTab('users')}
              >
                Cuentas Gmail ({users.length})
              </button>
            </div>

            {tab === 'devices' && (
              <div className="admin-list">
                {devices.length === 0 ? (
                  <p className="empty-hint">Aún no hay telemetría registrada.</p>
                ) : (
                  devices.map((dev) => (
                    <div key={dev.device_id} className={`admin-item ${dev.is_online ? 'online' : ''}`}>
                      <div className="admin-item-top">
                        <span className="admin-dev-title">
                          <DeviceIcon type={dev.device_type} />
                          <strong>{dev.email || 'Sin correo vinculado'}</strong>
                        </span>
                        <span className={`admin-status-dot ${dev.is_online ? 'online' : 'offline'}`}>
                          {dev.is_online ? 'En línea' : formatAgo(dev.seconds_ago)}
                        </span>
                      </div>
                      <div className="admin-item-meta">
                        <span>
                          GPS: <b>{PERM_LABEL[dev.perm_gps] || dev.perm_gps}</b> • Cám:{' '}
                          <b>{PERM_LABEL[dev.perm_camera] || dev.perm_camera}</b> • Audio:{' '}
                          <b>{PERM_LABEL[dev.perm_audio] || dev.perm_audio}</b>
                        </span>
                        {dev.latitude && dev.longitude && (
                          <span>
                            📍 {Number(dev.latitude).toFixed(4)}, {Number(dev.longitude).toFixed(4)} ({dev.speed_kmh ?? 0} km/h)
                          </span>
                        )}
                        <span className="admin-ua">
                          {dev.device_type.toUpperCase()} {dev.platform ? `• ${dev.platform}` : ''}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'users' && (
              <div className="admin-list">
                {users.length === 0 ? (
                  <p className="empty-hint">Aún no hay correos Gmail sincronizados.</p>
                ) : (
                  users.map((u) => (
                    <div key={u.email} className="admin-item">
                      <div className="admin-item-top">
                        <span className="admin-dev-title">
                          <Mail size={14} />
                          <strong>{u.email}</strong>
                        </span>
                        <span className="admin-status-dot online">
                          {u.saved_places_count} sitios
                        </span>
                      </div>
                      <div className="admin-item-meta">
                        <span>Última sincronización: {u.updated_at}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
