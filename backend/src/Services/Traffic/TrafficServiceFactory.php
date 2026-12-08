<?php

declare(strict_types=1);

namespace RadarPeru\Services\Traffic;

use PDO;
use RadarPeru\Config\Env;

/**
 * Selecciona el proveedor de tráfico configurado en .env.
 */
final class TrafficServiceFactory
{
    public static function create(PDO $db): TrafficProviderInterface
    {
        $community = new CommunityTrafficProvider($db);
        $provider = strtolower((string) Env::get('TRAFFIC_PROVIDER', 'community'));

        if ($provider === 'tomtom') {
            return new TomTomTrafficProvider(
                (string) Env::get('TOMTOM_API_KEY', ''),
                (string) Env::get('TOMTOM_BASE_URL', 'https://api.tomtom.com/traffic/services'),
                $community
            );
        }

        return $community;
    }
}
