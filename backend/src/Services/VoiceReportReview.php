<?php

declare(strict_types=1);

namespace RadarPeru\Services;

final class VoiceReportReview
{
    private const NO_INJURIES = '/\b(?:no hay|no hubo|no se registran|no se registraron|no se reportan|no se reportaron|sin) (?:personas )?(?:herid[oa]s?|lesionad[oa]s?)\b(?! (?:graves?|leves?|de gravedad))/';

    public static function normalize(string $value): string
    {
        $value = strtr(mb_strtolower($value), ['á'=>'a', 'é'=>'e', 'í'=>'i', 'ó'=>'o', 'ú'=>'u', 'ü'=>'u']);
        $value = trim((string) preg_replace('/[^\p{L}\d]+/u', ' ', $value));
        return (string) preg_replace(['/\bav\b/', '/\bjr\b/', '/\bca\b/'], ['avenida', 'jiron', 'calle'], $value);
    }

    public static function classify(string $transcript): ?array
    {
        $text = self::normalize($transcript);
        $incidentText = (string) preg_replace(self::NO_INJURIES, '', $text);
        if (preg_match('/\b(no|sin|quizas|tal vez|ayer|ya paso|ya abrieron|simulacion|prueba)\b/', $incidentText)) {
            return null;
        }

        $patterns = [
            'police_control' => 'control policial|operativo policial',
            'accident' => 'accidente|choque|choco|chocaron|colision|colisiono',
            'broken_vehicle' => 'vehiculo averiado|auto averiado|carro averiado|vehiculo malogrado',
            'congestion' => 'congestion|trafico lento|embotellamiento',
            'construction' => 'obras en la pista|obras en la via|trabajos en la pista',
            'road_closed' => 'cierre de (?:la |el )?(?:calle|via|avenida|jiron)|cerrad[ao] (?:la |el )?(?:calle|via|avenida|jiron)|(?:calle|via|avenida|jiron)(?: (?!carril\b)[^ ]+){0,6} cerrad[ao]',
            'detour' => 'desvio',
            'speed_limit' => 'limite de velocidad|maxima velocidad|velocidad maxima',
        ];
        $categories = [];
        foreach ($patterns as $category => $pattern) {
            if (preg_match('/\b(?:' . $pattern . ')\b/', $text)) {
                $categories[] = $category;
            }
        }
        if (count($categories) !== 1) {
            return null;
        }

        $type = $categories[0];
        $speed = null;
        if ($type === 'speed_limit') {
            preg_match_all('/\b(\d{2,3})\s*(?:km h|km por hora|kilometros por hora)\b/', $text, $matches);
            $values = array_values(array_unique($matches[1]));
            if (count($values) !== 1 || (int) $values[0] < 10 || (int) $values[0] > 130) {
                return null;
            }
            $speed = (int) $values[0];
        }

        return ['type' => $type, 'speed' => $speed, 'text' => $text];
    }

    public static function publicMessage(array $event): string
    {
        $message = match ($event['type']) {
            'accident' => 'Accidente de tránsito reportado.',
            'broken_vehicle' => 'Vehículo averiado reportado.',
            'congestion' => 'Congestión reportada.',
            'construction' => 'Obras en la pista reportadas.',
            'road_closed' => 'Cierre de vía reportado.',
            'detour' => 'Desvío temporal reportado.',
            'police_control' => 'Control policial reportado.',
        };

        if ($event['type'] === 'accident') {
            $vehicles = [
                'auto' => 'un auto', 'carro' => 'un auto', 'bus' => 'un bus',
                'microbus' => 'un microbús', 'camion' => 'un camión', 'camioneta' => 'una camioneta',
                'moto' => 'una moto', 'motocicleta' => 'una moto', 'bicicleta' => 'una bicicleta',
                'mototaxi' => 'un mototaxi', 'taxi' => 'un taxi',
            ];
            $vehiclePattern = implode('|', array_keys($vehicles));
            if (preg_match(
                '/\b(' . $vehiclePattern . ') (?:con|contra|y) (?:(?:un|una|el|la) )?(' . $vehiclePattern . ')\b/',
                $event['text'],
                $pair
            )) {
                $message = "Choque reportado entre {$vehicles[$pair[1]]} y {$vehicles[$pair[2]]}.";
            }
            if (preg_match(self::NO_INJURIES, $event['text'])) {
                $message .= ' No se reportan heridos.';
            }
        }

        if (preg_match('/\bcarril (derecho|izquierdo|central) (?:esta )?(bloqueado|cerrado)\b/', $event['text'], $lane)) {
            $message .= " Carril {$lane[1]} {$lane[2]}.";
        }

        return $message;
    }

    public static function locate(array $event, array $ways, float $lat, float $lng): ?array
    {
        $named = in_array($event['type'], ['road_closed', 'detour'], true);
        $matches = [];
        foreach ($ways as $way) {
            $name = (string) ($way['tags']['name'] ?? '');
            $normalized = self::normalize($name);
            if ($named && ($normalized === '' || !str_contains(' ' . $event['text'] . ' ', ' ' . $normalized . ' '))) {
                continue;
            }

            $point = self::closestPoint($way['geometry'] ?? [], $lat, $lng);
            if ($point === null || $point['distance'] > ($named ? 300 : 25)) {
                continue;
            }
            $matches[] = $point + ['way_id' => $way['id'], 'road' => $name, 'normalized' => $normalized];
        }
        usort($matches, static fn(array $a, array $b): int => $a['distance'] <=> $b['distance']);
        if (!$matches) return null;
        if ($named && count(array_unique(array_column($matches, 'normalized'))) > 1) return null;
        if (!$named && isset($matches[1]) && $matches[1]['distance'] - $matches[0]['distance'] < 8) return null;
        return $matches[0];
    }

    private static function closestPoint(array $geometry, float $lat, float $lng): ?array
    {
        $best = null;
        $scaleLng = 111320 * cos(deg2rad($lat));
        for ($i = 1, $count = count($geometry); $i < $count; $i++) {
            $a = $geometry[$i - 1];
            $b = $geometry[$i];
            $ax = ($a['lon'] - $lng) * $scaleLng;
            $ay = ($a['lat'] - $lat) * 111320;
            $dx = ($b['lon'] - $a['lon']) * $scaleLng;
            $dy = ($b['lat'] - $a['lat']) * 111320;
            $square = $dx * $dx + $dy * $dy;
            $fraction = $square > 0 ? max(0, min(1, -($ax * $dx + $ay * $dy) / $square)) : 0;
            $distance = hypot($ax + $fraction * $dx, $ay + $fraction * $dy);
            if ($best === null || $distance < $best['distance']) {
                $best = [
                    'latitude' => $a['lat'] + ($b['lat'] - $a['lat']) * $fraction,
                    'longitude' => $a['lon'] + ($b['lon'] - $a['lon']) * $fraction,
                    'distance' => $distance,
                ];
            }
        }
        return $best;
    }
}
