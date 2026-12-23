import { extractWordSpans } from "./text";

const TARGET_CHUNK_WORDS = 25;
const MAX_SINGLE_CHUNK_WORDS = 28;

const SENTENCE_TERMINATORS = new Set<string>([".", "?", "!", "？", "！", "।", "॥"]);
const CLOSING_PUNCT = new Set<string>(['"', "'", "”", "’", ")", "]"]);
const PAUSE_PUNCT = new Set<string>([",", ";", ":"]);
const DIGIT_RE = /^[0-9]$/;
const WHITESPACE_RE = /\s/;

function splitByPunctuation(transcript: string): { start: number; end: number }[] {
  const segments: { start: number; end: number }[] = [];
  let segStart = 0;
  let i = 0;

  while (i < transcript.length) {
    const ch = transcript[i];

    if (ch === "\n") {
      if (i > segStart) {
        segments.push({ start: segStart, end: i });
      }
      while (i < transcript.length && (transcript[i] === "\n" || transcript[i] === "\r")) {
        i += 1;
      }
      segStart = i;
      continue;
    }

    if (SENTENCE_TERMINATORS.has(ch)) {
      // Do not split decimals like 0.68 or 1.5.
      if (
        ch === "." &&
        i > 0 &&
        i + 1 < transcript.length &&
        DIGIT_RE.test(transcript[i - 1]) &&
        DIGIT_RE.test(transcript[i + 1])
      ) {
        i += 1;
        continue;
      }

      let end = i + 1;
      while (end < transcript.length && SENTENCE_TERMINATORS.has(transcript[end])) {
        end += 1;
      }
      while (end < transcript.length && CLOSING_PUNCT.has(transcript[end])) {
        end += 1;
      }

      // Require end-of-string or whitespace after a period so tokens like "p.4" stay intact;
      // question marks, exclamation marks, and dandas always end sentences.
      const atBoundary = end >= transcript.length || WHITESPACE_RE.test(transcript[end]);
      if (ch === "." && !atBoundary) {
        i = end;
        continue;
      }

      segments.push({ start: segStart, end });
      segStart = end;
      i = end;
      continue;
    }

    i += 1;
  }

  if (segStart < transcript.length) {
    segments.push({ start: segStart, end: transcript.length });
  }

  return segments;
}

function trimSliceBounds(text: string, start: number, end: number): { start: number; end: number } | null {
  let s = start;
  let e = end;
  while (s < e && WHITESPACE_RE.test(text[s])) s += 1;
  while (e > s && WHITESPACE_RE.test(text[e - 1])) e -= 1;
  if (s >= e) return null;
  return { start: s, end: e };
}

function splitLongSegment(transcript: string, start: number, end: number): string[] {
  const trimmed = trimSliceBounds(transcript, start, end);
  if (!trimmed) return [];

  const segmentText = transcript.slice(trimmed.start, trimmed.end);
  const words = extractWordSpans(segmentText);
  if (words.length <= MAX_SINGLE_CHUNK_WORDS) {
    return [segmentText];
  }

  const pieces: string[] = [];
  let wordOffset = 0;

  while (wordOffset < words.length) {
    const remaining = words.length - wordOffset;
    if (remaining <= MAX_SINGLE_CHUNK_WORDS) {
      const sliceStart = wordOffset === 0 ? 0 : words[wordOffset].start;
      const slice = segmentText.slice(sliceStart).trim();
      if (slice.length > 0) pieces.push(slice);
      break;
    }

    const chunkCount = Math.max(2, Math.round(remaining / TARGET_CHUNK_WORDS));
    const idealLen = Math.ceil(remaining / chunkCount);
    const minCut = Math.max(1, idealLen - 6);
    const maxCut = Math.min(remaining - 1, idealLen + 5);

    // Prefer a natural pause (comma, semicolon, colon) near the target length.
    let cutLen = idealLen;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let k = minCut; k <= maxCut; k += 1) {
      const endPos = words[wordOffset + k - 1].end;
      if (endPos < segmentText.length && PAUSE_PUNCT.has(segmentText[endPos])) {
        const dist = Math.abs(k - idealLen);
        if (dist < bestDist) {
          bestDist = dist;
          cutLen = k;
        }
      }
    }

    const sliceStart = wordOffset === 0 ? 0 : words[wordOffset].start;
    let sliceEnd = words[wordOffset + cutLen - 1].end;
    if (sliceEnd < segmentText.length && PAUSE_PUNCT.has(segmentText[sliceEnd])) {
      sliceEnd += 1;
    }

    const slice = segmentText.slice(sliceStart, sliceEnd).trim();
    if (slice.length > 0) {
      pieces.push(slice);
    }
    wordOffset += cutLen;
  }

  return pieces;
}

export function splitSentences(transcript: string): string[] {
  if (transcript.trim().length === 0) {
    return [];
  }

  const rawSegments = splitByPunctuation(transcript);
  const result: string[] = [];

  for (const seg of rawSegments) {
    const pieces = splitLongSegment(transcript, seg.start, seg.end);
    for (const piece of pieces) {
      result.push(piece);
    }
  }

  return result;
}

export function isVerbatim(span: string, transcript: string): boolean {
  if (span.length === 0 || span.trim().length === 0 || transcript.length === 0) {
    return false;
  }
  return (
    transcript.includes(span) ||
    transcript.normalize("NFC").includes(span.normalize("NFC"))
  );
}
