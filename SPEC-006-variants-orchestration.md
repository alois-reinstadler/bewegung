# SPEC-006 — Variants, orchestration, and animation controls

Status: implementation-ready target contract  
Release: R1  
Canonical coverage: orchestration substrate for scenarios 2, 5–7, 26

## Context, goals, and non-goals

Variants provide named target resolution, context inheritance, gesture overlays, exit data, and parent/child timing. Motion remains responsible for target animation and generators. Goals are typed custom data, deterministic inheritance, arrays of labels, stagger/delay/`when`, imperative controls, exit critical-path export, interruption, and nested cleanup. Non-goals are child snippet enumeration, DOM ordering after disconnection, animation math, or an independent timeline engine.

## Public TypeScript surface

```ts
import type { AnimationPlaybackControls, TargetAndTransition, Transition } from 'motion';

export type VariantLabel = string | readonly string[];
export interface VariantContext<TCustom = unknown> {
	custom: TCustom | undefined;
	current: VariantLabel | undefined;
	initial: VariantLabel | false | undefined;
	isPresent: boolean;
}

export type VariantResolver<TCustom = unknown> = (
	custom: TCustom,
	context: Readonly<VariantContext<TCustom>>
) => TargetAndTransition;
export type VariantDefinition<TCustom = unknown> = TargetAndTransition | VariantResolver<TCustom>;
export type Variants<TCustom = unknown> = Readonly<Record<string, VariantDefinition<TCustom>>>;

export type OrchestrationTransition = Transition & {
	when?: false | 'beforeChildren' | 'afterChildren';
	delayChildren?: number;
	staggerChildren?: number;
	staggerDirection?: 1 | -1;
};

export interface VariantProps<TCustom = unknown> {
	variants?: Variants<TCustom>;
	initial?: false | VariantLabel | TargetAndTransition;
	animate?: VariantLabel | TargetAndTransition | AnimationControls;
	exit?: VariantLabel | TargetAndTransition;
	custom?: TCustom;
	inherit?: boolean;
}

export interface AnimationStartOptions {
	transitionOverride?: Transition;
	custom?: unknown;
}

export interface AnimationControls {
	start(
		definition: VariantLabel | TargetAndTransition,
		options?: AnimationStartOptions
	): Promise<void>;
	set(definition: string | TargetAndTransition): void;
	stop(): void;
	mount(subscriber: AnimationControlsSubscriber): () => void;
}

export interface AnimationControlsSubscriber {
	start(
		definition: VariantLabel | TargetAndTransition,
		options?: AnimationStartOptions
	): Promise<void>;
	set(definition: string | TargetAndTransition): void;
	stop(): void;
}

export function animationControls(): AnimationControls;
export function useAnimationControls(): AnimationControls;
export const useAnimation: typeof useAnimationControls;

export function stagger(
	duration?: number,
	options?: {
		startDelay?: number;
		from?: 'first' | 'last' | 'center' | number;
		ease?: import('motion').Easing;
	}
): (index: number, total: number) => number;
```

Component generics propagate `TCustom`; untyped variant resolvers receive `unknown`, requiring narrowing. No public callback silently widens custom data.

## Svelte usage

```svelte
<script lang="ts">
	import { motion, type Variants } from '@humanspeak/svelte-motion';
	let open = $state(false);
	const listVariants: Variants<number> = {
		closed: { opacity: 0 },
		open: (offset) => ({
			opacity: 1,
			y: offset,
			transition: { when: 'beforeChildren', staggerChildren: 0.06 }
		})
	};
</script>

<motion.ul variants={listVariants} custom={8} initial="closed" animate={open ? 'open' : 'closed'}>
	<motion.li variants={{ closed: { opacity: 0 }, open: { opacity: 1 } }}>Erster Eintrag</motion.li>
	<motion.li variants={{ closed: { opacity: 0 }, open: { opacity: 1 } }}>Zweiter Eintrag</motion.li>
</motion.ul>
```

Imperative controls:

```svelte
<script lang="ts">
	import { motion, useAnimationControls } from '@humanspeak/svelte-motion';
	const controls = useAnimationControls();
	async function highlight() {
		await controls.start({ scale: 1.04 });
		await controls.start({ scale: 1 });
	}
</script>

<motion.div animate={controls}>Status</motion.div>
<button onclick={highlight}>Hervorheben</button>
```

## Resolution, ownership, and state machine

Each visual element owns one variant node. Context follows connected motion ancestry and contains labels/custom/initial/presence generation, not component internals. `inherit={false}` starts a new label boundary. Local named definitions override lookup for that node; labels still propagate to registered descendants in stable connected order.

Resolution order is: MotionConfig transition, parent label/context, local definition, local custom resolver, per-property transition, gesture/drag/presence channel override. Arrays resolve left-to-right with later target keys winning and transition objects merged by Motion's supported semantics.

```text
UNRESOLVED -> RESOLVED(generation, target graph)
RESOLVED -> SCHEDULED(parent/child critical path)
SCHEDULED -> RUNNING
RUNNING -> COMPLETE
RUNNING -- new label/control/gesture --> INTERRUPTED -> RESOLVED
any -- detach/HMR --> CANCELLED
```

The orchestration graph contains node start dependencies and delays; it does not animate itself. Motion controls for each node start at computed offsets on the single frame scheduler. SPEC-001 consumes the same resolved graph to calculate finite exit holds, so actual animation and retention cannot use different repeat/stagger/`when` semantics.

## Scheduling and phase contract

Variant lookup, function evaluation, merge, and orchestration graph construction are COMPUTE and perform no DOM access. Starts enqueue on Motion UPDATE; visual element writes occur in WRITE. Parent completion waits for the scheduled descendant set captured for that generation. Late children join the next generation, never extend an already resolved exit unpredictably.

Stagger order uses SPEC-001 connected ranks, retained during exit. It never sorts disconnected nodes solely with `compareDocumentPosition`.

## Interruption, cancellation, and velocity continuity

On new labels or controls, each affected property samples its current Motion value and velocity, cancels only the superseded channel, and retargets. Unaffected properties continue. Descendant schedules not yet started are cancelled without start callbacks. Started descendants receive interruption state and preserve velocity. `stop()` freezes current values; `set()` jumps and resets velocity intentionally.

Controls fan out to a snapshot of mounted subscribers. A subscriber mounted during an in-flight start receives the latest resolved target via `set` but does not delay that promise. Unmount settles its participation. Promises complete once all captured subscribers finish; a replaced start settles the old promise as cancelled according to the imperative error policy, never hangs.

## SSR, hydration, async forks, and HMR

SSR resolves pure initial/animate variants and custom functions. Variant functions must be deterministic and browser-global-free; thrown errors flow to `<svelte:boundary>`/SSR error handling. `initial={false}` resolves animate. Hydration reuses the resolved server target and does not replay it.

Pending forks build no committed ancestry or subscriber set. Discarded forks invoke no resolver side effects beyond ordinary render evaluation and start no controls. Committed forks register in connected order and join the commit generation. HMR cancels graphs, detaches controls/context, invalidates promises, and prevents old descendant completions from settling new graphs.

## Reduced motion and accessibility

Reduced motion preserves label resolution and orchestration callback order but collapses durations/delays/staggers to one deterministic microtask and terminal values. It does not suppress semantic state changes. Applications must not rely on stagger order to communicate list order; DOM order and labels remain authoritative. Variant-driven hiding uses appropriate `hidden`, `inert`, or ARIA application state rather than opacity alone.

## Failure modes and diagnostics

| Condition                                        | Behavior                                         | Diagnostic                          |
| ------------------------------------------------ | ------------------------------------------------ | ----------------------------------- |
| missing label                                    | ignore that label for node, continue descendants | `PRESENCE_VARIANT_MISSING`          |
| resolver throws                                  | cancel generation, surface through boundary      | `PRESENCE_VARIANT_RESOLVER_ERROR`   |
| inheritance cycle                                | break at repeated node                           | `PRESENCE_VARIANT_CYCLE`            |
| negative delay creating pre-start before capture | clamp to captured generation origin              | `PRESENCE_VARIANT_NEGATIVE_DELAY`   |
| infinite exit repeat                             | normalize per SPEC-001                           | `PRESENCE_EXIT_INFINITE_NORMALIZED` |
| stale descendant completion                      | ignore                                           | `PRESENCE_STALE_COMPLETION`         |

## Package, bundle, and version requirements

Variants depend on Motion types/generators, motion values, and a logical parent context. They do not depend on DOM projection, gestures, or Kit. Basic direct-target animation can tree-shake variant graph/orchestration code. Controls live in a separate importable module and contain no DOM globals.

Supported Svelte floor is `5.56.10`; public context and lifecycle APIs suffice. No private effects/batches are imported. Async projection timing remains separately blocked and does not block pure variant orchestration.

## Deterministic acceptance tests

Use fake clock/frame scheduler. Cover label arrays, typed custom functions, inheritance boundaries, dynamic children, negative/zero delays, both stagger directions, `beforeChildren`/`afterChildren`/overlap, repeats, controls fan-out/mount/unmount, per-property interruption and velocity, stop/freeze/set, presence exit critical-path equality, reduced motion, SSR/hydration, committed/discarded forks, nested boundary errors, and HMR. Integration satisfies scenarios 2, 5, 6, 7, and 26 without sleeps.
