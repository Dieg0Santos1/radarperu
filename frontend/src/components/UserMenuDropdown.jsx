import { useState } from 'react';
import {
  Briefcase,
  Clock,
  Copy,
  Home,
  MapPin,
  Navigation,
  Plus,
  Share2,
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

  const shareUrl = currentCoords
    ? `${window.location.origin}/?lat=${Number(currentCoords.lat).toFixed(6)}&lng=${Number(currentCoords.lng).toFixed(6)}`
    : window.location.origin;

  const handleCreateCustom = (e) => {
    e.preventDefault();
    if (!newPlaceName.trim()) return;
    onAddCustomPlace(newPlaceName.trim());
    setNewPlaceName('');
  };

  return (
    <div className="dropdown-menu-card">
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
    </div>
  );
}
