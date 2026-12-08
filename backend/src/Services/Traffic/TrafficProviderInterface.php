<?php

declare(strict_types=1);

namespace RadarPeru\Services\Traffic;

/**
 * Contrato común para proveedores de tráfico (Comunitario / TomTom).
 */
interface TrafficProviderInterface
{
    public function getProviderName(): string;

    public function isConfigured(): bool;

    /**
     * Obtiene incidentes de tráfico dentro de un bounding box [minLat, minLng, maxLat, maxLng].
     *
     * @return array<int, array<string, mixed>>
     */
    public function getIncidentsInBounds(float $minLat, float $minLng, float $maxLat, float $maxLng): array;

    /**
     * Obtiene flujo vehicular en un punto dado (velocidad actual vs libre).
     *
     * @return array<string, mixed>
     */
    public function getFlowSegment(float $lat, float $lng): array;
}
