/**
 * Guía de voz en español (Web Speech API) con desbloqueo para móviles
 * y selección automática de voz en español disponible.
 */

function pickSpanishVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const preferred = ['es-pe', 'es-419', 'es-mx', 'es-es', 'es-us'];
  for (const lang of preferred) {
    const match = voices.find((v) => v.lang?.toLowerCase() === lang);
    if (match) return match;
  }
  return voices.find((v) => v.lang?.toLowerCase().startsWith('es')) || null;
}

export function unlockVoiceGuidance() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.resume();
  } catch {
    // ignorar si el navegador no lo permite aún
  }
}

export function speakSpanish(text, { interrupt = false } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
    return;
  }

  try {
    if (interrupt) {
      window.speechSynthesis.cancel();
    }
    window.speechSynthesis.resume();

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickSpanishVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'es-PE';
    }
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    window.speechSynthesis.speak(utterance);
  } catch {
    // silencioso si el dispositivo bloquea síntesis de voz
  }
}

export function formatStepForVoice(step) {
  if (!step?.instruction) return '';
  if (step.maneuverType === 'arrive') {
    return 'Has llegado a tu destino.';
  }
  if (step.distanceMeters >= 1000) {
    const km = (step.distanceMeters / 1000).toFixed(1).replace('.', ',');
    return `En ${km} kilómetros, ${step.instruction}.`;
  }
  if (step.distanceMeters >= 30) {
    return `En ${Math.round(step.distanceMeters)} metros, ${step.instruction}.`;
  }
  return `${step.instruction}.`;
}
