export const BULLET_PREFIX = '• ';

const BULLET_LINE_RE = /^(\s*)[•\-*]\s+/;

export const VISION_BOARD_EMOJIS = [
  '✨', '🤍', '🌸', '🌿', '☀️', '🌙', '⭐', '💫',
  '📚', '🎨', '☕', '✈️', '🧘', '🏃', '🎵', '📷',
  '💖', '🔥', '🎯', '✅', '🎉', '💌', '🕯️', '🫶',
  '🌊', '🏔️', '🌻', '🍂', '🌈', '🦋', '🍀', '🍵',
] as const;

export function hasBullets(text: string): boolean {
  const nonEmpty = text.split('\n').filter((line) => line.trim().length > 0);
  if (nonEmpty.length === 0) return false;
  return nonEmpty.every((line) => BULLET_LINE_RE.test(line));
}

export function toggleBulletLines(text: string): string {
  if (text.trim().length === 0) return BULLET_PREFIX;
  const lines = text.split('\n');
  if (hasBullets(text)) {
    return lines.map((line) => line.replace(BULLET_LINE_RE, '$1')).join('\n');
  }
  return lines
    .map((line) => {
      if (line.trim().length === 0 || BULLET_LINE_RE.test(line)) return line;
      return `${BULLET_PREFIX}${line}`;
    })
    .join('\n');
}

export function continueBulletOnNewline(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): { value: string; cursor: number } | null {
  const lineStart = value.lastIndexOf('\n', Math.max(0, selectionStart - 1)) + 1;
  const beforeCursor = value.slice(lineStart, selectionStart);
  const match = beforeCursor.match(/^(\s*)([•\-*]\s+)(.*)$/);
  if (!match) return null;

  const indent = match[1];
  const marker = match[2];
  const contentAfterMarker = match[3];

  // Pressing Shift+Enter on an empty bullet line cleanly exits the list
  if (contentAfterMarker.trim().length === 0) {
    const nextValue = value.slice(0, lineStart) + value.slice(selectionEnd);
    return { value: nextValue, cursor: lineStart };
  }

  const insert = `\n${indent}${marker}`;
  const nextValue = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
  return { value: nextValue, cursor: selectionStart + insert.length };
}
