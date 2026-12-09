import { useState } from 'react';
import {
  Briefcase,
  Cloud,
  Clock,
  Copy,
  Home,
  LogOut,
  Mail,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';

function PlaceIcon({ tag }) {
  if (tag === 'home') return <Home size={16} />;
  if (tag === 'work') return <Briefcase size={16} />;
  return <Star size={16} />;
}

function formatVisitDate(iso) {
  try {
    return new Intl.DateTimeFormat('es-PE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function UserMenuDropdown({
  savedPlaces,
  timeline,
  currentCoords,
  gmailAccount,
  syncing = false,
  onConnectGmail,
  onSyncNow,
  onDisconnectGmail,
  onOpenPermissions,
  onNavigateToPlace,
  onPickPlaceOnMap,
  onSavePlaceHere,
  onAddCustomPlace,
  onDeletePlace,
  onRecordVisitHere,
  onClearTimeline,
  onShareLocation,
}) {
  const [activeTab, setActiveTab] = useState('places'); // 'places' | 'timeline' | 'share'
  const [newPlaceName, setNewPlaceName] = useState('');
  const [emailInput, setEmailInput] = useState('');

  const shareUrl = currentCoords
    ? `${window.location.origin}/?lat=${Number(currentCoords.lat).toFixed(6)}&lng=${Number(currentCoords.lng).toFixed(6)}`
    : window.location.origin;

  const handleCreateCustom = (e) => {
    e.preventDefault();
    if (!newPlaceName.trim()) return;
    onAddCustomPlace(newPlaceName.trim());
    setNewPlaceName('');
  };

  const handleConnectEmail = (e) => {
    e.preventDefault();
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned) return;
    onConnectGmail?.(cleaned);
    setEmailInput('');
  };

  return (
    <div className="dropdown-menu-card">
      {/* Sincronización con correo Gmail */}
      <div className="gmail-sync-box">
        {gmailAccount?.email ? (
          <div className="gmail-connected-row">
            <div className="gmail-user-meta">
              <Cloud size={15} className="gmail-cloud-ok" />
              <div>
                <strong>{gmailAccount.email}</strong>
                <span>
                  {syncing
                    ? 'Sincronizando...'
                    : gmailAccount.lastSyncedAt
                      ? `Sincronizado ${formatVisitDate(gmailAccount.lastSyncedAt)}`
                      : 'Sincronización activa (PC, celu y tablet)'}
                </span>
              </div>
            </div>
            <div className="gmail-actions">
              <button
                type="button"
                className="mini-icon-btn"
                onClick={onSyncNow}
                disabled={syncing}
                title="Sincronizar ahora"
              >
                <RefreshCw size={14} className={syncing ? 'spin' : ''} />
              </button>
              <button
                type="button"
                className="mini-icon-btn danger"
                onClick={onDisconnectGmail}
                title="Desvincular correo"
              >
                <LogOut size={14} />
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConnectEmail} className="gmail-connect-form">
            <div className="gmail-connect-title">
              <Mail size={14} />
              <span>Sincroniza Casa y Trabajo con tu Gmail</span>
            </div>
            <div className="gmail-input-row">
              <input
                type="email"
                required
                placeholder="tucorreo@gmail.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
              />
              <button type="submit" disabled={syncing}>
                {syncing ? '...' : 'Conectar'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="dropdown-tabs">
        <button
          type="button"
          className={activeTab === 'places' ? 'active' : ''}
          onClick={() => setActiveTab('places')}
        >
          <Home size={14} />
          <span>Mis sitios</span>
        </button>
        <button
          type="button"
          className={activeTab === 'timeline' ? 'active' : ''}
          onClick={() => setActiveTab('timeline')}
        >
          <Clock size={14} />
          <span>Cronología</span>
        </button>
        <button
          type="button"
          className={activeTab === 'share' ? 'active' : ''}
          onClick={() => setActiveTab('share')}
        >
          <Share2 size={14} />
          <span>Compartir</span>
        </button>
      </div>

      {/* Pestaña 1: Sitios guardados (Casa, Trabajo, Favoritos) */}
      {activeTab === 'places' && (
        <div className="dropdown-body">
          <div className="places-list">
            {savedPlaces.map((place) => {
              const hasCoords = place.lat !== null && place.lng !== null;
              return (
                <div key={place.id} className="place-row">
                  <button
                    type="button"
                    className="place-main-btn"
                    onClick={() => {
                      if (hasCoords) {
                        onNavigateToPlace(place);
                      } else {
                        onPickPlaceOnMap(place.id);
                      }
                    }}
                  >
                    <span className="place-icon">
                      <PlaceIcon tag={place.tag} />
                    </span>
                    <div className="place-info">
                      <strong>{place.name}</strong>
                      <span>
                        {hasCoords
                          ? `${Number(place.lat).toFixed(4)}, ${Number(place.lng).toFixed(4)}`
                          : 'Toca para fijar en el mapa'}
                      </span>
                    </div>
                  </button>

                  <div className="place-actions">
                    <button
                      type="button"
                      className="mini-icon-btn"
                      onClick={() => onSavePlaceHere(place.id)}
                      title="Guardar mi ubicación actual aquí"
                    >
                      <MapPin size={14} />
                    </button>
                    <button
                      type="button"
                      className="mini-icon-btn"
                      onClick={() => onPickPlaceOnMap(place.id)}
                      title="Elegir punto en el mapa"
                    >
                      <Navigation size={14} />
                    </button>
                    {place.tag === 'custom' && (
                      <button
                        type="button"
                        className="mini-icon-btn danger"
                        onClick={() => onDeletePlace(place.id)}
                        title="Eliminar sitio"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleCreateCustom} className="add-place-form">
            <input
              type="text"
              placeholder="Nuevo sitio (ej. Gimnasio, U)..."
              value={newPlaceName}
              onChange={(e) => setNewPlaceName(e.target.value)}
            />
            <button type="submit" title="Agregar y ubicar">
              <Plus size={16} />
            </button>
          </form>
        </div>
      )}

      {/* Pestaña 2: Cronología de lugares visitados */}
      {activeTab === 'timeline' && (
        <div className="dropdown-body">
          <div className="timeline-toolbar">
            <button type="button" className="mini-btn" onClick={onRecordVisitHere}>
              <MapPin size={13} />
              <span>Registrar visita aquí</span>
            </button>
            {timeline.length > 0 && (
              <button type="button" className="mini-btn" onClick={onClearTimeline}>
                <Trash2 size={13} />
                <span>Limpiar</span>
              </button>
            )}
          </div>

          {timeline.length === 0 ? (
            <p className="empty-hint">
              Aún no hay visitas registradas. Cada ruta que traces o visita que marques aparecerá aquí.
            </p>
          ) : (
            <div className="timeline-list">
              {timeline.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="timeline-item"
                  onClick={() =>
                    onNavigateToPlace({
                      name: item.label,
                      label: item.label,
                      lat: item.lat,
                      lng: item.lng,
                    })
                  }
                >
                  <Clock size={14} />
                  <div>
                    <strong>{item.label}</strong>
                    <span>{formatVisitDate(item.visitedAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pestaña 3: Compartir ubicación */}
      {activeTab === 'share' && (
        <div className="dropdown-body">
          <p className="share-coords-info">
            Ubicación actual:{' '}
            <strong>
              {currentCoords
                ? `${Number(currentCoords.lat).toFixed(5)}, ${Number(currentCoords.lng).toFixed(5)}`
                : 'Lima (activa GPS para mayor precisión)'}
            </strong>
          </p>

          <div className="share-url-box">
            <input type="text" readOnly value={shareUrl} />
            <button
              type="button"
              onClick={() => onShareLocation(shareUrl, true)}
              title="Copiar enlace"
            >
              <Copy size={15} />
            </button>
          </div>

          <button
            type="button"
            className="btn-share-primary"
            onClick={() => onShareLocation(shareUrl, false)}
          >
            <Share2 size={16} />
            <span>Compartir por WhatsApp / App</span>
          </button>
        </div>
      )}

      {/* Acceso rápido a permisos de Cámara, GPS y Audio */}
      {onOpenPermissions && (
        <div className="dropdown-footer-perms">
          <button type="button" className="btn-perms-trigger" onClick={onOpenPermissions}>
            <ShieldCheck size={15} />
            <span>Permisos: GPS, Cámara y Audio</span>
          </button>
        </div>
      )}
    </div>
  );
}
