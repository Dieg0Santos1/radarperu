-- ============================================================================
-- Radar Perú - Datos iniciales de prueba (Lima, Arequipa, Trujillo, Cusco)
-- ============================================================================

USE radar_peru;

INSERT INTO users (name, email, password_hash, role) VALUES
  ('Admin Radar Perú', 'admin@radarperu.pe', '$2y$10$examplehashplaceholder00000000000000000000000000000', 'admin'),
  ('Conductor Lima', 'conductor@radarperu.pe', '$2y$10$examplehashplaceholder00000000000000000000000000000', 'driver');

INSERT INTO radars (title, type, latitude, longitude, speed_limit_kmh, direction_deg, department, road_name, description, status, confirmations, reported_by) VALUES
  ('Cámara Vía Expresa - Javier Prado', 'speed_camera', -12.0908200, -77.0226400, 80, 180, 'Lima', 'Vía Expresa Paseo de la República', 'Control electrónico de velocidad sentido sur.', 'active', 42, 1),
  ('Radar Costa Verde - Magdalena', 'speed_camera', -12.0972500, -77.0715200, 60, 290, 'Lima', 'Circuito de Playas Costa Verde', 'Cámara fija en tramo recto hacia San Miguel.', 'active', 31, 1),
  ('Control Móvil Panamericana Sur Km 18', 'mobile_radar', -12.1934500, -76.9681200, 100, 165, 'Lima', 'Carretera Panamericana Sur', 'Operativo frecuente de cinemómetro móvil.', 'active', 19, 2),
  ('Zona Escolar Av. Arequipa cdra. 24', 'school_zone', -12.0884100, -77.0335100, 30, 0, 'Lima', 'Av. Arequipa', 'Velocidad reducida en horario escolar.', 'active', 27, 1),
  ('Control Policial Óvalo Higuereta', 'police_control', -12.1268900, -77.0014800, 50, 90, 'Lima', 'Av. Benavides / Tomás Marsano', 'Punto habitual de control vehicular.', 'active', 15, 2),
  ('Radar Av. Ejército - Yanahuara', 'speed_camera', -16.3911200, -71.5476400, 50, 120, 'Arequipa', 'Av. Ejército', 'Cámara de fotopapeleta en intersección principal.', 'active', 18, 1),
  ('Radar Av. América Sur', 'speed_camera', -8.1219400, -79.0268500, 50, 45, 'La Libertad', 'Av. América Sur, Trujillo', 'Control de velocidad en vía urbana.', 'active', 12, 1),
  ('Alerta Neblina / Curva - Ticlio', 'hazard', -11.5991700, -76.1916700, 40, 75, 'Junín', 'Carretera Central', 'Visibilidad reducida y curvas pronunciadas.', 'active', 25, 2),
  ('Cámara Av. Canta Callao con Los Algarrobos (SMP)', 'speed_camera', -11.9728051, -77.0882580, 50, NULL, 'Lima', 'Av. Canta Callao / Calle Los Algarrobos', 'Cámara fija de control de velocidad - San Martín de Porres.', 'active', 1, 1),
  ('Cámara Av. Carlos A. Izaguirre cdra. 7 (Los Olivos)', 'speed_camera', -11.9907139, -77.0698867, 50, NULL, 'Lima', 'Av. Carlos Alberto Izaguirre, cuadra 7', 'Cámara fija de control de velocidad - Los Olivos.', 'active', 1, 1),
  ('Cámara Av. Tomás Marsano cdra. 1 (Surquillo)', 'speed_camera', -12.1044900, -77.0186690, 50, NULL, 'Lima', 'Av. Tomás Marsano, cuadra 1', 'Cámara fija de control de velocidad - Surquillo.', 'active', 1, 1),
  ('Cámara Av. Tomás Marsano cdra. 12 (Miraflores)', 'speed_camera', -12.1122600, -77.0123800, 50, 145, 'Lima', 'Av. Tomás Marsano, cuadra 12', 'Cámara fija de control de velocidad - sentido norte a sur hacia Angamos.', 'active', 1, 1),
  ('Cámara Av. Brasil cdra. 9 (Breña)', 'speed_camera', -12.0683000, -77.0485000, 50, NULL, 'Lima', 'Av. Brasil, cuadra 9', 'Cámara fija de control de velocidad - Breña / Jesús María.', 'active', 1, 1);

INSERT INTO traffic_reports (source, category, severity, latitude, longitude, road_name, delay_seconds, description, expires_at) VALUES
  ('community', 'congestion', 'high', -12.0897500, -77.0051200, 'Av. Javier Prado Este', 720, 'Congestión intensa altura Trébol de Javier Prado.', DATE_ADD(NOW(), INTERVAL 4 HOUR)),
  ('community', 'construction', 'moderate', -12.0631000, -77.0372000, 'Av. Garcilaso de la Vega', 420, 'Reducción de carril por obras viales.', DATE_ADD(NOW(), INTERVAL 12 HOUR)),
  ('community', 'road_closed', 'critical', -12.0112000, -77.0816000, 'Av. Universitaria / Angélica Gamarra', 900, 'Vía cerrada en Av. Universitaria desde Angélica Gamarra hasta José Granda.', DATE_ADD(NOW(), INTERVAL 30 DAY)),
  ('community', 'road_closed', 'critical', -12.0165000, -77.0793000, 'Av. Universitaria / Tomás Valle', 900, 'Vía cerrada en Av. Universitaria (tramo Tomás Valle).', DATE_ADD(NOW(), INTERVAL 30 DAY)),
  ('community', 'road_closed', 'critical', -12.0258000, -77.0754000, 'Av. Universitaria / José Granda', 900, 'Vía cerrada en Av. Universitaria hasta José Granda.', DATE_ADD(NOW(), INTERVAL 30 DAY));

INSERT INTO saved_routes (user_id, name, origin_label, origin_lat, origin_lng, dest_label, dest_lat, dest_lng, distance_km, duration_min) VALUES
  (2, 'Centro de Lima a Miraflores', 'Plaza San Martín, Lima', -12.0515800, -77.0346500, 'Parque Kennedy, Miraflores', -12.1219000, -77.0305000, 8.90, 24);
