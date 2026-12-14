/**
 * Honest disclosure for browser dictation (Web Speech recognition).
 *
 * Speech recognition is provided by the browser or OS vendor (Safari/Apple, Chrome/Google) and,
 * depending on the device, may process audio on that vendor's servers. ONIRIA never starts it
 * without the user's explicit choice; the 100% local alternative is a voice note.
 */
export const DICTATION_DISCLOSURE_KEY = 'oniria_dictation_disclosure_v053';

export const DICTATION_DISCLOSURE_TEXT =
  'El dictado en vivo usa el reconocimiento de voz de tu navegador o sistema (Safari/Apple, Chrome/Google). ' +
  'Según tu dispositivo, ese reconocimiento puede procesar el audio en los servidores de esa empresa; ONIRIA no lo controla ni recibe nada. ' +
  'Alternativa 100% local: graba una nota de voz y transcríbela tú.\n\n¿Usar el dictado del navegador?';

/** Returns true when the user already accepted, or accepts now. Remembered on this device. */
export function confirmBrowserDictation(): boolean {
  let acknowledged = false;
  try {
    acknowledged = localStorage.getItem(DICTATION_DISCLOSURE_KEY) === '1';
  } catch {
    acknowledged = false;
  }
  if (acknowledged) return true;
  if (!window.confirm(DICTATION_DISCLOSURE_TEXT)) return false;
  try {
    localStorage.setItem(DICTATION_DISCLOSURE_KEY, '1');
  } catch {
    // Private mode: ask again next time.
  }
  return true;
}
