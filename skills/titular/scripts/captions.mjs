// Reads captions into words with start and end times: [{t, a, b}].
import {readFileSync} from 'node:fs';

const seconds = (s) => s.replace(',', '.').split(':').reduce((a, x) => a * 60 + Number(x), 0);

/** Subtitle files only time whole lines, so each word gets a share of the line that matches its length. */
function spread(text, a, b) {
  const words = text.replace(/<[^>]+>|\{\\[^}]*\}/g, '').split(/\s+/).filter(Boolean), total = words.reduce((n, w) => n + w.length + 2, 0);
  let t = a;
  return words.map((w) => { const from = t; t += ((b - a) * (w.length + 2)) / total; return {t: w, a: from, b: t}; });
}

export function parseCaptions(raw, name = 'captions') {
  let words;
  if (/^\s*[[{]/.test(raw)) {
    const j = JSON.parse(raw), list = Array.isArray(j) ? j : j.words ?? j.segments ?? [];
    words = list.flatMap((x) => {
      const text = x.word ?? x.text ?? x.t, ms = x.startMs !== undefined, a = ms ? x.startMs / 1000 : x.start ?? x.a, b = ms ? x.endMs / 1000 : x.end ?? x.b;
      if (x.words?.length) return x.words.map((w) => ({t: (w.word ?? w.text).trim(), a: w.start, b: w.end}));
      if (typeof text !== 'string') return [];
      return Number.isFinite(a) && Number.isFinite(b) ? spread(text, a, b) : [{t: text.trim(), a, b}];
    });
    // Some aligners leave numbers without a time. Those words borrow it from their neighbours.
    words.forEach((w, i) => { w.a ??= words[i - 1]?.b ?? 0; w.b ??= words.slice(i + 1).find((x) => x.a !== undefined)?.a ?? w.a + 0.3; });
  } else {
    words = raw.replace(/\r/g, '').split(/\n\s*\n/).flatMap((block) => {
      const lines = block.trim().split('\n'), i = lines.findIndex((l) => l.includes('-->'));
      if (i < 0) return [];
      const [a, b] = lines[i].split('-->').map((x) => seconds(x.trim().split(/\s/)[0]));
      const ws = spread(lines.slice(i + 1).join(' '), a, b);
      if (ws.length > 1) ws.at(-1).end = true; // files with one word per entry are still grouped
      return ws;
    });
  }
  words = words.filter((w) => w.t);
  if (!words.length) throw new Error(`${name}: no captions found. Use .srt, .vtt, or .json with word times`);
  if (words.some((w) => !Number.isFinite(w.a) || !Number.isFinite(w.b))) throw new Error(`${name}: some words have no valid time`);
  return words.sort((x, y) => x.a - y.a);
}

export const readCaptions = (file) => parseCaptions(readFileSync(file, 'utf8'), file);
