<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/Env.php';
require_once __DIR__ . '/../config/Database.php';
require_once __DIR__ . '/../src/Helpers/Http.php';
require_once __DIR__ . '/../src/Services/Traffic/TrafficProviderInterface.php';
require_once __DIR__ . '/../src/Services/Traffic/CommunityTrafficProvider.php';
require_once __DIR__ . '/../src/Services/Traffic/TomTomTrafficProvider.php';
require_once __DIR__ . '/../src/Services/Traffic/TrafficServiceFactory.php';
require_once __DIR__ . '/../src/Controllers/RadarController.php';
require_once __DIR__ . '/../src/Controllers/TrafficController.php';
require_once __DIR__ . '/../src/Controllers/RouteController.php';
require_once __DIR__ . '/../src/Controllers/SyncController.php';

use RadarPeru\Config\Database;
use RadarPeru\Config\Env;
use RadarPeru\Controllers\RadarController;
use RadarPeru\Controllers\RouteController;
use RadarPeru\Controllers\SyncController;
use RadarPeru\Controllers\TrafficController;
use RadarPeru\Helpers\Http;
use RadarPeru\Services\Traffic\TrafficServiceFactory;

Env::load(__DIR__ . '/../.env');
Http::sendCorsHeaders((string) Env::get('CORS_ALLOWED_ORIGIN', '*'));

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$uriPath = rtrim($uriPath, '/') ?: '/';

// Soporte si se despliega en subcarpeta (ej. /radar-peru/backend/public/api/...)
if (str_contains($uriPath, '/api/')) {
    $uriPath = substr($uriPath, (int) strpos($uriPath, '/api/'));
}

if ($uriPath === '/api/health' && $method === 'GET') {
    Http::json([
        'ok' => true,
        'app' => 'Radar Perú API',
        'php_version' => PHP_VERSION,
        'traffic_provider' => Env::get('TRAFFIC_PROVIDER', 'community'),
    ]);
}

try {
    $db = Database::getConnection();
} catch (Throwable $e) {
    Http::error('No se pudo conectar a MySQL. Verifica backend/.env y database/schema.sql.', 500, [
        'exception' => Env::get('APP_DEBUG', 'false') === 'true' ? $e->getMessage() : 'Database error',
    ]);
}

$radarController = new RadarController($db);
$trafficController = new TrafficController($db, TrafficServiceFactory::create($db));
$routeController = new RouteController($db);
$syncController = new SyncController($db);

// Enrutamiento REST
if ($uriPath === '/api/radars' && $method === 'GET') {
    $radarController->index();
} elseif ($uriPath === '/api/radars' && $method === 'POST') {
    $radarController->store();
} elseif (preg_match('#^/api/radars/(\d+)/confirm$#', $uriPath, $matches) === 1 && $method === 'POST') {
    $radarController->confirm((int) $matches[1]);
} elseif (preg_match('#^/api/radars/(\d+)/report-removed$#', $uriPath, $matches) === 1 && $method === 'POST') {
    $radarController->reportRemoved((int) $matches[1]);
} elseif (preg_match('#^/api/radars/(\d+)/photo$#', $uriPath, $matches) === 1 && $method === 'POST') {
    $radarController->uploadPhoto((int) $matches[1]);
} elseif (preg_match('#^/api/radars/(\d+)$#', $uriPath, $matches) === 1 && $method === 'PATCH') {
    $radarController->updateLocation((int) $matches[1]);
} elseif (preg_match('#^/api/radars/(\d+)$#', $uriPath, $matches) === 1 && $method === 'DELETE') {
    $radarController->destroy((int) $matches[1]);
} elseif ($uriPath === '/api/traffic/status' && $method === 'GET') {
    $trafficController->status();
} elseif ($uriPath === '/api/traffic/incidents' && $method === 'GET') {
    $trafficController->incidents();
} elseif ($uriPath === '/api/traffic/incidents' && $method === 'POST') {
    $trafficController->reportIncident();
} elseif ($uriPath === '/api/traffic/flow' && $method === 'GET') {
    $trafficController->flow();
} elseif ($uriPath === '/api/routes' && $method === 'GET') {
    $routeController->index();
} elseif ($uriPath === '/api/routes' && $method === 'POST') {
    $routeController->store();
} elseif ($uriPath === '/api/sync/profile' && $method === 'GET') {
    $syncController->getProfile();
} elseif ($uriPath === '/api/sync/profile' && ($method === 'POST' || $method === 'PUT')) {
    $syncController->upsertProfile();
} else {
    Http::error('Ruta no encontrada.', 404, ['path' => $uriPath, 'method' => $method]);
}
