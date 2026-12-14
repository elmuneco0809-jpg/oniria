/**
 * FER NEURAL VOICE ENGINE — own-voice dataset tools (Phase F).
 *
 * ONIRIA does NOT train neural voices inside Safari. These pure functions organize recordings the
 * user makes of THEIR OWN voice (or of someone who gave written permission) and export them in the
 * LJSpeech layout that Piper/VITS training recipes accept on a desktop computer with a GPU.
 * See VOICE_TRAINING_GUIDE.md.
 */

export const DATASET_FORMAT_VERSION = 1;

export interface DatasetConsent {
  speakerName: string;
  /** The speaker is the person recording, or has given explicit written permission. */
  isOwnVoiceOrAuthorized: boolean;
  /** The speaker understands a synthetic voice will be created from these recordings. */
  understandsSyntheticUse: boolean;
  /** Free text: who authorized, how and where the permission is kept. */
  authorizationNote?: string;
  acceptedAt: string;
}

export interface DatasetClip {
  id: string;
  text: string;
  /** Mono PCM16 WAV bytes (22050 Hz recommended). */
  wav: Uint8Array;
  durationSec: number;
}

export interface DatasetManifest {
  format: 'fer-voice-dataset';
  formatVersion: number;
  createdAt: string;
  speaker: string;
  dialect: string;
  sampleRate: number;
  clipCount: number;
  totalSeconds: number;
  consent: DatasetConsent;
  notes: string;
}

/** Original Spanish prompts written for ONIRIA, phonetically varied (no third-party corpus). */
export const FER_RECORDING_PROMPTS: readonly string[] = [
  'Anoche soñé que caminaba descalzo por una playa de arena tibia.',
  '¿Te acuerdas de la casa de la abuela, con el patio lleno de macetas?',
  'El tren llegó a las once y cuarto, pero nadie bajó del último vagón.',
  'Mi hermana encendió la lámpara y la habitación se llenó de luz anaranjada.',
  '¡Qué susto! Pensé que el perro se había escapado otra vez.',
  'En el mercado de Pátzcuaro venden pescado blanco, nieve de pasta y artesanías de cobre.',
  'Había un reloj sin agujas colgado en la pared del comedor.',
  'Llovía tan fuerte que el agua corría como un río por la calle empedrada.',
  'Yo no quería despertar; el sueño se sentía más real que la mañana.',
  'Juan guardó las llaves en el cajón de la cocina y se olvidó de ellas.',
  'Las gaviotas volaban en círculos sobre el muelle de madera.',
  '¿Por qué el cielo estaba verde y las nubes parecían de algodón?',
  'Cuarenta y siete escalones llevaban hasta la puerta del faro.',
  'El ferrocarril cruzaba el puente mientras el sol se escondía detrás del cerro.',
  'Me llamó por mi nombre, pero su voz sonaba muy lejana.',
  'Chocolate caliente, pan dulce y una cobija de lana: así terminaba cada invierno.',
  'La maestra escribió en el pizarrón una palabra que nunca había visto.',
  'Fíjate bien: la ventana estaba abierta y la cortina no se movía.',
  'Ñoño, el gato del vecino, dormía encima del refrigerador.',
  'Exactamente a medianoche, el elevador se detuvo entre dos pisos.',
  'Quisiera volver a ese jardín donde las flores brillaban en la oscuridad.',
  'Él dijo que sí; ella, en cambio, prefirió quedarse callada.',
  'Una guitarra sonaba a lo lejos, despacito, como si alguien la acariciara.',
  'Subimos al techo para ver la lluvia de estrellas de agosto.',
  'El pasillo se hacía cada vez más largo y las puertas cada vez más pequeñas.',
  '¡Corre, corre, que ya viene la ola!',
  'Mi papá arreglaba la bicicleta con un desarmador y mucha paciencia.',
  'La carretera a Uruapan estaba cubierta de neblina espesa.',
  'Nunca supe quién dejó el sobre amarillo debajo de mi almohada.',
  'Desperté con el corazón acelerado y el sabor de las mandarinas en la boca.',
];

/** Recommended amount of audio for a usable fine-tune (honest estimate, not a guarantee). */
export const RECOMMENDED_MINUTES = { minimum: 30, good: 120 };

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Minimal ZIP writer (STORE method, no compression): no dependencies, no code execution. */
export function createStoreZip(files: Array<{ path: string; data: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.path);
    const crc = crc32(f.data);
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, f.data.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    local.push(lh, f.data);

    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + f.data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of [...local, ...central, end]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

export class DatasetConsentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatasetConsentError';
  }
}

export function validateConsent(consent: DatasetConsent | null | undefined): asserts consent is DatasetConsent {
  if (!consent || !consent.speakerName.trim()) throw new DatasetConsentError('Indica el nombre de la persona que graba.');
  if (!consent.isOwnVoiceOrAuthorized)
    throw new DatasetConsentError(
      'Solo puedes exportar grabaciones de tu propia voz o de alguien que te dio autorización explícita.'
    );
  if (!consent.understandsSyntheticUse)
    throw new DatasetConsentError('Confirma que la persona sabe que se creará una voz sintética con estas grabaciones.');
}

function csvSafe(text: string): string {
  return text.replace(/[|\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Builds an LJSpeech-style dataset ZIP:
 *   wavs/<id>.wav, metadata.csv ("id|text|text"), dataset.json (manifest + consent), README.txt
 */
export function buildDatasetZip(params: {
  clips: DatasetClip[];
  consent: DatasetConsent;
  dialect: string;
  sampleRate: number;
  createdAt?: string;
}): { zip: Uint8Array; manifest: DatasetManifest } {
  validateConsent(params.consent);
  if (params.clips.length === 0) throw new Error('No hay grabaciones para exportar.');
  const enc = new TextEncoder();
  const files: Array<{ path: string; data: Uint8Array }> = [];
  const lines: string[] = [];
  let total = 0;
  params.clips.forEach((clip, i) => {
    const id = `fer_${String(i + 1).padStart(4, '0')}`;
    files.push({ path: `wavs/${id}.wav`, data: clip.wav });
    const t = csvSafe(clip.text);
    lines.push(`${id}|${t}|${t}`);
    total += clip.durationSec;
  });
  const manifest: DatasetManifest = {
    format: 'fer-voice-dataset',
    formatVersion: DATASET_FORMAT_VERSION,
    createdAt: params.createdAt ?? new Date().toISOString(),
    speaker: params.consent.speakerName.trim(),
    dialect: params.dialect,
    sampleRate: params.sampleRate,
    clipCount: params.clips.length,
    totalSeconds: Math.round(total * 10) / 10,
    consent: params.consent,
    notes:
      'Dataset de voz propia exportado por ONIRIA FER Voice Studio. Entrénalo en una computadora con GPU siguiendo VOICE_TRAINING_GUIDE.md. No usar para imitar a otra persona.',
  };
  files.push({ path: 'metadata.csv', data: enc.encode(lines.join('\n') + '\n') });
  files.push({ path: 'dataset.json', data: enc.encode(JSON.stringify(manifest, null, 2)) });
  files.push({
    path: 'README.txt',
    data: enc.encode(
      [
        'FER STUDIOS · ONIRIA — dataset de voz propia',
        '',
        `Hablante: ${manifest.speaker}`,
        `Clips: ${manifest.clipCount} · Duración total: ${(manifest.totalSeconds / 60).toFixed(1)} min · ${manifest.sampleRate} Hz mono PCM16`,
        `Dialecto: ${manifest.dialect}`,
        '',
        'Formato LJSpeech: wavs/*.wav + metadata.csv (id|texto|texto normalizado).',
        `Recomendación: al menos ${RECOMMENDED_MINUTES.minimum} minutos para un ajuste fino; ${RECOMMENDED_MINUTES.good}+ minutos para buena calidad.`,
        'El entrenamiento NO se hace en el iPhone: ver VOICE_TRAINING_GUIDE.md.',
        'Consentimiento registrado en dataset.json.',
      ].join('\n')
    ),
  });
  return { zip: createStoreZip(files), manifest };
}
