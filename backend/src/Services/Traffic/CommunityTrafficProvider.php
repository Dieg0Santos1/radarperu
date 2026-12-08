<?php

declare(strict_types=1);

namespace RadarPeru\Services\Traffic;

use PDO;

/**
 * Proveedor comunitario respaldado por MySQL mientras se activa TomTom.
 */
final class CommunityTrafficProvider implements TrafficProviderInterface
{
    public function __construct(private PDO $db)
    {
    }

    public function getProviderName(): string
    {
        return 'community';
    }

    public function isConfigured(): bool
    {
        return true;
    }

    public function getIncidentsInBounds(float $minLat, float $minLng, float $maxLat, float $maxLng): array
    {
        $stmt = $this->db->prepare(
            'SELECT id, source, category, severity, latitude, longitude, road_name, delay_seconds, description, created_at
             FROM traffic_reports
             WHERE latitude BETWEEN :minLat AND :maxLat
               AND longitude BETWEEN :minLng AND :maxLng
               AND (expires_at IS NULL OR expires_at > NOW())
             ORDER BY created_at DESC
             LIMIT 100'
        );
        $stmt->execute([
            ':minLat' => $minLat,
            ':maxLat' => $maxLat,
            ':minLng' => $minLng,
            ':maxLng' => $maxLng,
        ]);

        return $stmt->fetchAll();
    }

    public function getFlowSegment(float $lat, float $lng): array
    {
        return [
            'provider' => $this->getProviderName(),
            'live' => false,
            'latitude' => $lat,
            'longitude' => $lng,
            'current_speed_kmh' => null,
            'free_flow_speed_kmh' => null,
            'congestion_level' => 'unknown',
            'message' => 'Modo comunitario activo. Configure TOMTOM_API_KEY para flujo en tiempo real.',
        ];
    }
}
