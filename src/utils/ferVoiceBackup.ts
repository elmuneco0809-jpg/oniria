/**
 * Reads and restores the FER voice settings section of the JSON backup on this device.
 * Voice packs and cached audio are not part of the backup (see ferVoiceBackupSchema.ts).
 */
import { voiceStore } from '../engineVoice/cache/voiceStore';
import { getGlobalLexicon, setGlobalLexicon } from './voiceEngine';
import {
  mergePronunciations,
  sanitizeFerVoiceProfile,
  type FerVoiceBackupSection,
  type FerVoiceProfileRecord,
} from './ferVoiceBackupSchema';

export type { FerVoiceBackupSection, FerVoiceProfileRecord } from './ferVoiceBackupSchema';

/** Reads the FER voice settings stored on this device (separate IndexedDB "fer-neural-voice"). */
export async function readFerVoiceBackupSection(): Promise<FerVoiceBackupSection | undefined> {
  try {
    const profiles = (await voiceStore.listProfiles<Record<string, unknown>>())
      .filter((p) => p?.kind === 'fer-voice-profile')
      .map(sanitizeFerVoiceProfile)
      .filter((p): p is FerVoiceProfileRecord => p !== null);
    const pronunciations = await getGlobalLexicon();
    if (!profiles.length && !pronunciations.length) return undefined;
    return { profiles, pronunciations };
  } catch {
    return undefined;
  }
}

/** Restores the section without deleting anything already on the device. */
export async function restoreFerVoiceBackupSection(section: FerVoiceBackupSection): Promise<{ profiles: number; pronunciations: number }> {
  let restoredProfiles = 0;
  for (const p of section.profiles) {
    const current = await voiceStore.getProfile<FerVoiceProfileRecord>(p.id);
    if (current && current.updatedAt >= p.updatedAt) continue;
    await voiceStore.putProfile(p);
    restoredProfiles++;
  }
  const existing = await getGlobalLexicon();
  const merged = mergePronunciations(existing, section.pronunciations);
  if (merged.length !== existing.length) await setGlobalLexicon(merged);
  return { profiles: restoredProfiles, pronunciations: merged.length - existing.length };
}
