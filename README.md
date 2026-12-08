# Radar Perú — Sistema de Navegación GPS y Alertas Viales

Proyecto base preparado con **React (Vite)**, **PHP 8+**, **MySQL**, **OpenStreetMap (Leaflet + Nominatim + OSRM)**, **Navegación GPS en tiempo real**, arquitectura lista para **TomTom Traffic API** y diseño adaptable para **Android (navegador/PWA)** y **computadora (PC)**.

---

## Estructura del proyecto

- `database/schema.sql` — Esquema MySQL (`users`, `radars`, `traffic_reports`, `saved_routes`).
- `database/seed.sql` — Datos iniciales de prueba en Lima, Arequipa, Trujillo y Junín.
- `backend/` — API REST en PHP puro (PDO + patrón adaptador para tráfico).
  - `public/index.php` — Enrutador REST (`/api/radars`, `/api/traffic/*`, `/api/routes`).
  - `src/Services/Traffic/TomTomTrafficProvider.php` — Adaptador preparado para TomTom Traffic Incidents v5 y Flow Segment v4.
- `frontend/` — Aplicación React + Leaflet + OpenStreetMap + GPS Web API.
  - `public/manifest.webmanifest` — Soporte instalable (PWA) en Android.

---

## Requisitos previos

1. **MySQL 8+ / MariaDB** (por ejemplo mediante XAMPP, Laragon o MySQL Server).
2. **PHP 8.1+** con extensión `pdo_mysql` habilitada.
3. **Node.js 18+ y npm** para ejecutar el frontend React.

---

## 1. Configurar la base de datos MySQL

Importa el esquema y los datos de prueba:

```sql
SOURCE database/schema.sql;
SOURCE database/seed.sql;
```

O desde terminal:

```powershell
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

---

## 2. Configurar y levantar el backend PHP

1. Copia `backend/.env.example` a `backend/.env` y ajusta tus credenciales MySQL:

```powershell
Copy-Item backend\.env.example backend\.env
```

2. Inicia el servidor PHP de desarrollo desde la raíz del proyecto:

```powershell
php -S 127.0.0.1:8000 -t backend/public
```

Puedes verificar que responde visitando `http://127.0.0.1:8000/api/health`.

---

## 3. Configurar y levantar el frontend React

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Abre `http://localhost:5173` en tu computadora.

### Probar en Android (red local)
1. Ejecuta `npm run dev` (ya incluye `host: true` en `vite.config.js`).
2. Accede desde Chrome en Android usando la IP local de tu PC (`http://TU_IP_LOCAL:5173`).
3. Nota: Para que el GPS de alta precisión funcione en Chrome móvil fuera de `localhost`, usa HTTPS (por ejemplo con túnel seguro o certificado local).

---

## 4. Activar integración futura con Tráfico TomTom

El proyecto ya incluye el adaptador en backend (`TomTomTrafficProvider.php`) y capa de tiles en frontend (`trafficTomTom.js`):

1. Obtén una API Key en el portal de desarrolladores de TomTom.
2. En `backend/.env`:
   ```env
   TRAFFIC_PROVIDER=tomtom
   TOMTOM_API_KEY=TU_CLAVE_TOMTOM
   ```
3. (Opcional, para capa visual de congestión sobre OpenStreetMap) En `frontend/.env`:
   ```env
   VITE_ENABLE_TOMTOM_TILES=true
   VITE_TOMTOM_API_KEY=TU_CLAVE_TOMTOM
   ```
