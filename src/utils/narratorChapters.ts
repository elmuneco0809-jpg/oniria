/**
 * Night Narrator chapters (v0.5.3). Pure functions, no DOM.
 *
 * A narration is split into chapters so the neural voice can be generated progressively
 * (chapter N+1 is prepared while chapter N plays), resumed exactly and bookmarked.
 */

export interface NarrationChapter {
  index: number;
  title: string;
  text: string;
  /** Character offsets inside the original content. */
  startChar: number;
  endChar: number;
}

const SEPARATOR_RE = /^\s*(?:—|-{3,}|\*{3,}|~{3,}|#{1,3}\s.*|cap[ií]tulo\s+[\wáéíóú]+.*)\s*$/i;
const HEADING_RE = /^\s*(?:#{1,3}\s*)?(cap[ií]tulo\s+[\wáéíóú]+.*)$/i;

function splitLongParagraph(text: string, maxChars: number): string[] {
  const sentences = text.match(/[^.!?…]+[.!?…]+["»”)]*\s*|[^.!?…]+$/g) ?? [text];
  const out: string[] = [];
  let buf = '';
  for (const s of sentences) {
    if ((buf + s).length > maxChars && buf.trim()) {
      out.push(buf.trim());
      buf = '';
    }
    buf += s;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/**
 * Splits narration text into chapters of roughly `maxChars` characters, respecting explicit
 * separators (a line with —, ***, ---, a markdown heading or "Capítulo …") and paragraph limits.
 */
export function splitNarrationIntoChapters(content: string, maxChars = 900): NarrationChapter[] {
  const text = content.replace(/\r\n?/g, '\n');
  if (!text.trim()) return [];

  // 1) Sections by explicit separators, keeping headings as titles.
  type Section = { title: string | null; body: string; offset: number };
  const sections: Section[] = [];
  const lines = text.split('\n');
  let cursor = 0;
  let current: Section = { title: null, body: '', offset: 0 };
  for (const line of lines) {
    const lineStart = cursor;
    cursor += line.length + 1;
    if (SEPARATOR_RE.test(line)) {
      if (current.body.trim()) sections.push(current);
      const heading = line.match(HEADING_RE);
      current = { title: heading ? heading[1].trim() : null, body: '', offset: cursor };
      continue;
    }
    if (!current.body) current.offset = lineStart;
    current.body += (current.body ? '\n' : '') + line;
  }
  if (current.body.trim()) sections.push(current);

  // 2) Group paragraphs inside sections up to maxChars.
  const chapters: NarrationChapter[] = [];
  for (const section of sections) {
    const paragraphs = section.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    const pieces: string[] = [];
    let buf = '';
    for (const p of paragraphs) {
      if (p.length > maxChars) {
        const parts = splitLongParagraph(p, maxChars);
        if (buf && buf.length < maxChars / 3) {
          // Keep a short lead-in (e.g. a title line) together with the text that follows it.
          parts[0] = `${buf}\n\n${parts[0]}`;
        } else if (buf) {
          pieces.push(buf);
        }
        buf = '';
        pieces.push(...parts);
        continue;
      }
      if (buf && buf.length + p.length + 2 > maxChars) {
        pieces.push(buf);
        buf = '';
      }
      buf = buf ? `${buf}\n\n${p}` : p;
    }
    if (buf) pieces.push(buf);

    // A short single-line first paragraph ("El faro.") names the section; it is still read aloud.
    const lead = paragraphs[0];
    const implicitTitle =
      !section.title && lead && lead.length <= 60 && !lead.includes('\n') && paragraphs.length > 1
        ? lead.replace(/[.:]+$/, '').trim()
        : null;
    if (implicitTitle) section.title = implicitTitle;

    let searchFrom = section.offset;
    pieces.forEach((piece, i) => {
      const probe = piece.slice(0, Math.min(40, piece.length));
      const found = text.indexOf(probe, searchFrom);
      const startChar = found >= 0 ? found : searchFrom;
      const endChar = Math.min(text.length, startChar + piece.length);
      searchFrom = endChar;
      const n = chapters.length + 1;
      const title =
        section.title && i === 0
          ? section.title
          : section.title
            ? `${section.title} (${i + 1})`
            : `Capítulo ${n}`;
      chapters.push({ index: chapters.length, title, text: piece, startChar, endChar });
    });
  }
  return chapters;
}

/** Chapter that contains a character offset (for resuming legacy progressCharIndex). */
export function chapterForCharIndex(chapters: NarrationChapter[], charIndex: number): number {
  if (!chapters.length) return 0;
  for (let i = chapters.length - 1; i >= 0; i--) {
    if (charIndex >= chapters[i].startChar) return i;
  }
  return 0;
}

/** Approximate character offset for a playback position (keeps the legacy % progress meaningful). */
export function charIndexForPosition(chapters: NarrationChapter[], chapterIndex: number, fraction: number): number {
  const ch = chapters[chapterIndex];
  if (!ch) return 0;
  const f = Math.max(0, Math.min(1, fraction));
  return Math.round(ch.startChar + (ch.endChar - ch.startChar) * f);
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
