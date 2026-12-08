/**
 * Capa de abstracción en frontend para futura integración visual con TomTom Traffic Tiles.
 * Documentación de referencia: TomTom Traffic Flow Tiles v4.
 */

export function getTomTomTrafficConfig() {
  const apiKey = import.meta.env.VITE_TOMTOM_API_KEY || '';
  const enabled = import.meta.env.VITE_ENABLE_TOMTOM_TILES === 'true' && apiKey.trim() !== '';

  return {
    enabled,
    tileUrl: enabled
      ? `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(apiKey)}`
      : null,
  };
}
