-- ============================================================================
-- Radar Perú - Esquema de Base de Datos MySQL
-- Motor: MySQL 8.0+ / MariaDB 10.6+
-- ============================================================================

CREATE DATABASE IF NOT EXISTS radar_peru
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE radar_peru;

-- ----------------------------------------------------------------------------
-- Tabla: users (Conductores y moderadores)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('driver', 'moderator', 'admin') NOT NULL DEFAULT 'driver',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Tabla: radars (Radares de velocidad, fotopapeletas, controles y alertas)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS radars (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(140) NOT NULL,
  type ENUM('speed_camera', 'mobile_radar', 'red_light_camera', 'police_control', 'school_zone', 'hazard') NOT NULL DEFAULT 'speed_camera',
  latitude DECIMAL(10, 7) NOT NULL,
  longitude DECIMAL(10, 7) NOT NULL,
  speed_limit_kmh SMALLINT UNSIGNED NULL COMMENT 'Límite máximo permitido en km/h',
  direction_deg SMALLINT UNSIGNED NULL COMMENT 'Rumbo aproximado 0-359 grados',
  department VARCHAR(80) NOT NULL DEFAULT 'Lima',
  road_name VARCHAR(160) NULL,
  description TEXT NULL,
  photo_url VARCHAR(255) NULL COMMENT 'Ruta o URL de fotografía de la cámara',
  status ENUM('active', 'pending', 'inactive') NOT NULL DEFAULT 'active',
  verification_status ENUM('verified', 'pending', 'removed') NOT NULL DEFAULT 'pending',
  confirmations INT UNSIGNED NOT NULL DEFAULT 1,
  reports_against INT UNSIGNED NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  reported_by INT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_radars_coords (latitude, longitude),
  INDEX idx_radars_status_type (status, type),
  INDEX idx_radars_department (department),
  CONSTRAINT fk_radars_user FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Tabla: traffic_reports (Incidentes en vivo y futura caché de TomTom Traffic)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS traffic_reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  source ENUM('community', 'tomtom') NOT NULL DEFAULT 'community',
  external_id VARCHAR(120) NULL COMMENT 'ID de incidente TomTom cuando se integre',
  category ENUM('congestion', 'accident', 'broken_vehicle', 'road_closed', 'construction', 'detour', 'weather') NOT NULL DEFAULT 'congestion',
  severity ENUM('low', 'moderate', 'high', 'critical') NOT NULL DEFAULT 'moderate',
  latitude DECIMAL(10, 7) NOT NULL,
  longitude DECIMAL(10, 7) NOT NULL,
  road_name VARCHAR(160) NULL,
  delay_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  description VARCHAR(255) NOT NULL,
  expires_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_traffic_coords (latitude, longitude),
  INDEX idx_traffic_source (source, external_id),
  INDEX idx_traffic_expires (expires_at)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Tabla: saved_routes (Rutas frecuentes del usuario)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saved_routes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  origin_label VARCHAR(160) NOT NULL,
  origin_lat DECIMAL(10, 7) NOT NULL,
  origin_lng DECIMAL(10, 7) NOT NULL,
  dest_label VARCHAR(160) NOT NULL,
  dest_lat DECIMAL(10, 7) NOT NULL,
  dest_lng DECIMAL(10, 7) NOT NULL,
  distance_km DECIMAL(8, 2) NULL,
  duration_min SMALLINT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_routes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Tabla: user_sync_profiles (Sincronización por correo Gmail entre dispositivos)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_sync_profiles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(150) NOT NULL UNIQUE,
  display_name VARCHAR(100) NULL,
  saved_places_json LONGTEXT NOT NULL,
  timeline_json LONGTEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sync_email (email)
) ENGINE=InnoDB;
