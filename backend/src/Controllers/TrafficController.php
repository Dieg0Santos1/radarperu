<?php

declare(strict_types=1);

namespace RadarPeru\Controllers;

use PDO;
use RadarPeru\Helpers\Http;
use RadarPeru\Services\Traffic\TrafficProviderInterface;

/**
 * Endpoints de tráfico en vivo (Comunitario / TomTom futuro).
 */
final class TrafficController
{
    public function __construct(
        private PDO $db,
        private TrafficProviderInterface $trafficService
    ) {
    }

    public function status(): void
    {
        Http::json([
            'ok' => true,
            'provider' => $this->trafficService->getProviderName(),
            'configured' => $this->trafficService->isConfigured(),
            'tomtom_ready' => true,
        ]);
    }

    public function incidents(): void
    {
        // Por defecto cubre todo el Perú si no se envía bbox
        $minLat = isset($_GET['minLat']) ? (float) $_GET['minLat'] : -18.5;
        $minLng = isset($_GET['minLng']) ? (float) $_GET['minLng'] : -81.5;
        $maxLat = isset($_GET['maxLat']) ? (float) $_GET['maxLat'] : 0.5;
        $maxLng = isset($_GET['maxLng']) ? (float) $_GET['maxLng'] : -68.5;

        $incidents = $this->trafficService->getIncidentsInBounds($minLat, $minLng, $maxLat, $maxLng);

        Http::json([
            'ok' => true,
            'provider' => $this->trafficService->getProviderName(),
            'live_tomtom' => $this->trafficService->getProviderName() === 'tomtom' && $this->trafficService->isConfigured(),
            'data' => $incidents,
        ]);
    }

    public function flow(): void
    {
        $lat = isset($_GET['lat']) ? (float) $_GET['lat'] : -12.046374;
        $lng = isset($_GET['lng']) ? (float) $_GET['lng'] : -77.042793;

        $flow = $this->trafficService->getFlowSegment($lat, $lng);

        Http::json([
            'ok' => true,
            'data' => $flow,
        ]);
    }

    public function reportIncident(): void
    {
        $body = Http::readJsonBody();
        $lat = $body['latitude'] ?? null;
        $lng = $body['longitude'] ?? null;
        $description = trim((string) ($body['description'] ?? ''));

        if (!is_numeric($lat) || !is_numeric($lng) || $description === '') {
            Http::error('Campos requeridos: latitude, longitude y description.', 422);
        }

        $allowedCategories = [
            'congestion',
            'accident',
            'broken_vehicle',
            'road_closed',
            'construction',
            'detour',
            'weather',
        ];
        $allowedSeverities = ['low', 'moderate', 'high', 'critical'];

        $category = in_array($body['category'] ?? '', $allowedCategories, true) ? $body['category'] : 'congestion';
        $severity = in_array($body['severity'] ?? '', $allowedSeverities, true) ? $body['severity'] : 'moderate';

        $stmt = $this->db->prepare(
            'INSERT INTO traffic_reports (source, category, severity, latitude, longitude, road_name, delay_seconds, description, expires_at)
             VALUES ("community", :category, :severity, :lat, :lng, :road_name, :delay_seconds, :description, DATE_ADD(NOW(), INTERVAL 3 HOUR))'
        );

        $stmt->execute([
            ':category' => $category,
            ':severity' => $severity,
            ':lat' => (float) $lat,
            ':lng' => (float) $lng,
            ':road_name' => trim((string) ($body['road_name'] ?? '')) ?: null,
            ':delay_seconds' => max(0, (int) ($body['delay_seconds'] ?? 300)),
            ':description' => mb_substr($description, 0, 255),
        ]);

        Http::json([
            'ok' => true,
            'message' => 'Incidente de tráfico registrado.',
            'id' => (int) $this->db->lastInsertId(),
        ], 201);
    }
}
