<?php

declare(strict_types=1);

namespace RadarPeru\Controllers;

use PDO;
use RadarPeru\Helpers\Http;

/**
 * CRUD y votación comunitaria de radares y alertas viales en Perú.
 */
final class RadarController
{
    private const VALID_TYPES = [
        'speed_camera',
        'mobile_radar',
        'red_light_camera',
        'police_control',
        'school_zone',
        'hazard',
    ];

    public function __construct(private PDO $db)
    {
    }

    public function index(): void
    {
        $type = $_GET['type'] ?? null;
        $department = $_GET['department'] ?? null;
        $bbox = $_GET['bbox'] ?? null;

        $sql = 'SELECT id, title, type, latitude, longitude, speed_limit_kmh, direction_deg, department, road_name, description, status, confirmations, reports_against, created_at
                FROM radars
                WHERE status = "active"';
        $params = [];

        if (is_string($type) && in_array($type, self::VALID_TYPES, true)) {
            $sql .= ' AND type = :type';
            $params[':type'] = $type;
        }

        if (is_string($department) && trim($department) !== '') {
            $sql .= ' AND department = :department';
            $params[':department'] = trim($department);
        }

        if (is_string($bbox) && trim($bbox) !== '') {
            $parts = array_map('trim', explode(',', $bbox));
            if (count($parts) === 4) {
                $sql .= ' AND latitude BETWEEN :minLat AND :maxLat AND longitude BETWEEN :minLng AND :maxLng';
                $params[':minLat'] = (float) $parts[0];
                $params[':minLng'] = (float) $parts[1];
                $params[':maxLat'] = (float) $parts[2];
                $params[':maxLng'] = (float) $parts[3];
            }
        }

        $sql .= ' ORDER BY confirmations DESC, id DESC LIMIT 300';

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        Http::json([
            'ok' => true,
            'count' => $stmt->rowCount(),
            'data' => $stmt->fetchAll(),
        ]);
    }

    public function store(): void
    {
        $body = Http::readJsonBody();

        $title = trim((string) ($body['title'] ?? ''));
        $type = (string) ($body['type'] ?? 'speed_camera');
        $lat = $body['latitude'] ?? null;
        $lng = $body['longitude'] ?? null;

        if ($title === '' || !is_numeric($lat) || !is_numeric($lng)) {
            Http::error('Campos requeridos: title, latitude y longitude.', 422);
        }

        if (!in_array($type, self::VALID_TYPES, true)) {
            Http::error('Tipo de radar no válido.', 422, ['valid_types' => self::VALID_TYPES]);
        }

        $speedLimit = isset($body['speed_limit_kmh']) && is_numeric($body['speed_limit_kmh'])
            ? (int) $body['speed_limit_kmh']
            : null;
        $direction = isset($body['direction_deg']) && is_numeric($body['direction_deg'])
            ? ((int) $body['direction_deg']) % 360
            : null;

        $stmt = $this->db->prepare(
            'INSERT INTO radars (title, type, latitude, longitude, speed_limit_kmh, direction_deg, department, road_name, description, status)
             VALUES (:title, :type, :lat, :lng, :speed_limit, :direction, :department, :road_name, :description, "active")'
        );

        $stmt->execute([
            ':title' => mb_substr($title, 0, 140),
            ':type' => $type,
            ':lat' => (float) $lat,
            ':lng' => (float) $lng,
            ':speed_limit' => $speedLimit,
            ':direction' => $direction,
            ':department' => trim((string) ($body['department'] ?? 'Lima')),
            ':road_name' => trim((string) ($body['road_name'] ?? '')) ?: null,
            ':description' => trim((string) ($body['description'] ?? '')) ?: null,
        ]);

        $newId = (int) $this->db->lastInsertId();
        $fetch = $this->db->prepare('SELECT * FROM radars WHERE id = :id');
        $fetch->execute([':id' => $newId]);

        Http::json([
            'ok' => true,
            'message' => 'Radar registrado correctamente.',
            'data' => $fetch->fetch(),
        ], 201);
    }

    public function confirm(int $id): void
    {
        $stmt = $this->db->prepare('UPDATE radars SET confirmations = confirmations + 1 WHERE id = :id AND status = "active"');
        $stmt->execute([':id' => $id]);

        if ($stmt->rowCount() === 0) {
            Http::error('Radar no encontrado.', 404);
        }

        Http::json(['ok' => true, 'message' => 'Confirmación registrada.']);
    }

    public function updateLocation(int $id): void
    {
        $body = Http::readJsonBody();
        $lat = $body['latitude'] ?? null;
        $lng = $body['longitude'] ?? null;

        if (!is_numeric($lat) || !is_numeric($lng)) {
            Http::error('Coordenadas requeridas: latitude y longitude.', 422);
        }

        $stmt = $this->db->prepare(
            'UPDATE radars SET latitude = :lat, longitude = :lng WHERE id = :id AND status = "active"'
        );
        $stmt->execute([
            ':lat' => (float) $lat,
            ':lng' => (float) $lng,
            ':id' => $id,
        ]);

        if ($stmt->rowCount() === 0) {
            $check = $this->db->prepare('SELECT id FROM radars WHERE id = :id AND status = "active"');
            $check->execute([':id' => $id]);
            if (!$check->fetch()) {
                Http::error('Radar no encontrado.', 404);
            }
        }

        Http::json([
            'ok' => true,
            'message' => 'Ubicación actualizada en MySQL.',
            'data' => [
                'id' => $id,
                'latitude' => (float) $lat,
                'longitude' => (float) $lng,
            ],
        ]);
    }

    public function destroy(int $id): void
    {
        $stmt = $this->db->prepare('UPDATE radars SET status = "inactive" WHERE id = :id');
        $stmt->execute([':id' => $id]);

        if ($stmt->rowCount() === 0) {
            Http::error('Radar no encontrado.', 404);
        }

        Http::json(['ok' => true, 'message' => 'Radar desactivado.']);
    }
}
