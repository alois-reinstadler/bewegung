# SPEC-002 — Projection tree and layout lifecycle

Status: implementation-ready target contract, with automatic P3 explicitly blocked by SPEC-012  
Owns canonical scenarios: 3, 4, 10–16; contributes to 27  
Releases: R2 supported envelope, R4 universal automatic lifecycle

## Context, goals, and non-goals

Motion's renderer contract requires a before-mutation `projection.willUpdate()` snapshot and a post-mutation `didUpdate()` measurement. Phase 0 cites `motion-dom@13.1.1` `create-projection-node.mjs:396-523,1608-1618`; Svelte's `$effect.pre` is dependency-tracked rather than a passive commit observer (`svelte@5.56.10`, `effects.js:243-251`, `runtime.js:226-290`). Current Svelte 5 has no supported universal lifecycle, and `svelte@5.57.0` still does not export the relevant batch internals.

Goals are an authoritative Motion projection tree, strict phase ordering, shared layout, scroll roots, interruption, bounded invalidation, explicit transactions, capability disclosure, and a clean upgrade to SPEC-012. Non-goals are projection math, an independent scheduler, continuous box caching, width/height animation fallback, private Svelte imports, or claiming observers equal transactional P3.

## Public TypeScript surface

```ts
import type { Snippet } from 'svelte';
import type { Transition } from 'motion-dom';

export type LayoutAnimationMode = boolean | 'position' | 'size' | 'preserve-aspect';
export type LayoutCapability =
	'automatic-commit-hook' | 'bounded-observer' | 'explicit-transaction' | 'disabled';
export type LayoutPriority = 'critical' | 'normal' | 'low';

export interface LayoutMotionProps {
	layout?: LayoutAnimationMode;
	layoutId?: string;
	layoutDependency?: unknown;
	layoutScroll?: boolean;
	layoutRoot?: boolean;
	layoutPriority?: LayoutPriority;
	layoutTransition?: Transition;
	onLayoutAnimationStart?: (event: LayoutAnimationEvent) => void;
	onLayoutAnimationComplete?: (event: LayoutAnimationEvent) => void;
}

export interface LayoutAnimationEvent {
	layoutId: string | undefined;
	generation: number;
	interrupted: boolean;
	capability: LayoutCapability;
}

export interface LayoutGroupProps {
	id?: string;
	inherit?: boolean;
	children: Snippet;
}

export interface LayoutRootProps {
	id?: string;
	scroll?: boolean;
	children: Snippet;
}

export interface LayoutCapabilities {
	mode: LayoutCapability;
	automaticSvelteCommits: boolean;
	externalMutations: boolean;
	reason?: string;
}

export interface LayoutController {
	readonly capabilities: LayoutCapabilities;
	update(mutation: () => void): void;
	invalidate(reason?: string): void;
}

export function useLayoutController(): LayoutController;
export function getLayoutCapabilities(): LayoutCapabilities;
```

`layoutDependency` is intentionally `unknown`: identity change is the only public operation. `update` accepts synchronous mutation only; returning a promise is a development error. It snapshots before invoking the callback, permits `flushSync` inside it, and schedules the after-commit read. Async application work must call `update` around each actual commit.

No public projection node, measurement cache, phase mutator, or ownership token is exposed.

## Svelte usage

```svelte
<script lang="ts">
	import { LayoutGroup, motion, useLayoutController } from '@humanspeak/svelte-motion';
	const layout = useLayoutController();
	let sorted = $state(false);
	const items = $derived(sorted ? ['C', 'B', 'A'] : ['A', 'B', 'C']);
</script>

<button onclick={() => layout.update(() => (sorted = !sorted))}> Reihenfolge ändern </button>

<LayoutGroup id="list">
	{#each items as name (name)}
		<motion.li layout presenceKey={name}>{name}</motion.li>
	{/each}
</LayoutGroup>
```

Shared in-page element and scroll root:

```svelte
<motion.div layoutScroll class="scroll-area">
	<motion.article layoutId={`card-${selection}`} layout="position" />
</motion.div>
```

Route shared elements use SPEC-004 instead; the same node cannot keep Motion projection ownership during a View Transition.

## Tree and ownership model

Each mounted motion root with layout features maps one-to-one to a `motion-dom` HTML or SVG projection node. Logical ancestry follows registered real roots, not opaque component nesting. A node record contains root/group ids, projection parent, element, connected order, layout id, scroll flags, priority, dirty reasons, generation, owner, and disposer.

`layoutId` uniqueness is scoped to `LayoutGroup`; a shared id may have one lead and one follow during a handoff. More than two connected candidates are ambiguous and disable shared projection for that id. Route ownership preempts Motion: before VT snapshot, the adapter finishes or cancels projection, removes projection transforms, and marks the node `view-transition`. Motion writes remain suppressed until release.

DOM order follows SPEC-001's connected snapshot policy. Shadow roots and portals create explicit projection roots; nodes in different documents never share projection.

## Transaction state machine

```text
IDLE
  -> INVALIDATED(reasons, generation)
  -> BEFORE_READ(snapshot eligible active nodes)
  -> COMMITTING(no library geometry reads/writes)
  -> AFTER_READ(new boxes, scroll, styles)
  -> COMPUTE(deltas, lead/follow, corrections)
  -> WRITE(transforms/opacity)
  -> ANIMATING
  -> IDLE

ANIMATING -- new invalidation --> INTERRUPT_PROMOTE --> BEFORE_READ
any state -- owner transfer/HMR/destroy --> CANCELLED --> IDLE|DESTROYED
```

With SPEC-012, `BEFORE_READ` is invoked once before a committed batch's mutation traversal and `AFTER_READ` after mutation. With explicit `layout.update`, before-read occurs immediately before the callback and post-read occurs after Svelte has flushed. With bounded observers, a valid last visual snapshot may be used only if the node was previously active or specifically invalidated before mutation. If no valid before box exists, the transaction records `snapshot-missing` and commits final geometry without animation.

## Invalidation envelope

The R2 bounded layer observes at most the motion root, nearest scroll root, and four connected ancestors. A shared ResizeObserver handles size; one MutationObserver per projection root watches child list plus class/style attributes; media-query, font, and stylesheet events invalidate the root through shared listeners. Callbacks coalesce by microtask/generation and merely schedule Motion READ.

Observers cover common class/style/sibling/external mutations but do not guarantee single-batch mount/unmount or all position-only changes. Capability reports `bounded-observer`. No idle rAF reads occur. Active drag and pop-layout may measure the active node and required constraints/ancestors per frame, capped and removed immediately on settlement.

## Read, compute, and write contract

READ may call geometry and style APIs: `getBoundingClientRect`, offsets, scroll positions, and computed style. Before-read resets only transforms using Motion's supported projection preparation so snapshots represent the intended coordinate space. AFTER_READ completes all geometry before COMPUTE begins.

COMPUTE is pure over captured values and delegates delta, tree propagation, lead/follow selection, and scale correction to `motion-dom`. WRITE applies only transform, transform-origin, opacity, CSS variables, `will-change`, and Motion-supported correctors. No geometry/style read may follow the first WRITE in the same frame. A phase guard throws in tests and reports `PRESENCE_LAYOUT_PHASE_VIOLATION` in development.

One Motion frame scheduler services every tree. Observer callbacks, Svelte lifecycle adapters, drag, and route release enqueue into it; none owns another rAF.

## Interruption, cancellation, and velocity

On interruption, Motion's current projected visual box and per-axis velocity become the new origin. The adapter does not snap to either stale layout endpoint. It cancels the old generation after promotion, calls new `willUpdate`, then retargets with Motion's generator. Tests assert position and velocity continuity at the boundary.

Removing a node during layout coordinates with SPEC-001: its connected snapshot and projection lead/follow state are captured before pop; the retained exit may continue opacity/transform without participating as a new layout target. Shared-id lead removal promotes the follow atomically. Owner transfer to VT cancels Motion projection before snapshot and never resumes the cancelled projection; later in-page changes create a new transaction.

Over-budget low-priority nodes skip animation and commit final geometry. Critical drag/active shared nodes remain; if they alone exceed the ceiling, the whole projection transaction cancels to final geometry with `PRESENCE_LAYOUT_BUDGET_EXCEEDED`.

## SSR, hydration, async forks, and HMR

SSR emits authored/final styles only; no boxes, projection transforms, ids, or observer output are serialized. Hydration registers nodes after root attachment and uses the hydrated box as baseline. It never animates server-to-client geometry unless `initial` explicitly requests an enter animation.

Pending boundary/fork trees maintain provisional logical records without elements or observers. Discarded forks drop them. A committed fork registers after DOM commit; with SPEC-012 it participates in the paired transaction, otherwise it may animate only when an explicit valid before snapshot exists. The library does not infer a universal before box from a post-commit observer.

HMR increments the root generation, cancels controls, clears projection transforms and `will-change`, disconnects shared observers when their reference count reaches zero, releases layout ids/ownership, and destroys Motion projection nodes. Replacement modules begin from final DOM geometry.

## Reduced motion and accessibility

Reduced motion still measures only when required for correctness (for example drag constraints), but skips layout animation and writes final geometry. Shared-id transitions become immediate handoffs. No hidden duplicate is announced. Projection transforms do not alter DOM reading order, focus order, or hit targets after each WRITE; active transforms must preserve pointer alignment through Motion's coordinate conversion.

Layout animation must not be the sole indication of reorder. Reorderable lists expose DOM order and accessible labels/status from SPEC-007. Scale correction must preserve text legibility; if correction cannot be applied, `layout="position"` is preferred or animation is skipped.

## Failure modes and diagnostics

| Condition                         | Fallback                           | Diagnostic                                         |
| --------------------------------- | ---------------------------------- | -------------------------------------------------- |
| no commit hook                    | bounded/explicit capability        | `PRESENCE_LAYOUT_CAPABILITY_BOUNDED` once per root |
| missing/expired before box        | final geometry                     | `PRESENCE_LAYOUT_SNAPSHOT_MISSING`                 |
| geometry read in WRITE            | cancel transaction                 | `PRESENCE_LAYOUT_PHASE_VIOLATION`                  |
| duplicate shared id candidates    | ordinary independent layout        | `PRESENCE_LAYOUT_ID_AMBIGUOUS`                     |
| unsupported cross-document tree   | separate roots                     | `PRESENCE_LAYOUT_ROOT_MISMATCH`                    |
| active ceiling exceeded           | skip low priority/final geometry   | `PRESENCE_LAYOUT_BUDGET_EXCEEDED`                  |
| VT/Motion ownership conflict      | VT wins, Motion cancels            | `PRESENCE_OWNER_CONFLICT`                          |
| async callback passed to `update` | snapshot invalidated; no animation | `PRESENCE_LAYOUT_ASYNC_TRANSACTION`                |

## Package, bundle, and version requirements

Projection depends on `motion-dom`, values, and the `svelte-compat` lifecycle interface. It does not depend on presence control flow or SvelteKit. Presence/binding communicate through narrow registration and ownership interfaces. Layout features load only with `layout`, `layoutId`, `layoutScroll`, drag constraints, or the layout entry point; a basic transform animation excludes projection and observers.

The supported floor is Svelte `5.56.10`. R2 supports bounded/explicit modes on that floor. Universal automatic mode is unavailable today and must not activate until SPEC-012 exists in a supported Svelte release and passes sync, `flushSync`, async batch, and fork tests. Private `Batch`, effect nodes, and pause/resume functions are prohibited.

## Deterministic acceptance tests

All geometry is supplied by a programmable layout fixture and all frames by a fake Motion driver. No timing test sleeps.

- Scenario 3: pop-layout uses a connected pre-pop box and performs no post-write read.
- Scenario 4: keyed removal plus neighbour projection in explicit, commit-hook, and missing-snapshot modes.
- Scenario 10: randomized unrelated mutations pass only in commit-hook mode; bounded misses are classified, not hidden.
- Scenario 11: sibling shared id lead/follow, ambiguity, interruption, and cleanup.
- Scenario 13: LayoutGroup keyed reorder and connected DOM order.
- Scenario 14: nested scroll roots, scroll during animation, and page/element coordinate conversion.
- Scenario 15: parent/child deltas, text/border-radius/box-shadow correction, SVG limits, and priority degradation.
- Scenario 16: interruption continuity for box and velocity.
- Scenario 27: phase instrumentation proves zero library geometry reads in WRITE, zero idle measurement frames, bounded observers/fan-out, cleanup of `will-change`, and budget degradation.

Every scenario runs under normal sync update, `flushSync`, committed/discarded boundary forks where applicable, hydration, HMR disposal, reduced motion, and owner transfer to SPEC-004.
