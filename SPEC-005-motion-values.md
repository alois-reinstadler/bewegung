# SPEC-005 — Motion values and reactive value utilities

Status: implementation-ready target contract  
Release: R1  
Canonical coverage: value/velocity substrate for scenarios 5, 7, 16, 22, 24, 26

## Context, goals, and non-goals

This layer gives Motion values Svelte-friendly lifecycle and reactivity while preserving Motion as the value, generator, velocity, and interpolation engine. Goals are declarative and vanilla values, subscriptions, rune/store bridging, springs, transforms, velocity, time, templates, value events, effects, and deterministic disposal. Non-goals are a Svelte spring reimplementation, a second frame loop, component rendering, layout measurement, gestures, or route integration.

## Public TypeScript surface

```ts
import type { Readable } from 'svelte/store';
import type {
	AnimationPlaybackControls,
	MotionValue as CoreMotionValue,
	SpringOptions,
	TransformOptions
} from 'motion';

export type MotionValueEventName =
	'change' | 'animationStart' | 'animationComplete' | 'animationCancel';
export type MotionValueSource<T> = CoreMotionValue<T> | Readable<T> | (() => T);
export type MotionValueChild = string | number | CoreMotionValue<string> | CoreMotionValue<number>;

export interface SvelteMotionValue<T> extends CoreMotionValue<T>, Readable<T> {
	current: T;
	readonly destroyed: boolean;
	destroy(): void;
}

export interface SpringValueOptions extends SpringOptions {
	skipInitialAnimation?: boolean;
}

export interface FollowValueOptions extends SpringValueOptions {
	sourceVelocity?: boolean;
}

export type Transformer<I, O> = (value: I) => O;
export type MultiTransformer<I extends readonly unknown[], O> = (values: I) => O;
export type StyleObject = Readonly<Record<string, string | number | null | undefined>>;
export interface CycleState<T> {
	readonly current: T;
	readonly index: number;
	cycle(nextIndex?: number): void;
}

export function motionValue<T>(initial: T): SvelteMotionValue<T>;
export function useMotionValue<T>(initial: T): SvelteMotionValue<T>;
export function toMotionValue<T>(source: MotionValueSource<T>): SvelteMotionValue<T>;

export function springValue(
	initial: number,
	options?: SpringValueOptions
): SvelteMotionValue<number>;
export function springValue(
	initial: string,
	options?: SpringValueOptions
): SvelteMotionValue<string>;
export function useSpring(
	source: MotionValueSource<number>,
	options?: SpringValueOptions
): SvelteMotionValue<number>;
export function useSpring(
	source: MotionValueSource<string>,
	options?: SpringValueOptions
): SvelteMotionValue<string>;
export function useFollowValue<T extends number | string>(
	source: MotionValueSource<T>,
	options?: FollowValueOptions
): SvelteMotionValue<T>;

export function transformValue<I, O>(
	source: MotionValueSource<I>,
	transform: Transformer<I, O>
): SvelteMotionValue<O>;
export const mapValue: typeof transformValue;
export function useTransform<I, O>(
	source: MotionValueSource<I>,
	transform: Transformer<I, O>
): SvelteMotionValue<O>;
export function useTransform<I extends readonly unknown[], O>(
	sources: { readonly [K in keyof I]: MotionValueSource<I[K]> },
	transform: MultiTransformer<I, O>
): SvelteMotionValue<O>;
export function useTransform<T>(compute: () => T): SvelteMotionValue<T>;
export function useTransform(
	source: MotionValueSource<number>,
	input: readonly number[],
	output: readonly number[],
	options?: TransformOptions<number>
): SvelteMotionValue<number>;
export function useTransform<T>(
	source: MotionValueSource<number>,
	input: readonly number[],
	output: readonly T[],
	options?: TransformOptions<T>
): SvelteMotionValue<T>;

export function useVelocity(source: MotionValueSource<number>): SvelteMotionValue<number>;
export function useTime(id?: string): SvelteMotionValue<number>;
export function useMotionTemplate(
	strings: TemplateStringsArray,
	...values: readonly (string | number | MotionValueSource<string | number>)[]
): SvelteMotionValue<string>;
export function useWillChange(): SvelteMotionValue<string>;
export function useCycle<T>(...items: readonly T[]): CycleState<T>;
export function useCycle<T>(items: () => readonly T[]): CycleState<T>;
export function styleString(input: StyleObject | (() => StyleObject)): string;

export function useMotionValueEvent<T>(
	value: CoreMotionValue<T>,
	event: 'change',
	handler: (latest: T) => void
): () => void;
export function useMotionValueEvent(
	value: CoreMotionValue<unknown>,
	event: Exclude<MotionValueEventName, 'change'>,
	handler: () => void
): () => void;

export type EffectValues = Readonly<
	Record<string, CoreMotionValue<string> | CoreMotionValue<number>>
>;
export function styleEffect(subject: HTMLElement, values: EffectValues): () => void;
export function attrEffect(subject: Element, values: EffectValues): () => void;
export function svgEffect(subject: SVGElement, values: EffectValues): () => void;
export function propEffect(subject: object, values: EffectValues): () => void;

export function animateValue<T>(
	value: CoreMotionValue<T>,
	keyframes: T | readonly T[],
	options?: import('motion').ValueAnimationTransition<T>
): AnimationPlaybackControls;
```

`use*` factories register component teardown; vanilla factories require explicit `destroy()`. Both otherwise have identical value semantics. `.current` reads/writes through `.get()`/`.set()` and is rune-observable without creating a parallel source of truth.

`styleString` serializes stable property order, CSS custom properties, and Motion-supported unit defaults without locale-sensitive number formatting. The legacy `stringifyStyleObject` name may be a one-cycle deprecated alias only. `useCycle` updates a Svelte-observable index and wraps modulo the current item list; it schedules no frame.

## Svelte usage

```svelte
<script lang="ts">
	import { motion, useMotionValue, useSpring, useTransform } from '@humanspeak/svelte-motion';
	const x = useMotionValue(0);
	const smoothX = useSpring(x, { stiffness: 240, damping: 26 });
	const opacity = useTransform(smoothX, [-100, 0, 100], [0.4, 1, 0.4]);
</script>

<motion.div drag="x" style={{ x: smoothX, opacity }}>Ziehen</motion.div>
<output>{Intl.NumberFormat('de-AT').format(Math.round(smoothX.current))}</output>
```

```svelte
<script lang="ts">
	import { useMotionValueEvent } from '@humanspeak/svelte-motion';
	const stop = useMotionValueEvent(x, 'change', (value) => console.log(value));
</script>
```

## Ownership and state machines

A value has exactly one Motion core source and zero or more adapters/subscribers:

```text
ACTIVE(idle|animating)
  -- set/jump --> ACTIVE
  -- start --> ANIMATING
ANIMATING -- retarget --> ANIMATING(current value/velocity)
ANIMATING -- stop --> ACTIVE(frozen)
ACTIVE -- destroy --> DESTROYED
```

Derived values lazily subscribe to sources on first subscriber/component use and unsubscribe on last release. A spring owns one Motion spring control. A source change retargets it; it does not recreate or zero velocity. `.current = value` calls `set` and participates in the same event order.

Event order per sample is core value update, derived computation, Svelte-readable notification, component render enqueue, user `change` listener. Completion/cancel events follow the final change. Destroy is idempotent and dispatches no synthetic change.

## Scheduling, interruption, and velocity

All sampling uses Motion's frame scheduler. `useTime` registers a Motion update callback only while observed; it never creates `requestAnimationFrame`. Derived transforms compute in Motion UPDATE/COMPUTE. DOM effects write in Motion WRITE. Effects may not read geometry or computed style.

Retargeting samples the current value and `getVelocity()` before cancelling the old generator. Spring/follow passes compatible velocity into Motion. Unit-incompatible strings fall back to current value with zero velocity and a diagnostic; they never fabricate cross-unit velocity. `jump` intentionally resets velocity. Presence/projection/drag must share the same value objects so scenarios 5 and 16 observe continuity.

## SSR, hydration, async forks, and HMR

SSR creates pure current values and derived results but starts no frame work. Stores/getters are read once for serializable output. `useTime` is `0` server-side unless initialized by an explicit application value. Hydration adopts current server-rendered values; subscriptions start after component attachment.

Pending forks may allocate pure provisional values but cannot subscribe to DOM/time/frame sources until commit. Discarded forks destroy them. Committed forks activate once. HMR disposal destroys component-owned values, unsubscribes adapters/effects, cancels controls, and clears `will-change`; vanilla values survive only when the application retained them outside the replaced module and owns cleanup.

## Reduced motion and accessibility

Reduced motion is applied by animation callers, not by changing value semantics. A skipped animation still sets the terminal value and dispatches deterministic start/change/complete ordering in one microtask. Time and scroll values remain accurate because they can drive non-visual state; motion components decide whether to animate them.

Values do not add semantics. When displayed, applications format numbers with `Intl` using `de-AT` and avoid announcing per-frame changes in live regions. `will-change` must clear after completion/cancel/HMR; leaving it set is a performance and readability failure.

## Failure modes and diagnostics

| Condition                  | Behavior                                    | Diagnostic                       |
| -------------------------- | ------------------------------------------- | -------------------------------- |
| write/read after destroy   | ignore in production, throw in strict tests | `PRESENCE_VALUE_DESTROYED`       |
| derived cycle              | freeze last stable sample                   | `PRESENCE_VALUE_CYCLE`           |
| incompatible spring units  | jump/retarget with zero velocity            | `PRESENCE_VALUE_UNIT_MISMATCH`   |
| getter throws              | retain last value, rethrow through boundary | `PRESENCE_VALUE_SOURCE_ERROR`    |
| effect subject disconnects | dispose effect                              | `PRESENCE_VALUE_EFFECT_DETACHED` |
| orphan `will-change`       | clear at teardown                           | `PRESENCE_WILL_CHANGE_LEAK`      |

## Package, bundle, and version requirements

This leaf layer depends only on `motion`, `motion-dom` types, and public Svelte store/lifecycle APIs. It has separate `values` and `values/vanilla` entries; vanilla import contains no Svelte component code. A single `motionValue` import excludes springs, scroll, gestures, projection, generated elements, and SvelteKit. Modules are SSR-safe and side-effect-free.

The Svelte floor is `5.56.10`. No private lifecycle is needed. Motion core version is exact-minor tested and peer/range policy is in SPEC-011.

## Deterministic acceptance tests

Use a fake Motion frame driver and fake monotonic time. Test event order, set/jump, spring retarget velocity, derived chains, tuple transforms, store/getter bridging, lazy subscription, explicit/component cleanup, effect WRITE phase, SSR/hydration, discarded/committed forks, HMR, and skip animations. Scenario 5/7/16 integration tests assert that presence, exit estimation, projection, and drag consume the same value/velocity source. No timing test sleeps.
