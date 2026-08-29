# SPEC-009 — SSR, hydration, async boundaries/forks, HMR, diagnostics, and types

Status: implementation-ready cross-cutting contract  
Releases: R1 baseline; R2 async/HMR hardening  
Owns canonical scenarios: 22–26

## Context, goals, and non-goals

This specification defines runtime behavior that every feature must obey and the public capability/diagnostic surface that makes degradations inspectable. Goals are deterministic SSR styles, hydration adoption, `initial={false}`, async boundary/fork isolation, HMR teardown, reduced-motion policy, accessible fallback, zero-diagnostic public types, and privacy-safe errors. Non-goals are an alternate renderer, serializing live animation state, patching Svelte, swallowing application errors, or promising Svelte 6 compatibility before conformance.

## Public TypeScript surface

```ts
export type ProjectionLifecycleCapability =
	'automatic-commit-hook' | 'bounded-observer' | 'explicit-transaction' | 'disabled';

export interface MotionRuntimeCapabilities {
	svelteVersion: string;
	supported: boolean;
	projectionLifecycle: ProjectionLifecycleCapability;
	viewTransitions: boolean;
	webAnimations: boolean;
	intersectionObserver: boolean;
	resizeObserver: boolean;
	reducedMotion: boolean;
	asyncMode: 'unavailable' | 'available' | 'active';
}

export type MotionDiagnosticLevel = 'info' | 'warning' | 'error';
export interface MotionDiagnostic {
	code: `PRESENCE_${string}`;
	level: MotionDiagnosticLevel;
	message: string;
	generation?: number;
	details?: Readonly<Record<string, string | number | boolean | null>>;
	documentation?: string;
}

export interface MotionDiagnosticsOptions {
	strict?: boolean;
	onDiagnostic?: (diagnostic: MotionDiagnostic) => void;
	deduplicate?: boolean;
}

export interface OptimizedAppearOptions {
	id: string;
	property: 'opacity' | 'transform';
	initial: string | number;
	target: string | number;
	duration: number;
	delay?: number;
	easing?: string;
}

export interface OptimizedAppearData {
	attribute: string;
	value: string;
	style: string;
}

export interface ReducedMotionState {
	readonly current: boolean;
	subscribe(run: (reduced: boolean) => void): () => void;
}

export function getMotionRuntimeCapabilities(): Readonly<MotionRuntimeCapabilities>;
export function configureMotionDiagnostics(options: MotionDiagnosticsOptions): () => void;
export function useReducedMotion(): ReducedMotionState;
export function useReducedMotionConfig(): ReducedMotionState;
export function createOptimizedAppearData(options: OptimizedAppearOptions): OptimizedAppearData;
export function startOptimizedAppearAnimation(
	element: Element,
	options: OptimizedAppearOptions
): import('motion').AnimationPlaybackControls;
```

Capabilities are snapshots. Components may expose reactive wrappers internally, but feature availability cannot change during SSR. Diagnostic details are scalar and never contain DOM, props, stack traces, URLs with queries, or arbitrary application values.

## Svelte usage

```svelte
<script lang="ts">
	import {
		configureMotionDiagnostics,
		getMotionRuntimeCapabilities
	} from '@humanspeak/svelte-motion';

	const stopDiagnostics = configureMotionDiagnostics({
		strict: import.meta.env.DEV,
		onDiagnostic: (diagnostic) => console.warn(diagnostic.code, diagnostic.message)
	});

	const capabilities = getMotionRuntimeCapabilities();
</script>

{#if capabilities.projectionLifecycle === 'bounded-observer'}
	<p>Layoutanimationen verwenden den kompatiblen Beobachtermodus.</p>
{/if}
```

Applications normally rely on `MotionConfig` from SPEC-003; capability UI is intended for diagnostics/admin surfaces, not per-frame branching.

## SSR rendering contract

Server module evaluation may not access `window`, `document`, `navigator`, media queries, observers, DOM constructors, or animation globals. Pure Motion target/value resolution is allowed. Components emit normal semantic HTML/SVG and deterministic style/attribute strings.

Resolution rules:

- `initial={false}` emits the animate target;
- otherwise serializable `initial` emits initial values and animate becomes the client target;
- inherited variants and MotionConfig resolve on the server;
- Motion values contribute `.get()` at render time;
- geometry-dependent layout/drag/in-view/scroll output is deferred and emits no guessed transform;
- exits never run on the server;
- reduced-motion `always` is deterministic; `user` cannot know client preference and emits the non-animated safe final state unless a nonce-safe optimized-appear handoff explicitly opts in;
- locale-sensitive examples/UI use `Intl` with `de-AT`; internal serialization is locale-independent.

Optimized appear is optional, limited to opacity/transform, CSP nonce-compatible, id-unique, and must hand off exact current value/velocity to Motion. It cannot change semantic visibility or run under reduced motion.

## Hydration state machine

```text
SERVER_SERIALIZED
  -> HYDRATING(adopt DOM styles/attributes, no callbacks)
  -> ATTACHING(create visual element/features)
  -> READY(enable animation/input/observers)
HYDRATING -- mismatch --> ADOPT_CLIENT_FINAL + diagnostic -> READY
```

The binding reads serialized authored/motion styles before its first write, seeds Motion values, and avoids replaying an animation already represented by optimized appear. `initial={false}` never flashes initial state. Hydration mismatches are isolated per root; the library does not intentionally force subtree remount.

## Async `<svelte:boundary>` and fork ownership

All registrations are two-stage:

- provisional: pure configuration/value records owned by a render/fork generation;
- committed: element/listener/observer/frame/presence/projection records visible to the runtime.

Pending forks cannot mutate visible registries, acquire layout/route/drag ownership, invoke animation lifecycle callbacks, start frames, or attach global listeners. Discarded forks destroy provisional values and lazy-feature handles and produce no user callback. A committed fork promotes records once, after actual DOM attachment, under the commit generation.

Presence can retain committed branches with native transitions. Outgoing retained Svelte branches are inert under current Svelte; reactive exit content is not guaranteed, consistent with Phase 0's citation of open issue #16351. Automatic before/after projection for async commits remains blocked until SPEC-012. Bounded observer output is classified as fallback, never a committed-fork equivalence claim.

Async resolver rejection is surfaced through the nearest Svelte boundary after library-owned cleanup. Stale promise resolutions compare generation and perform no writes/callbacks.

## HMR teardown contract

Every root owns a composite disposer registered at attachment. HMR/module teardown executes synchronously in this order:

1. increment generation and close callback admission;
2. resolve/cancel route navigation gates and skip active VT;
3. release pointer capture, drag locks, route/projection/presence ownership;
4. cancel Motion controls, scheduled frame work, exit holds, sequences, inertia;
5. remove temporary transforms, opacity, names, styles, classes, `inert`, and `will-change` that the library owns;
6. detach observers, event listeners, stores, Motion values, contexts, and visual/projection nodes;
7. call public ref callbacks with `null`;
8. allow Svelte replacement DOM.

Disposal is idempotent. Old async completions cannot see a current owner. HMR tests must show listener/observer/frame counts return to baseline and one replacement registration exists.

## Type contract

Public declarations use `unknown` plus narrowing where shape is open. Native tag props/events remain exact. Custom component props/generics survive `motion.create`. Snippet tuple parameters, MotionValue generics, variant custom data, Reorder item type, animation overloads, HTML/SVG refs, and diagnostic code prefixes are preserved.

Release gates are:

- `svelte-check` zero errors and zero warnings in package and type fixtures;
- `tsc --noEmit` zero diagnostics for minimum and current supported TypeScript;
- no public declaration node whose explicit keyword is `any`, including transitive locally authored aliases;
- no `@ts-ignore`; `@ts-expect-error` only in negative fixtures and must be consumed;
- API Extractor-equivalent declaration snapshot (using existing toolchain; no Phase 1 dependency) reviewed per release;
- `publint` and package checks pass.

Upstream Motion declarations may contain their own compatibility types; locally re-exported types are audited and wrapped where they leak unsafe public values.

## Scheduling, cancellation, and velocity

SSR schedules nothing. Hydration attachment completes before animation WRITE. Async promotion enqueues into the single Motion scheduler. HMR cancellation executes before DOM replacement. Diagnostic dispatch occurs after internal cleanup and never inside a geometry WRITE.

Hydration handoff, async retargeting, and optimized appear sample current Motion value/velocity; they do not seed zero when a real velocity exists. Cancellation follows each owning feature spec. Teardown may apply terminal values for DOM safety but starts no replacement animation.

## Reduced motion and accessibility

Global policy precedence is element, nearest MotionConfig, outer MotionConfig, default `user`. `user` tracks `prefers-reduced-motion` after hydration. A change to reduced while animating samples current state, cancels spatial animation, applies terminal semantic state, clears projection/`will-change`, and dispatches interrupted/completed callbacks deterministically. A change away from reduced affects future targets only; it does not replay past enters.

SSR first paint is fully visible and semantically correct. Exiting inert/focus rules are in SPEC-001; route focus in SPEC-004; gestures/reorder in SPEC-007. No fallback duplicates accessible content. Diagnostics shown to users use German strings; library developer diagnostics default to German per repository policy but retain stable English identifiers.

## Failure modes and diagnostics

| Condition                        | Required behavior                              | Diagnostic                          |
| -------------------------------- | ---------------------------------------------- | ----------------------------------- |
| unsupported Svelte               | static final rendering; root features disabled | `PRESENCE_SVELTE_UNSUPPORTED`       |
| hydration style mismatch         | adopt client final per root                    | `PRESENCE_HYDRATION_STYLE_MISMATCH` |
| provisional side effect detected | cancel fork feature                            | `PRESENCE_ASYNC_PROVISIONAL_EFFECT` |
| stale async completion           | ignore                                         | `PRESENCE_STALE_COMPLETION`         |
| incomplete HMR disposal          | strict test failure and forced cleanup         | `PRESENCE_HMR_LEAK`                 |
| browser global during SSR        | fail SSR fixture                               | `PRESENCE_SSR_GLOBAL_ACCESS`        |
| unsafe public declaration        | block publish                                  | `PRESENCE_TYPE_UNSAFE`              |

## Package, bundle, and version requirements

Capability/version policy belongs to the leaf `svelte-compat` boundary and diagnostics to a small core entry. Importing either excludes Motion engines/features where possible. Optimized appear is a separate optional entry. No server import causes side effects.

Initial Svelte range is `>=5.56.10 <6`, with floor/latest/async lanes. `5.57.0` remains compatible but still lacks lifecycle primitives. Svelte 6 support requires explicit matrix success rather than automatic semver inclusion. Motion/Kit/TypeScript peer policy is SPEC-011.

## Deterministic acceptance tests

- Scenario 22: SSR snapshots for direct/variant/value/SVG targets, hydration, optimized handoff, mismatch, `initial={false}`, no globals.
- Scenario 23: pending, committed, discarded, rejected, and superseded boundary/fork generations across every registry.
- Scenario 24: HMR at each presence/projection/drag/scroll/route/value state; counts and styles return to baseline.
- Scenario 25: clean checks, positive/negative generic fixtures, declaration AST scan, package checks.
- Scenario 26: policy precedence, server default, media changes mid-animation, callback order and accessibility state.

All promise, microtask, clock, and frame progression is manually controlled; no sleeps.
