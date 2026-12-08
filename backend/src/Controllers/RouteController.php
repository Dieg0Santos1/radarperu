<?php

declare(strict_types=1);

namespace RadarPeru\Controllers;

use PDO;
use RadarPeru\Helpers\Http;

/**
 * Gestión de rutas guardadas para navegación GPS.
 */
final class RouteController
{
    public function __construct(private PDO $db)
    {
    }

    public function index(): void
    {
        $stmt = $this->db->query(
            'SELECT id, name, origin_label, origin_lat, origin_lng, dest_label, dest_lat, dest_lng, distance_km, duration_min, created_at
             FROM saved_routes
             ORDER BY id DESC
             LIMIT 30'
        );

        Http::json([
            'ok' => true,
            'data' => $stmt->fetchAll(),
        ]);
    }

    public function store(): void
    {
        $body = Http::readJsonBody();

        $name = trim((string) ($body['name'] ?? ''));
        $originLabel = trim((string) ($body['origin_label'] ?? 'Mi ubicación'));
        $destLabel = trim((string) ($body['dest_label'] ?? 'Destino'));

        $requiredCoords = ['origin_lat', 'origin_lng', 'dest_lat', 'dest_lng'];
        foreach ($requiredCoords as $field) {
            if (!isset($body[$field]) || !is_numeric($body[$field])) {
                Http::error("Coordenada requerida o inválida: {$field}.", 422);
            }
        }

        if ($name === '') {
            $name = "{$originLabel} → {$destLabel}";
        }

        $stmt = $this->db->prepare(
            'INSERT INTO saved_routes (name, origin_label, origin_lat, origin_lng, dest_label, dest_lat, dest_lng, distance_km, duration_min)
             VALUES (:name, :origin_label, :origin_lat, :origin_lng, :dest_label, :dest_lat, :dest_lng, :distance_km, :duration_min)'
        );

        $stmt->execute([
            ':name' => mb_substr($name, 0, 120),
            ':origin_label' => mb_substr($originLabel, 0, 160),
            ':origin_lat' => (float) $body['origin_lat'],
            ':origin_lng' => (float) $body['origin_lng'],
            ':dest_label' => mb_substr($destLabel, 0, 160),
            ':dest_lat' => (float) $body['dest_lat'],
            ':dest_lng' => (float) $body['dest_lng'],
            ':distance_km' => isset($body['distance_km']) ? (float) $body['distance_km'] : null,
            ':duration_min' => isset($body['duration_min']) ? (int) $body['duration_min'] : null,
        ]);

        Http::json([
            'ok' => true,
            'id' => (int) $this->db->lastInsertId(),
            'message' => 'Ruta guardada en MySQL.',
        ], 201);
    }
}
