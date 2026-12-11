import type { TextRun } from '@/types';

export interface TextLineSegment {
  text: string;
  color?: string;
}

export interface TextLine {
  segments: TextLineSegment[];
  text: string;
  width: number;
}

function mergeRuns(runs: TextRun[]): TextRun[] {
  const sorted = [...runs].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: TextRun[] = [];
  for (const run of sorted) {
    const previous = merged[merged.length - 1];
    if (previous && previous.color === run.color && previous.end >= run.start) {
      previous.end = Math.max(previous.end, run.end);
    } else {
      merged.push({ ...run });
    }
  }
  return merged;
}

export function normalizeRuns(runs: TextRun[] | undefined, textLength: number): TextRun[] {
  if (!runs?.length) return [];
  const normalized: TextRun[] = [];
  for (const run of runs) {
    const start = Math.max(0, Math.min(textLength, Math.floor(run.start)));
    const end = Math.max(start, Math.min(textLength, Math.ceil(run.end)));
    if (end > start) normalized.push({ start, end, color: run.color });
  }
  return mergeRuns(normalized);
}

/**
 * Moves colour runs along with an edit, so colours stay on the same characters
 * after text is typed or deleted before or inside them.
 */
export function shiftRuns(runs: TextRun[] | undefined, previous: string, next: string): TextRun[] {
  if (!runs?.length) return [];
  const limit = Math.min(previous.length, next.length);
  let prefix = 0;
  while (prefix < limit && previous[prefix] === next[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < limit - prefix &&
    previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
  )
    suffix += 1;
  const oldEnd = previous.length - suffix;
  const delta = next.length - previous.length;
  const mapStart = (index: number) =>
    index < prefix ? index : index >= oldEnd ? index + delta : prefix;
  const mapEnd = (index: number) =>
    index <= prefix ? index : index >= oldEnd ? index + delta : prefix;
  return normalizeRuns(
    runs.map((run) => ({ ...run, start: mapStart(run.start), end: mapEnd(run.end) })),
    next.length,
  );
}

export function runColorAt(
  runs: TextRun[] | undefined,
  textLength: number,
  index: number,
  fallback: string,
): string {
  const normalized = normalizeRuns(runs, textLength);
  const run = normalized.find((item) => index >= item.start && index < item.end);
  return run?.color ?? fallback;
}

/** Replaces the color of [start, end) and keeps the rest of the runs intact. */
export function applyColorToRange(
  text: string,
  runs: TextRun[] | undefined,
  start: number,
  end: number,
  color: string,
): TextRun[] {
  const length = text.length;
  const from = Math.max(0, Math.min(length, Math.floor(start)));
  const to = Math.max(from, Math.min(length, Math.ceil(end)));
  if (to <= from) return normalizeRuns(runs, length);

  const next: TextRun[] = [];
  for (const run of normalizeRuns(runs, length)) {
    if (run.end <= from || run.start >= to) {
      next.push(run);
      continue;
    }
    if (run.start < from) next.push({ start: run.start, end: from, color: run.color });
    if (run.end > to) next.push({ start: to, end: run.end, color: run.color });
  }
  next.push({ start: from, end: to, color });
  return mergeRuns(next);
}

export function selectionColor(
  text: string,
  runs: TextRun[] | undefined,
  fallback: string,
  start: number,
  end: number,
): string {
  if (end <= start) return fallback;
  let color: string | null = null;
  for (let index = start; index < end; index += 1) {
    const current = runColorAt(runs, text.length, index, fallback);
    if (color === null) color = current;
    else if (color !== current) return fallback;
  }
  return color ?? fallback;
}

export interface TextSpan {
  text: string;
  color: string;
  start: number;
  end: number;
}

/** Splits text into contiguous same-color spans, covering the whole string. */
export function textSpans(text: string, runs: TextRun[] | undefined, fallback: string): TextSpan[] {
  const normalized = normalizeRuns(runs, text.length);
  const spans: TextSpan[] = [];
  let index = 0;
  let runIndex = 0;
  for (const char of Array.from(text)) {
    const length = char.length;
    while (runIndex < normalized.length && normalized[runIndex]!.end <= index) {
      runIndex += 1;
    }
    const run = normalized[runIndex];
    const color = run && index >= run.start && index < run.end ? run.color : fallback;
    const previous = spans[spans.length - 1];
    if (previous && previous.color === color) {
      previous.text += char;
      previous.end += length;
    } else {
      spans.push({ text: char, color, start: index, end: index + length });
    }
    index += length;
  }
  return spans;
}

function segmentRange(
  text: string,
  runs: TextRun[],
  fallback: string,
  start: number,
  end: number,
): TextLineSegment[] {
  const segments: TextLineSegment[] = [];
  for (let index = start; index < end; index += 1) {
    const color = runColorAt(runs, text.length, index, fallback);
    const char = text[index] ?? '';
    const previous = segments[segments.length - 1];
    if (previous && previous.color === color) previous.text += char;
    else segments.push({ text: char, color });
  }
  return segments;
}

interface Word {
  text: string;
  start: number;
  end: number;
}

/** Drops emoji variation selectors so the bundled monochrome emoji font is used. */
export function stripVariationSelectors(value: string): string {
  return value.replace(/\uFE0F/g, '');
}

function graphemes(value: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(value), (item) => item.segment);
  }
  return Array.from(value);
}

function splitWideWord(word: Word, limit: number, measure: (value: string) => number): Word[] {
  if (measure(word.text.trimEnd()) <= limit) return [word];
  const chunks: Word[] = [];
  let chunk = '';
  let chunkStart = word.start;
  let offset = 0;
  for (const char of graphemes(word.text)) {
    if (chunk && char.trim() && measure(chunk + char) > limit) {
      chunks.push({ text: chunk, start: chunkStart, end: word.start + offset });
      chunkStart = word.start + offset;
      chunk = '';
    }
    chunk += char;
    offset += char.length;
  }
  if (chunk) chunks.push({ text: chunk, start: chunkStart, end: word.end });
  return chunks;
}

function trailingSpaceLength(value: string): number {
  return value.length - value.trimEnd().length;
}

/**
 * Word-wraps text while keeping per-character colors. The measure callback is
 * injected so the same layout is used by Canvas and by unit tests.
 */
export function wrapTextWithRuns(
  text: string,
  runs: TextRun[] | undefined,
  maxWidth: number,
  measure: (value: string) => number,
  color: string,
): TextLine[] {
  const normalized = normalizeRuns(runs, text.length);
  const lines: TextLine[] = [];
  const limit = Math.max(1, maxWidth);
  const paragraphs = text.split('\n');
  let paragraphStart = 0;

  for (const paragraph of paragraphs) {
    const words: Word[] = [];
    const pattern = /\S+\s*/g;
    let match = pattern.exec(paragraph);
    while (match) {
      const start = paragraphStart + match.index;
      const value = match[0];
      words.push({ text: value, start, end: start + value.length });
      match = pattern.exec(paragraph);
    }

    const tokens = words.flatMap((word) => splitWideWord(word, limit, measure));
    if (!tokens.length) {
      lines.push({ segments: [], text: '', width: 0 });
    } else {
      let lineText = '';
      let lineStart = tokens[0]!.start;
      let lineEnd = tokens[0]!.start;
      const pushLine = () => {
        const visible = lineText.trimEnd();
        lines.push({
          segments: segmentRange(
            text,
            normalized,
            color,
            lineStart,
            lineEnd - trailingSpaceLength(lineText),
          ),
          text: visible,
          width: measure(visible),
        });
      };
      for (const token of tokens) {
        if (lineText && measure((lineText + token.text).trimEnd()) > limit) {
          pushLine();
          lineText = '';
          lineStart = token.start;
        }
        lineText += token.text;
        lineEnd = token.end;
      }
      pushLine();
    }
    paragraphStart += paragraph.length + 1;
  }

  return lines;
}
