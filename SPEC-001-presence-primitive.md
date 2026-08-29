# SPEC-001 — Presence primitive

Status: implementation-ready target contract  
Owns canonical scenarios: 1–8; cooperates on 9  
Release: R1

## Context, goals, and non-goals

Svelte already retains the live effect subtree and DOM range while real element transitions/outros run, and resumes the same keyed branch when reversal occurs. This specification turns that supported behavior into Motion presence. The exact Phase 0 evidence is in `FINDINGS.md`: `effects.js:599-629,636-720`, `branches.js:76-163`, and `transitions.js:182-299` for `svelte@5.56.10`.

Goals are live-node exits, true owned wait, pop-layout, finite spring holds, nested completion, connected DOM ordering, same-key re-entry, and deterministic cancellation. Non-goals are opaque snippet enumeration, magical custom-component roots, reactive outgoing Svelte subtrees, infinite retention, route-level shared pixels, or exposing Svelte effects/ranges.

## Public TypeScript surface

The implementation must export declarations equivalent to the following. Public declarations contain no unsafe escape-hatch type.

```ts
import type { Snippet } from 'svelte';
import type { TargetAndTransition, Transition } from 'motion-dom';

export type PresenceMode = 'sync' | 'wait' | 'popLayout';
export type PresenceKey = string | number;
export type PopLayoutAnchorX = 'left' | 'right';
export type PopLayoutAnchorY = 'top' | 'bottom';

export interface PresenceRenderContext<TCustom = unknown> {
	isPresent: boolean;
	generation: number;
	custom: TCustom | undefined;
}

export interface PresenceExitEvent {
	keys: readonly PresenceKey[];
	generation: number;
	reason: 'completed' | 'reentered' | 'cancelled' | 'owner-destroyed';
}

export interface AnimatePresenceProps<TCustom = unknown> {
	present?: boolean;
	mode?: PresenceMode;
	initial?: boolean;
	custom?: TCustom;
	popLayoutAnchorX?: PopLayoutAnchorX;
	popLayoutAnchorY?: PopLayoutAnchorY;
	onExitComplete?: (event: PresenceExitEvent) => void;
	children?: Snippet;
	child?: Snippet<[PresenceRenderContext<TCustom>]>;
}

export interface PresenceChildProps<TCustom = unknown> {
	present: boolean;
	presenceKey: PresenceKey;
	custom?: TCustom;
	onExitComplete?: (event: PresenceExitEvent) => void;
	children: Snippet<[PresenceRenderContext<TCustom>]>;
}

export interface PresenceRemovalControl {
	readonly isPresent: false;
	readonly generation: number;
	safeToRemove(): void;
}

export type UsePresenceState =
	| { readonly isPresent: true; readonly generation: number; readonly safeToRemove: null }
	| PresenceRemovalControl;

export function usePresence(): UsePresenceState;
export function useIsPresent(): boolean;
export function usePresenceData<TCustom = unknown>(): TCustom | undefined;

export interface MotionExitProps {
	presenceKey?: PresenceKey;
	exit?: TargetAndTransition;
	transition?: Transition;
}
```

`safeToRemove()` controls only an owned `PresenceChild`. It is idempotent and cannot extend a native caller-owned Svelte outro. The default `children` path accepts `sync` and `popLayout`. Supplying `mode="wait"` without both `present` and `child` emits `PRESENCE_WAIT_REQUIRES_OWNERSHIP`; strict development mode throws, while production uses approximate wait and does not claim non-mounting.

## Svelte usage

Exact wait owns the conditional:

```svelte
<script lang="ts">
	import { AnimatePresence, motion } from '@humanspeak/svelte-motion';
	let open = $state(true);
</script>

<AnimatePresence present={open} mode="wait">
	{#snippet child()}
		<motion.section
			presenceKey="details"
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0, transition: { type: 'spring', stiffness: 260, damping: 28 } }}
		>
			Details
		</motion.section>
	{/snippet}
</AnimatePresence>

<button onclick={() => (open = !open)}>Details umschalten</button>
```

Caller-owned sync exit remains concise:

```svelte
<AnimatePresence mode="sync">
	{#if visible}
		<motion.li presenceKey={item.id} exit={{ opacity: 0, x: -12 }}>
			{item.name}
		</motion.li>
	{/if}
</AnimatePresence>
```

Manual completion is limited to the owned API:

```svelte
<script lang="ts">
	import { PresenceChild, usePresence } from '@humanspeak/svelte-motion';
	const presence = usePresence();
	function afterExternalCompletion() {
		if (!presence.isPresent) presence.safeToRemove();
	}
</script>
```

## Registration and ownership

Each real motion root registers `{presenceKey, element, parentGroup, rank, generation, exitPlan}`. While connected, the group sorts roots with `compareDocumentPosition`, captures a monotonically stable sibling rank, and records previous/next connected anchor keys. On disconnection it retains the captured tuple. Portals, different documents, zero roots, and multiple roots cannot be inferred and require an explicit logical order or fail with `PRESENCE_ORDER_UNAVAILABLE`.

The native element owns its Svelte outro directive and Motion animation. The group owns wait admission, nested accounting, and callbacks. Projection owns geometry only after SPEC-002 grants it; route ownership follows SPEC-004 and may cancel in-page exits at route commit. One registration cannot be cloned into another canonical presence instance.

## State machines

Owned container states:

```text
PRESENT
  -- present=false --> EXITING(generation, retained instance)
EXITING
  -- all registered exits/manual holds settle --> ABSENT
EXITING
  -- present=true, same key --> REENTERING(same instance)
REENTERING
  -- retarget scheduled --> PRESENT
ABSENT
  -- present=true --> ENTERING(new instance) --> PRESENT
```

Wait adds `QUEUED_ENTER`: incoming content is not invoked until the previous generation reaches `ABSENT`. Sync invokes incoming content immediately. Pop-layout snapshots connected geometry before siblings reflow, removes the exiting node from flow while Svelte retains it, then follows normal exit accounting.

Each node is `registered -> present -> exiting -> settled|reentering -> present`, with `destroyed` terminal. Every transition is generation-checked. Parent removal closes admission, waits for child groups already registered, settles its own node, and emits exactly one parent callback. Late child registration after closure is rejected and settled safely.

## Effective exit and hold calculation

One pure resolver creates an immutable `ResolvedExitPlan`; both Motion animation creation and Svelte's no-op hold consume that object. Resolution order is MotionConfig default, element `transition`, per-value transition, then `exit.transition`. The plan expands variants before timing calculation.

For a finite tween/keyframe segment:

```text
segment = delay + duration * (repeat + 1) + repeatDelay * repeat
```

`repeatType` determines the terminal keyframe but not the finite arithmetic. A spring uses Motion's own generator duration calculation with the same initial velocity, `restSpeed`, `restDelta`, bounce/stiffness/damping/mass, and maximum-duration policy as the actual animation. Orchestration constructs a directed timing graph: `when="beforeChildren"` serializes parent then child critical path; `afterChildren` reverses it; otherwise parent and children overlap. `delayChildren`, `staggerChildren`, and `staggerDirection` shift child starts. The Svelte hold is the maximum finite critical path rounded up to the scheduler's next millisecond boundary.

`repeat: Infinity` is never allowed to retain DOM. Development reports `PRESENCE_EXIT_INFINITE_NORMALIZED`; all builds normalize it to `repeat: 0` and run one terminal iteration. A zero-duration/reduced-motion plan still installs an outro but settles in the current flush after applying final values.

At deadline, the binding applies the exact terminal sample and clears animation handles before Svelte teardown. If actual completion differs from the estimate by more than `max(one frame, 5% of hold)`, development reports `PRESENCE_EXIT_ESTIMATOR_DRIFT`. Early actual completion leaves the inert branch retained until the hold expires. Late completion is forced to terminal state before expiry. No under-estimated animation may write after DOM removal.

## Scheduling and phase contract

Exit registration and before-pop geometry occur in READ. Exit plan expansion and critical-path calculation occur in COMPUTE. Motion styles occur in WRITE. The Svelte transition callback may start/retarget work but may not read geometry. Pop-layout style writes happen only after its snapshot is complete. Completion callbacks are dispatched after Motion's write queue drains.

Presence introduces no rAF loop. It uses Motion's existing frame scheduler and Svelte's transition timer. DOM geometry reads during WRITE are test failures.

## Interruption, cancellation, and velocity

Same-key re-entry on a retained keyed/owned path increments the generation, reverses Svelte's retained branch, cancels the obsolete exit control, samples current Motion value and velocity, and retargets animate/enter from those samples. The DOM node and Svelte component instance identities must remain equal. A clone or simultaneous old/new real mount fails scenario 5.

Explicit owner destruction cancels user callbacks only after emitting a single `owner-destroyed` group event, applies no later writes, and releases pop-layout styles. Calling `safeToRemove` twice or from a stale generation is a no-op with a development diagnostic. Cancellation of one nested exit does not settle siblings.

## SSR, hydration, async forks, and HMR

SSR renders only the branch indicated by `present`; exits do not run on the server. Hydration adopts server DOM, registers after attachment, and does not treat hydration as enter when `initial={false}`. Initial true behavior comes from SPEC-003.

Pending `<svelte:boundary>` forks may build provisional state but cannot register live presence nodes, start exits, or invoke callbacks until committed. A discarded fork drops provisional records. A committed fork registers in DOM order as part of its commit generation. This is supported for presence; automatic neighbour projection across the commit remains blocked by SPEC-012.

HMR disposal closes groups, invalidates generations, cancels controls, clears pop styles, removes transition bookkeeping, and lets Svelte own DOM replacement. No completion from the old module may affect the replacement.

## Reduced motion and accessibility

Reduced motion preserves lifecycle and ordering but collapses spatial/transform movement to the terminal state. Essential opacity may run only when policy is `user` and the user has not requested reduction; under reduction it is immediate. Wait still waits one flush, not an arbitrary visual duration.

Outgoing interactive DOM is marked `inert` and `aria-hidden="true"` once it is no longer logically present, except when a product explicitly keeps interaction during sync exit. Focus inside an exiting subtree moves before inerting to the supplied restore target or nearest logical container; the library never focuses `body` if a route coordinator owns focus. Clone presence is not canonical because it cannot preserve focus, selection, media, canvas, listeners, or component state.

## Failure modes and diagnostics

| Condition                     | Required behavior                             | Diagnostic                          |
| ----------------------------- | --------------------------------------------- | ----------------------------------- |
| wait lacks owned props        | approximate sync admission                    | `PRESENCE_WAIT_REQUIRES_OWNERSHIP`  |
| duplicate key in one group    | first connected root wins; others non-present | `PRESENCE_DUPLICATE_KEY`            |
| root/order unavailable        | sync exit without pop/order guarantee         | `PRESENCE_ORDER_UNAVAILABLE`        |
| infinite exit                 | one terminal iteration                        | `PRESENCE_EXIT_INFINITE_NORMALIZED` |
| estimator drift               | finish early or force terminal at deadline    | `PRESENCE_EXIT_ESTIMATOR_DRIFT`     |
| stale manual completion       | ignore                                        | `PRESENCE_STALE_COMPLETION`         |
| late child after parent close | settle child immediately                      | `PRESENCE_LATE_CHILD`               |

Diagnostics use German default strings and exclude user content.

## Package, bundle, and version requirements

The presence feature depends on `motion`/`motion-dom`, the values layer, and public Svelte APIs through `svelte-compat`; it does not depend on projection or SvelteKit implementations. A basic element without `exit` must tree-shake presence state machines and pop-layout code. Pop-layout is a lazy feature. No module import may access `window` or `document` at evaluation time.

Supported floor is `svelte@5.56.10`; `5.57.0` confirms private exports remain unavailable. The default architecture uses no private runtime contract. Promise-backed arbitrary native outro completion is unavailable today and is separately specified in SPEC-012; finite Motion exits do not require it.

## Deterministic acceptance tests

Tests are written before implementation and use a fake Motion frame driver plus fake monotonic clock; no sleeps or real-time deadlines.

- Scenario 1: branch identity lives through a finite sync exit and disappears after the exact hold.
- Scenario 2: owned wait never invokes incoming snippet before outgoing settlement; default wait emits the diagnostic.
- Scenario 3: connected pop snapshot, immediate sibling reflow, retained root, and cleanup.
- Scenario 4: keyed removal retains the same node while projection coordinates neighbours.
- Scenario 5: exit at 40%, same-key re-entry, equal node/component identity, continuous value and velocity, one mount.
- Scenario 6: nested child timings, parent removal midway, one completion per group.
- Scenario 7: spring with no duration, repeats/delays/orchestration, cancellation, estimator over/underrun, infinite normalization.
- Scenario 8: forwarded component root passes; zero/multiple/non-forwarded roots fail predictably.
- Scenario 9 cooperation: route coordinator cancellation leaves no exit writes or retained route nodes.

The test matrix includes sync updates, `flushSync`, committed/discarded boundary forks, hydration, HMR disposal, and reduced motion.
