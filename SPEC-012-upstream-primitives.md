# SPEC-012 — Minimal upstream DOM-commit lifecycle and deferred outro completion

Status: RFC-ready contract; unavailable in Svelte today  
Track: D in parallel  
Unblocks: automatic P3 / canonical scenario 10 and strengthens arbitrary-duration presence

## Context, goals, and non-goals

Current Svelte lacks a supported passive lifecycle that runs before and after all DOM mutations in a committed batch. Phase 0 proves `$effect.pre` is dependency-driven and that today's private `Batch.oncommit` is too late/mode-dependent: sync traversal may run render effects before commit callbacks (`svelte@5.56.10`, `batch.js:383-390,450-457,845-872`). `Batch`, `current_batch`, pause/resume/destroy, and DOM ranges are not exported; `svelte@5.57.0` still omits them at `internal/client/index.js:115,121-133` and blocks deep client subpaths at `package.json:53-64`.

The primary goal is a renderer-neutral, root-scoped, paired pre/post DOM-commit lifecycle sufficient for measurement, selection/focus preservation, and editors. A secondary separable goal is promise/controller-backed transition completion. Non-goals are exposing effects, batches, DOM ranges, child enumeration, arbitrary scheduler control, React lifecycle emulation, or granting callbacks mutation privileges.

## Proposed public TypeScript surface: D1

Exact naming is open to upstream review; semantics are normative.

```ts
export type DOMCommitKind = 'sync' | 'flush-sync' | 'async';

export interface DOMCommitInfo {
	readonly id: number;
	readonly kind: DOMCommitKind;
	readonly root: object;
	readonly nesting: number;
}

export interface DOMCommitLifecycle {
	before(info: DOMCommitInfo): void;
	after(info: DOMCommitInfo): void;
}

export function onDOMCommit(lifecycle: DOMCommitLifecycle): () => void;
```

`root` is an opaque stable identity supporting equality only. It is not a component, effect, batch, or DOM range. Registration is scoped to the current component/root like other Svelte lifecycle APIs and returns an idempotent disposer. Callbacks are synchronous and return values are ignored; promise returns produce a development diagnostic.

Project Presence consumes this only through the `svelte-compat` adapter in SPEC-011. It does not re-export `DOMCommitInfo` as Motion API.

## Ownership rules

Svelte's renderer owns commit ids, affected-scope discovery, callback ordering, error isolation, and teardown pairing. The component/root registration owns only its two callbacks and disposer. Consumers may capture DOM state but acquire no ownership of effects, batches, nodes, or the commit itself. Motion's adapter owns its projection snapshot and scheduled post-commit work; it cannot delay, cancel, or mutate Svelte's commit. D2's runtime owns branch retention and abort signals, while the transition provider owns fulfillment/rejection of its promise.

## D1 semantic contract

Lifecycle state per registration:

```text
REGISTERED -> CAPTURED_FOR_COMMIT -> BEFORE_RAN -> AFTER_RAN -> REGISTERED
REGISTERED/CAPTURED_FOR_COMMIT -> DISPOSE_PENDING -> DISPOSED
BEFORE_RAN -- scope removed/disposed --> AFTER_RAN -> DISPOSED
```

D2 transition state is `idle -> outro-pending -> fulfilled|rejected|aborted`; reversal is `outro-pending -> aborted -> intro/idle` on the same retained branch.

### Affected scope and exactly-once pairing

A registration is affected when the forthcoming committed work can mutate DOM within its component/root subtree or move one of its DOM nodes. For each affected committed batch, its `before` runs exactly once before the first mutation-producing traversal and its `after` runs exactly once after all DOM mutations for that batch and before the browser's next paint opportunity.

Batches with no DOM mutation in scope produce no callback. State-only effects after commit do not by themselves create a lifecycle. Multiple invalidations coalesced into one batch produce one pair. A registration installed during a commit becomes eligible only for the next batch; the ancestor/root registration covers the initial mount.

### Ordering

For one root, `before` callbacks run outer/root-to-inner/component registration order. `after` callbacks run inner-to-outer, forming a stack. All `before` callbacks for affected scopes finish before any mutation. All mutations finish before any `after`. Normal user effects scheduled for the committed DOM run after `after` unless their documented semantics require a later browser phase.

Across independent roots in one batch, order is stable root creation order. The same `DOMCommitInfo.id` may be shared, while `root` distinguishes scopes. `nesting` is zero for the scheduled batch and increments only for a later batch synchronously drained by an allowed outer `flushSync`, never for callback re-entry.

### Sync updates and `flushSync`

Synchronous invalidations that mutate DOM produce the pair in the scheduler's normal flush. `flushSync` does not bypass it: the entire before/mutate/after pair completes before `flushSync` returns. Multiple roots drained by one `flushSync` keep their normal ordering. Calling `flushSync` from a `before` or `after` callback is prohibited and throws a development error; it cannot interleave a nested mutation between a pair.

### Async batches, boundaries, and forks

Awaiting/blocked async work produces no `before` until the runtime has selected a concrete visible commit and all inputs needed for that commit are ready. A fork that is discarded produces neither callback and no opaque id visible to user code. A fork that commits produces one pair around its visible mutation, with `kind: 'async'`.

If several candidate forks resolve, only the committed candidate participates. Offscreen/provisional DOM that is not made visible is outside the public lifecycle. Moving committed offscreen content into the visible root is a mutation and participates. An async commit forced through `flushSync` reports the actual enclosing kind chosen by Svelte; semantics, not the label, are the compatibility requirement.

### Re-entrancy and updates inside callbacks

Callbacks are measurement/preservation hooks, not mutation hooks. State invalidated inside `before` or `after` is queued for a subsequent batch and cannot join or re-enter the current pair. That next batch receives its own id and pair. Direct DOM writes from callbacks are application responsibility and unsupported because they can invalidate renderer assumptions; development builds may warn.

Errors from one callback are captured so remaining callbacks and the committed DOM pair complete. After cleanup, Svelte reports the error through its normal boundary/error mechanism in a subsequent error-handling turn. A callback error does not leave half-mutated DOM or omit paired `after` callbacks. The RFC must explicitly document this isolation cost.

### Teardown

Disposing before `before` removes the registration. If teardown occurs due to the very commit whose `before` already ran, the matching `after` still runs once using the captured callback, then the registration is gone. Disposing inside `before` likewise preserves only that matching `after`. Disposing inside `after` prevents future pairs. Root destruction triggers the normal affected pair when DOM is removed, allowing a final before snapshot and post cleanup.

No callbacks run after root destruction. Registration/disposal is safe during HMR. Opaque root identities are not retained after the final `after`.

## D1 Motion adapter behavior

The root adapter coalesces all active projection nodes. In `before`, Motion resets supported projection transforms and calls `willUpdate()`/captures scroll for eligible dirty/possibly affected nodes in READ. Svelte mutates DOM. In `after`, the adapter schedules Motion READ for new boxes, COMPUTE for deltas, and WRITE for transforms on Motion's existing frame loop. The upstream hook creates no rAF and provides no animation API.

Because unrelated state anywhere in the affected root invokes the pair, canonical scenario 10 becomes automatic. Bounded observers remain for external DOM/CSS/font changes not caused by a Svelte commit. If D1 cannot identify affected scopes before traversal without doing the traversal, an acceptable broader contract is one pair per root with pending DOM-capable render work; an after-only hook is not acceptable.

## Optional, separable public surface: D2

D2 is not required for finite Motion exits and must not delay D1. It removes estimator coupling for manual/unbounded native outro work.

```ts
import type { TransitionConfig } from 'svelte/transition';

export interface DeferredTransitionConfig extends Omit<TransitionConfig, 'duration'> {
	duration?: number;
	finished?: (signal: AbortSignal) => PromiseLike<void>;
}
```

The existing transition function may return `DeferredTransitionConfig`. `finished` and `duration` are mutually exclusive; development rejects both and production prefers the finite duration. On outro, Svelte calls `finished(signal)` once and retains the same effect/DOM until it fulfills. Rejection is treated as completion after reporting through the transition error path. The binding must document its own deadline policy; Svelte does not invent one.

On same-key reversal, Svelte aborts the outro signal before beginning/reversing intro, keeps the same retained effect, and ignores later promise settlement. Nested/local/global transition aggregation waits for all active finite timelines and deferred promises. A parent removal waits recursively. A second outro creates a new signal/generation. Effect destruction/HMR aborts the signal and does not wait.

Manual completion therefore integrates with supported transition retention rather than exposing `safeToRemove` effect handles. Infinite visual repeats remain a binding error; D2 does not make them good exits.

## Svelte usage examples

Illustrative D1 consumer:

```svelte
<script lang="ts">
	import { onDOMCommit } from 'svelte';

	onDOMCommit({
		before: () => selection.capture(),
		after: () => selection.restore()
	});
</script>
```

Illustrative D2 transition adapter:

```svelte
<script lang="ts">
	function deferredExit(node: Element): DeferredTransitionConfig {
		return {
			finished: (signal) => animateNode(node, signal)
		};
	}
</script>

<div out:deferredExit>Wird entfernt</div>
```

These examples are RFC illustrations, not APIs available in Svelte today.

## Scheduling, cancellation, and velocity

D1 callbacks run in the renderer commit turn; they do not create frame work. Geometry is allowed in `before` and deferred Motion READ after `after`, never during library WRITE. State changes inside callbacks create later pairs. D2 abort signals are the sole cancellation channel and are generation-specific.

Motion retargeting/velocity remains binding-owned. D1 preserves a correct before box; it does not compute velocity. D2 retains the same branch on reversal, allowing the binding to sample current Motion velocity and retarget without a clone/new mount.

## SSR, hydration, async, HMR, reduced motion, accessibility

D1 is client-only: SSR registration is accepted as a no-op and produces no callbacks. Initial hydration attachment is not reported as an application DOM commit unless hydration repairs DOM; repairs may produce a pair after registrations are active. Async/fork semantics are normative above. HMR uses ordinary disposal and root-destruction pairing.

D2 does not run on SSR. Hydration never synthesizes an outro. HMR aborts pending signals. Reduced-motion bindings may resolve immediately but still participate in normal retention/order. Both primitives are accessibility-neutral and enable correct focus/selection preservation; they expose no DOM range or hidden content.

## Failure modes and required diagnostics

| Condition                          | Required behavior                             |
| ---------------------------------- | --------------------------------------------- |
| async lifecycle callback return    | ignore return; development warning            |
| `flushSync` inside callback        | development throw; no nested commit           |
| state invalidation inside callback | queue subsequent batch                        |
| callback throws                    | finish pair, then normal error handling       |
| discarded fork                     | no callbacks                                  |
| disposer after before              | matching after still runs once                |
| D2 both duration and finished      | development error; production finite duration |
| D2 rejection                       | report and complete removal                   |
| D2 reversal/destroy/HMR            | abort signal, ignore stale settlement         |

No diagnostic exposes batch/effect objects because none are public.

## Package, bundle, and version assumptions

D1 belongs in public `svelte`, not `svelte/internal/client`. It is tree-shakeable and adds no per-component work without registration. D2 extends public transition types/runtime separately. Neither requires Motion knowledge or a dependency.

Project Presence feature-detects D1 through a supported public export/capability, pins the first Svelte version that ships it, and retains bounded/explicit adapters for older supported versions. It never probes or aliases private source paths. Svelte 5.56.10 and 5.57.0 do not provide D1 or D2.

## Deterministic upstream conformance tests

D1 tests use renderer-controlled event logs, not time:

- one pair for coalesced sync mutations and exact outer/inner ordering;
- `flushSync` pair completes before return;
- two independent roots and stable ids/order;
- callback state update creates a second non-reentrant pair;
- callback disposal and root destruction pairing;
- async batch waits, committed fork gets one pair, discarded/superseded forks get none;
- offscreen-to-visible commit behavior;
- errors do not strand the pair;
- HMR teardown leaves no registration;
- Motion integration proves before snapshot precedes keyed `{#each}`, `{#if}`, dynamic component, and boundary mutations.

D2 tests cover finite/manual fulfillment, rejection, nested aggregation, global/local transitions, same-key reversal with identical node/component instance, second outro generation, destroy/HMR abort, and stale settlement. No sleeps; promises are manually resolved.

## RFC acceptance and fallback

D1 is acceptable only if it supplies true before-mutation and after-mutation ordering in sync and async modes. Exporting today's private `Batch.oncommit`, an after-only callback, dependency-tracked `$effect.pre`, or an observer wrapper does not satisfy it. Until accepted and released, Project Presence reports bounded/explicit capability and leaves scenario 10's universal form blocked. D2 may be deferred indefinitely without blocking finite R1 exits.
