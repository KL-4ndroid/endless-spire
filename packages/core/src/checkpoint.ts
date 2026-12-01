/** JSON boundary for combat checkpoints; no storage or platform dependency. */
export const CHECKPOINT_VERSION = 1;
export const MAX_CHECKPOINT_CHARS = 2_000_000;
export const MAX_CHECKPOINT_TICK = 1_000_000_000;

export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RangeError(`Invalid checkpoint: ${message}`);
}
export function safeInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}
export function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
/** Canonical JSON for exact content matching, not a cryptographic signature. */
export function canonical(value: unknown, depth = 0): string {
  check(depth <= 24, 'nesting');
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') { check(Number.isFinite(value), 'number'); return JSON.stringify(value); }
  if (Array.isArray(value)) return '[' + value.map(v => canonical(v, depth + 1)).join(',') + ']';
  check(object(value), 'JSON object');
  return '{' + Object.keys(value).filter(k => value[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k], depth + 1)).join(',') + '}';
}
export function version(value: unknown): asserts value is string {
  check(typeof value === 'string' && value.length > 0 && value.length <= 128, 'content version');
}
export function parseCheckpoint(text: string, maxChars = MAX_CHECKPOINT_CHARS): Record<string, unknown> {
  check(typeof text === 'string' && text.length <= maxChars, 'size');
  const parsed: unknown = JSON.parse(text);
  check(object(parsed), 'envelope');
  return parsed;
}
