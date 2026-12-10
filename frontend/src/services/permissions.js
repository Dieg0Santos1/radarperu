/**
 * Gestión de permisos del dispositivo (Ubicación GPS, Cámara y Audio)
 * para Radar Perú en móvil, tablet y PC.
 */

const PERMS_PROMPTED_KEY = 'radar_peru_perms_prompted_v1';
const DEVICE_ID_KEY = 'radar_peru_device_id_v1';

export function getOrCreateDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return `dev-${Date.now().toString(36)}`;
  }
}

export function detectDeviceType() {
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua))) {
    return 'tablet';
  }
  if (/mobi|iphone|ipod|android/.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

export function hasPromptedPermissions() {
  try {
    return localStorage.getItem(PERMS_PROMPTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPermissionsPrompted() {
  try {
    localStorage.setItem(PERMS_PROMPTED_KEY, '1');
  } catch {
    // ignorar en modo privado estricto
  }
}

async function queryPermissionState(name) {
  if (!navigator.permissions?.query) return 'prompt';
  try {
    const status = await navigator.permissions.query({ name });
    return status.state || 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function checkAllPermissions() {
  const [gps, camera, audio] = await Promise.all([
    'geolocation' in navigator ? queryPermissionState('geolocation') : Promise.resolve('unsupported'),
    navigator.mediaDevices?.getUserMedia ? queryPermissionState('camera') : Promise.resolve('unsupported'),
    navigator.mediaDevices?.getUserMedia ? queryPermissionState('microphone') : Promise.resolve('unsupported'),
  ]);

  return { gps, camera, audio };
}

export function requestGpsPermission() {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({ status: 'unsupported', coords: null });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          status: 'granted',
          coords: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            speedKmh:
              typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed)
                ? Math.max(0, Math.round(pos.coords.speed * 3.6))
                : 0,
            heading:
              typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)
                ? pos.coords.heading
                : null,
          },
        });
      },
      (err) => {
        resolve({
          status: err.code === 1 ? 'denied' : 'prompt',
          coords: null,
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  });
}

export async function requestCameraPermission() {
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
    });
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (err) {
    return err?.name === 'NotAllowedError' ? 'denied' : 'prompt';
  }
}

export async function requestAudioPermission() {
  // Desbloquear síntesis de voz / Web Audio para alertas sonoras
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      await ctx.close();
    }
  } catch {
    // continuar con permiso de micrófono
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return 'speechSynthesis' in window ? 'granted' : 'unsupported';
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (err) {
    return err?.name === 'NotAllowedError' ? 'denied' : 'prompt';
  }
}
