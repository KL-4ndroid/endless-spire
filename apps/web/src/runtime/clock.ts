import { TICK_HZ } from '../core/adapter.ts';
export const STEP_MS = 1000 / TICK_HZ;
/** Presentation scheduler. Retain active-time backlog; explicit suspension discards wall time only. */
export class FixedClock {
  #debt = 0;
  reset(): void { this.#debt = 0; }
  advance(deltaMs: number, step: () => boolean): number {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) throw new RangeError('Invalid frame delta');
    this.#debt += deltaMs;
    let count = 0;
    while (this.#debt + 1e-8 >= STEP_MS && count < 5) {
      this.#debt = Math.max(0, this.#debt - STEP_MS);
      count++;
      if (!step()) { this.reset(); break; }
    }
    return count;
  }
}
