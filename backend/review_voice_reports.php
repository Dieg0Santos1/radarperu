<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/config/Env.php';
require_once __DIR__ . '/config/Database.php';
require_once __DIR__ . '/src/Services/VoiceReportReview.php';

use RadarPeru\Config\Database;
use RadarPeru\Config\Env;
use RadarPeru\Services\VoiceReportReview;

function requestJson(string $url, array $options): array
{
    $context = stream_context_create(['http' => $options + ['timeout' => 25, 'follow_location' => 0]]);
    $body = @file_get_contents($url, false, $context);
    if ($body === false) {
        $host = parse_url($url, PHP_URL_HOST);
        $service = $host === 'api.openai.com' ? 'OpenAI' : "Overpass ({$host})";
        $status = $http_response_header[0] ?? '';
        if (preg_match('/^HTTP\/\S+\s+(\d{3})\b/', $status, $matches)) {
            throw new RuntimeException("{$service} devolvió HTTP {$matches[1]}.");
        }
        throw new RuntimeException("No se pudo conectar con {$service}.");
    }
    $data = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($data)) throw new RuntimeException('Respuesta externa inesperada.');
    return $data;
}

function transcribe(string $path, string $key): string
{
    $bytes = file_get_contents($path);
    if ($bytes === false || $bytes === '' || strlen($bytes) > 6 * 1024 * 1024) return '';
    $boundary = bin2hex(random_bytes(24));
    $filename = basename($path);
    $body = "--{$boundary}\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\nwhisper-1\r\n";
    $body .= "--{$boundary}\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\nes\r\n";
    $body .= "--{$boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{$filename}\"\r\n";
    $body .= "Content-Type: application/octet-stream\r\n\r\n{$bytes}\r\n--{$boundary}--\r\n";
    $result = requestJson('https://api.openai.com/v1/audio/transcriptions', [
        'method' => 'POST',
        'header' => "Authorization: Bearer {$key}\r\nContent-Type: multipart/form-data; boundary={$boundary}",
        'content' => $body,
    ]);
    return trim((string) ($result['text'] ?? ''));
}

function findAudio(?string $url): ?string
{
    if (!preg_match('~^/uploads/voice/(voice_\d+_[a-f0-9]+\.(?:webm|m4a|ogg|wav))$~D', (string) $url, $matches)) {
        return null;
    }
    foreach ([dirname(__DIR__) . '/uploads/voice/', __DIR__ . '/public/uploads/voice/'] as $directory) {
        $path = $directory . $matches[1];
        if (is_file($path) && is_readable($path)) return $path;
    }
    return null;
}

function findRoads(float $lat, float $lng, int $radius): array
{
    $query = "[out:json][timeout:12];way(around:{$radius},{$lat},{$lng})[highway];out geom;";
    $params = '?' . http_build_query(['data' => $query], '', '&', PHP_QUERY_RFC3986);
    $endpoints = [
        'https://overpass-api.de/api/interpreter',
        'https://z.overpass-api.de/api/interpreter',
    ];
    $errors = [];
    foreach ($endpoints as $endpoint) {
        try {
            $map = requestJson($endpoint . $params, [
                'method' => 'GET',
                'header' => "Accept: application/json\r\nUser-Agent: RadarPeru-VoiceReview/1.0",
                'timeout' => 18,
            ]);
            if (!isset($map['remark']) && is_array($map['elements'] ?? null)) {
                return array_values(array_filter($map['elements'], static function (array $way): bool {
                    $highway = (string) ($way['tags']['highway'] ?? '');
                    return preg_match(
                        '/^(motorway|trunk|primary|secondary|tertiary)(?:_link)?$|^(unclassified|residential|living_street|service)$/D',
                        $highway
                    ) === 1;
                }));
            }
            $errors[] = 'Respuesta cartográfica incompleta de ' . parse_url($endpoint, PHP_URL_HOST) . '.';
        } catch (RuntimeException $error) {
            $errors[] = $error->getMessage();
        } catch (JsonException $error) {
            $errors[] = 'Respuesta cartográfica inválida de ' . parse_url($endpoint, PHP_URL_HOST) . '.';
        }
    }
    throw new RuntimeException(implode(' ', $errors));
}

function reviewReport(array $report, string $key, bool $verbose): array
{
    $path = findAudio($report['audio_url']);
    if ($path === null) return ['outcome' => 'audio_missing'];
    if ($verbose) echo "Reporte {$report['id']}: transcribiendo el audio.\n";
    $transcript = transcribe($path, $key);
    $event = VoiceReportReview::classify($transcript);
    if ($event === null) return ['outcome' => 'unclear', 'transcript' => $transcript];

    $lat = (float) $report['latitude'];
    $lng = (float) $report['longitude'];
    if (abs($lat) > 90 || abs($lng) > 180) return ['outcome' => 'gps_invalid', 'transcript' => $transcript];
    $radius = in_array($event['type'], ['road_closed', 'detour'], true) ? 300 : 25;
    if ($verbose) echo "Reporte {$report['id']}: buscando la vía en Overpass.\n";
    $location = VoiceReportReview::locate($event, findRoads($lat, $lng, $radius), $lat, $lng);
    if ($location === null) return ['outcome' => 'location_unclear', 'transcript' => $transcript];

    return ['outcome' => 'published', 'event' => $event, 'location' => $location, 'transcript' => $transcript];
}

function saveReview(PDO $db, int $id, array $review): void
{
    $db->beginTransaction();
    try {
        $select = $db->prepare('SELECT status FROM voice_reports WHERE id = ? FOR UPDATE');
        $select->execute([$id]);
        if ($select->fetchColumn() !== 'pending') {
            $db->rollBack();
            return;
        }
        if ($review['outcome'] === 'published') {
            $event = $review['event'];
            $point = $review['location'];
            $road = mb_substr($point['road'], 0, 160);
            $position = [$point['latitude'], $point['longitude']];
            if ($event['type'] === 'speed_limit') {
                $save = $db->prepare(
                    'INSERT INTO road_speed_limits (osm_way_id, speed_limit_kmh, voice_report_id) VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       speed_limit_kmh = IF(voice_report_id < VALUES(voice_report_id), VALUES(speed_limit_kmh), speed_limit_kmh),
                       voice_report_id = GREATEST(voice_report_id, VALUES(voice_report_id))'
                );
                $save->execute([$point['way_id'], $event['speed'], $id]);
            } elseif ($event['type'] === 'police_control') {
                $save = $db->prepare(
                    "INSERT INTO radars (title, type, latitude, longitude, road_name, description, status, verification_status, confirmations)
                     VALUES ('Control policial', 'police_control', ?, ?, ?, ?, 'active', 'pending', 1)"
                );
                $save->execute([...$position, $road ?: null, VoiceReportReview::publicMessage($event)]);
            } else {
                $save = $db->prepare(
                    "INSERT INTO traffic_reports (source, category, severity, latitude, longitude, road_name, delay_seconds, description, expires_at)
                     VALUES ('community', ?, ?, ?, ?, ?, 0, ?, DATE_ADD(NOW(), INTERVAL 3 HOUR))"
                );
                $severity = in_array($event['type'], ['road_closed', 'detour'], true) ? 'high' : 'moderate';
                $save->execute([$event['type'], $severity, ...$position, $road ?: null, VoiceReportReview::publicMessage($event)]);
            }
        }
        $status = $review['outcome'] === 'published' ? 'approved' : 'pending';
        $update = $db->prepare('UPDATE voice_reports SET status = ?, transcript = COALESCE(?, transcript) WHERE id = ?');
        $update->execute([$status, ($review['transcript'] ?? '') ?: null, $id]);
        $attempt = $db->prepare('INSERT INTO voice_review_attempts (report_id, outcome) VALUES (?, ?)');
        $attempt->execute([$id, $review['outcome']]);
        $db->commit();
    } catch (Throwable $error) {
        $db->rollBack();
        throw $error;
    }
}

function describeReviewError(Throwable $error, string $phase): void
{
    fwrite(STDERR, "La revisión se interrumpió durante: {$phase}.\n");
    if ($error instanceof PDOException && $error->getCode() === '42S02') {
        fwrite(STDERR, "Falta una tabla. Importa database/voice_automatic_review.sql en la base de Radar Perú.\n");
    } elseif (get_class($error) === RuntimeException::class) {
        fwrite(STDERR, $error->getMessage() . PHP_EOL);
    }
}

Env::load(__DIR__ . '/.env');
$key = trim((string) Env::get('OPENAI_API_KEY', ''));
$diagnostic = in_array('--diagnostico', $argv, true);
$verbose = in_array('--detallado', $argv, true);
$phase = 'conexión con MySQL';
if ($diagnostic) {
    echo 'PHP: ' . PHP_VERSION . PHP_EOL;
    echo 'Clave de transcripción: ' . ($key === '' ? 'ausente' : 'presente') . PHP_EOL;
    echo 'Peticiones HTTPS: ' . (ini_get('allow_url_fopen') && extension_loaded('openssl') ? 'habilitadas' : 'revisar allow_url_fopen y OpenSSL') . PHP_EOL;
}
if ($key === '') {
    fwrite(STDERR, "Falta OPENAI_API_KEY en backend/.env.\n");
    exit(1);
}

try {
    $db = Database::getConnection();
    $lockName = "CONCAT('voice:', MD5(DATABASE()))";
    $phase = 'consulta de las tablas de revisión';
    if ($diagnostic) {
        $lockState = $db->query("SELECT IS_FREE_LOCK({$lockName})")->fetchColumn();
        echo 'Bloqueo del cron: ' . match ((string) $lockState) {
            '1' => 'libre',
            '0' => 'ocupado por otra ejecución',
            default => 'estado no disponible',
        } . PHP_EOL;
        $statuses = $db->query(
            "SELECT v.id,
               CASE
                 WHEN a.report_id IS NOT NULL THEN a.outcome
                 WHEN v.created_at < NOW() - INTERVAL 30 MINUTE THEN 'fuera de los últimos 30 minutos'
                 WHEN g.report_id IS NULL THEN 'sin GPS válido para revisión automática'
                 ELSE 'listo para revisar'
               END AS reason
             FROM voice_reports v
             LEFT JOIN voice_report_gps g ON g.report_id = v.id
             LEFT JOIN voice_review_attempts a ON a.report_id = v.id
             WHERE v.status = 'pending'
             ORDER BY v.id DESC LIMIT 15"
        )->fetchAll();
        if (!$statuses) echo "No hay reportes pendientes.\n";
        foreach ($statuses as $row) echo "Reporte {$row['id']}: {$row['reason']}\n";
        exit;
    }
    $phase = 'obtención del bloqueo del cron';
    $lock = $db->query("SELECT GET_LOCK({$lockName}, 0)")->fetchColumn();
    if ((string) $lock === '0') {
        if ($verbose) echo "Otra ejecución del cron está revisando audios.\n";
        exit;
    }
    if ((string) $lock !== '1') throw new RuntimeException('MySQL no concedió el bloqueo del cron.');
    $phase = 'consulta de reportes listos';
    $pending = $db->query(
        "SELECT v.id, v.audio_url, v.latitude, v.longitude
         FROM voice_reports v
         INNER JOIN voice_report_gps g ON g.report_id = v.id
         LEFT JOIN voice_review_attempts a ON a.report_id = v.id
         WHERE v.status = 'pending' AND a.report_id IS NULL
           AND v.created_at >= NOW() - INTERVAL 30 MINUTE
         ORDER BY v.id DESC LIMIT 4"
    )->fetchAll();
    if ($verbose) echo 'Reportes a revisar en esta ejecución: ' . count($pending) . PHP_EOL;
    $failed = false;
    foreach ($pending as $report) {
        $phase = "lectura y ubicación del reporte {$report['id']}";
        try {
            $review = reviewReport($report, $key, $verbose);
            $phase = "guardado del reporte {$report['id']}";
            saveReview($db, (int) $report['id'], $review);
            echo "Reporte {$report['id']}: {$review['outcome']}\n";
        } catch (Throwable $error) {
            describeReviewError($error, $phase);
            $failed = true;
        }
    }
    exit($failed ? 1 : 0);
} catch (Throwable $error) {
    describeReviewError($error, $phase);
    exit(1);
}
