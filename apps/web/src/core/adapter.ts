import { TICKS_PER_SECOND } from '../../../../packages/core/src/index.ts';
import { TowerRun } from '../../../../packages/core/src/tower.ts';
import type { ArenaCommand } from '../../../../packages/core/src/arena.ts';
import type { CompiledBuild } from '../../../../packages/core/src/build.ts';

export const CORE_BASELINE = 'a37bb1c45bfa6572e6c7e78b91539e583c1c4165' as const;
export const TICK_HZ = TICKS_PER_SECOND;
export type Point = Readonly<{ x: number; y: number }>;
export type PlayerInput = Readonly<{ movement?: Point; cast?: ArenaCommand }>;
type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;
export type TowerView = DeepReadonly<ReturnType<TowerRun['snapshot']>>;
export type TickResult = DeepReadonly<ReturnType<TowerRun['step']>>;

/** Presentation boundary only; TowerRun is the sole authority. One tick per call. */
export class CoreAdapter {
  readonly #run: TowerRun;
  constructor(seed: number) { this.#run = new TowerRun(seed); }
  snapshot(): TowerView { return this.#run.snapshot(); }
  startFloor(build: CompiledBuild): TowerView { return this.#run.startFloor(build); }
  step(input: PlayerInput = {}): TickResult {
    return this.#run.step(input.cast, input.movement);
  }
  advance(): TowerView { return this.#run.advance(); }
  restart(seed: number): TowerView { return this.#run.restart(seed); }
}
