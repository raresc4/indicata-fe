import { diffArrays } from 'diff';

import { VersionDiffSegment } from './indicator-api.service';

function splitLines(text: string): readonly string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function diffLines(fromText: string, toText: string): readonly VersionDiffSegment[] {
  const from = [...splitLines(fromText)];
  const to = [...splitLines(toText)];
  const changes = diffArrays(from, to);
  const segments: VersionDiffSegment[] = [];
  for (const change of changes) {
    const kind: VersionDiffSegment['kind'] = change.added
      ? 'added'
      : change.removed
        ? 'removed'
        : 'unchanged';
    for (const text of change.value) {
      segments.push({ kind, text });
    }
  }
  return segments;
}
