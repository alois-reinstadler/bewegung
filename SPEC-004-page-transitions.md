# SPEC-004 — SvelteKit page transitions

Status: implementation-ready target contract  
Owns canonical scenarios: 9, 12, 17–21  
Release: R3, optional SvelteKit entry point

## Context, goals, and non-goals

Route pixels are exclusively owned by the browser View Transition API when available. In-page live DOM remains owned by Motion projection. Phase 0 cites exact `@sveltejs/kit@2.70.3` lifecycle evidence: `onNavigate` may delay navigation and return a post-DOM-update callback (`client.js:2278-2291`), route commit occurs at `:1906-1986`, scroll restoration at `:1999-2015`, after-navigation at `:2037-2048`, and popstate target scroll is public in `public.d.ts:1234-1245`.

Goals are persistent coordinator installation, crossfade, shared route elements, exclusive ownership, double/aborted navigation, back/forward direction, scroll restoration, focus preservation, SSR first paint, reduced motion, HMR cleanup, and animated no-VT fallback. Non-goals are live outgoing route DOM after commit, no-VT shared morphs, navigation policy, data loading, focus invention, private Kit runtime access, or simultaneous Motion/VT transforms.

## Public TypeScript surface

The optional `@humanspeak/svelte-motion/sveltekit` entry point exports:

```ts
import type { Snippet } from 'svelte';
import type { Transition } from 'motion-dom';

export type NavigationDirection = 'forward' | 'back' | 'replace' | 'reload' | 'unknown';
export type RouteTransitionPhase =
	'idle' | 'capturing-old' | 'committing' | 'capturing-new' | 'animating' | 'cancelling';

export interface RouteFadeOptions {
	out?: Transition;
	in?: Transition;
	background?: string;
}

export interface PageTransitionsOptions {
	enabled?: boolean;
	sharedElements?: boolean;
	reducedMotion?: 'user' | 'always' | 'never';
	fallback?: 'fade-through' | 'instant';
	fade?: RouteFadeOptions;
	namePrefix?: string;
	onError?: (error: RouteTransitionError) => void;
}

export interface PageTransitionsProps extends PageTransitionsOptions {
	children: Snippet;
}

export interface RouteSharedElementOptions {
	id: string;
	group?: string;
	enabled?: boolean;
}

export type RouteSharedElementAttachment<E extends Element = HTMLElement> = (
	element: E
) => void | (() => void);

export function routeSharedElement<E extends Element = HTMLElement>(
	options: RouteSharedElementOptions
): RouteSharedElementAttachment<E>;

export interface RouteTransitionSnapshot {
	phase: RouteTransitionPhase;
	generation: number;
	direction: NavigationDirection;
	mechanism: 'view-transition' | 'fade-through' | 'instant';
}

export interface RouteTransitionState {
	readonly current: RouteTransitionSnapshot;
	subscribe(run: (snapshot: RouteTransitionSnapshot) => void): () => void;
}

export function useRouteTransition(): RouteTransitionState;

export class RouteTransitionError extends Error {
	readonly code: RouteTransitionErrorCode;
	readonly generation: number;
}

export type RouteTransitionErrorCode =
	| 'duplicate-name'
	| 'snapshot-failed'
	| 'navigation-aborted'
	| 'shell-missing'
	| 'ownership-conflict';
```

The component is installed exactly once in a persistent root layout. It marks one internal persistent shell; consumers do not pass SvelteKit navigation objects or raw `ViewTransition` instances.

## Svelte usage

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
	import { PageTransitions } from '@humanspeak/svelte-motion/sveltekit';
	let { children } = $props();
</script>

<PageTransitions fallback="fade-through" reducedMotion="user">
	{@render children()}
</PageTransitions>
```

```svelte
<script lang="ts">
	import { routeSharedElement } from '@humanspeak/svelte-motion/sveltekit';
	const imageAttachment = routeSharedElement<HTMLImageElement>({ id: `product-${product.id}` });
</script>

<img {@attach imageAttachment} src={product.image} alt={product.name} />
```

Using both `layoutId` and `routeSharedElement` is allowed only because the coordinator suspends Motion projection before VT capture. A development owner conflict is raised if suspension cannot complete synchronously.

## Coordinator state machine and navigation handshake

One monotonically increasing generation owns every promise and cleanup:

```text
IDLE
  -- onNavigate --> CAPTURING_OLD
CAPTURING_OLD
  -- update callback begins --> COMMITTING (resolve Kit gate)
COMMITTING
  -- await navigation.complete --> CAPTURING_NEW
CAPTURING_NEW
  -- snapshots ready --> ANIMATING
ANIMATING
  -- finished/skip --> CLEANUP -> IDLE
any active state
  -- second navigation/abort/HMR --> CANCELLING -> CLEANUP -> next generation or IDLE
```

For supported VT and enabled motion:

1. `onNavigate` increments generation and returns a promise gate.
2. Before `startViewTransition`, the registry validates unique names, acquires VT pixel ownership, finishes/removes Motion projection transforms, and applies CSS-safe names.
3. `startViewTransition` receives an async update callback. That callback resolves the Kit gate immediately, then awaits `navigation.complete`. Consequently route DOM commit and Kit scroll restoration finish before the browser captures the new snapshot.
4. `ready` begins pseudo-element animation policy; `finished` triggers unconditional cleanup. Rejection of `ready`, update, or `finished` also cleans.
5. The promise returned to `onNavigate` delays only until the update callback is admitted, never until cosmetic animation finishes.

No user navigation queues behind an animation.

## Double navigation, abort, and interruption

A second navigation increments generation, calls `skipTransition()` on the active VT when available, resolves any unresolved Kit gate, cancels shell Motion controls, removes names/classes/ownership, and begins the new transaction from the currently displayed page. Stale `ready`, `updateCallbackDone`, `finished`, `navigation.complete`, and animation promises are ignored after cleanup.

An aborted navigation follows the same cancellation path but remains on the current route. If abort occurs before commit, old content stays fully visible. If Kit has already committed, final new content stays visible. The coordinator never rolls application DOM back. Fade-through interruption retargets opacity from its current value and velocity, with at most one shell animation owner.

## Direction, scroll restoration, and focus

Direction is derived from Kit's public navigation type and delta: negative popstate delta is `back`, positive is `forward`, replace is `replace`, full-document/reload is `reload`, otherwise `unknown`. Direction affects CSS custom properties/pseudo animation only; it never changes navigation.

The coordinator does not set scroll. By awaiting `navigation.complete` inside the VT update callback, Kit's restored scroll position is included in the new snapshot. For fade-through, it fades old shell to zero, resolves the gate, awaits completion/restoration, then fades the new shell from zero to one. Scroll events during the cosmetic animation are not suppressed.

Focus remains SvelteKit/application owned. Before old DOM becomes inaccessible, the coordinator records whether focus is inside the route shell, but it never restores a removed element. After completion, it accepts Kit's focus result. If focus remained on removed DOM and Kit supplied none, it focuses the persistent main landmark with `preventScroll: true`; absence of such a target reports `PRESENCE_ROUTE_FOCUS_TARGET_MISSING`. View Transition pseudo-elements are not accessible nodes and are never announced.

## Shared-element naming and exclusive ownership

Names are `prefix + hash(group + NUL + id)` using a deterministic CSS-identifier-safe encoding; user ids never become raw CSS. Before capture, every visible old-side id must be unique. New-side uniqueness is checked during update. Duplicate old or new names remove that id from both sides and allow the overall route crossfade to proceed, reporting `PRESENCE_VT_DUPLICATE_NAME`.

The attachment registers a real element and its Motion ownership adapter. Acquisition order is: stop projection at current visual state, remove projection transform/correction, set owner to VT, set name. Release removes the name first, clears classes, then returns owner to none/Motion eligibility. Motion never writes projection transforms while VT owns the element.

## No-VT and failure fallback

Feature detection requires callable `document.startViewTransition` and a functioning persistent shell. Unsupported browsers run a compositor-only opacity fade-through:

```text
old opacity 1 -> 0
resolve navigation -> await navigation.complete/scroll/focus
new opacity 0 -> 1
cleanup opacity/will-change
```

Shared attachments are ignored for morphing. They remain ordinary content inside the page fade. If Web Animations/Motion cannot animate opacity, fallback is an instant visible swap. Snapshot failure after starting VT calls `skipTransition` and continues navigation; route correctness always wins over animation.

## Scheduling and phase contract

The browser owns VT snapshot/compositor scheduling. Motion's frame loop owns only fade-through opacity and in-page animation. Shared-name/ownership writes happen before the browser old snapshot; cleanup writes occur after `finished`/skip. The coordinator performs no geometry reads. It never measures route elements, so it cannot cause a geometry read during Motion WRITE.

Direction and naming are COMPUTE; temporary style/name changes are WRITE. User error callbacks dispatch after cleanup. View Transition traces and Motion traces are recorded separately.

## SSR, first paint, hydration, async boundaries, and HMR

Server output renders the shell at opacity 1 with no temporary names or transition class. Hydration installs `onNavigate` after mount and never animates the initial page. A pending route boundary may delay `navigation.complete`; it remains inside the VT update promise. If the fork is discarded/aborted, generation cancellation skips the transition and cleans. No provisional fork registers route shared elements until committed.

HMR unregisters the `onNavigate` handler, increments generation, resolves gates, skips VT, cancels fade controls, removes every temporary name/class/style, releases projection ownership, and returns the shell to opacity 1. Replacement must prove only one coordinator is active; a duplicate reports `PRESENCE_ROUTE_COORDINATOR_DUPLICATE` and the newer instance remains passive.

## Reduced motion and accessibility

Under effective reduction, the coordinator resolves navigation immediately, applies no VT names, runs no fade, and leaves content opacity 1. Scroll restoration and focus behavior remain Kit-owned. Directional transforms are prohibited in the fallback. The shell must not use `aria-hidden` during opacity zero because the route commit/focus lifecycle still needs accessible DOM; user interaction is briefly blocked with `inert` only during the zero-opacity commit window and released before new opacity rises.

Route animation may not be the only indication of navigation. The application retains titles, landmarks, current-link state, and live-region policy. The coordinator never announces route content itself.

## Failure modes and diagnostics

| Condition                        | Required result                             | Diagnostic                             |
| -------------------------------- | ------------------------------------------- | -------------------------------------- |
| duplicate coordinator            | first remains owner; later passive          | `PRESENCE_ROUTE_COORDINATOR_DUPLICATE` |
| duplicate shared name            | disable that morph, preserve route fade     | `PRESENCE_VT_DUPLICATE_NAME`           |
| Motion owner cannot release      | cancel Motion, route proceeds               | `PRESENCE_OWNER_CONFLICT`              |
| VT ready/update/finished rejects | skip/cleanup; visible committed page        | `PRESENCE_VT_FAILED`                   |
| navigation abort                 | cleanup and visible current/committed route | typed `navigation-aborted` event       |
| persistent shell missing         | instant navigation                          | `PRESENCE_ROUTE_SHELL_MISSING`         |
| no focus fallback target         | leave browser/Kit focus                     | `PRESENCE_ROUTE_FOCUS_TARGET_MISSING`  |

## Package, bundle, and version requirements

The SvelteKit coordinator is an optional entry and peer-depends on public `@sveltejs/kit` APIs. The base motion package must not include Kit, VT CSS, or route code. Importing the SvelteKit entry on the server is safe. It depends only on Motion opacity animation and projection's ownership interface, not projection internals or presence control flow.

The initial tested Kit floor is `2.70.3`; newer minors are added after navigation lifecycle conformance. No private `client.js` import is permitted—the cited lines are evidence for public API behavior, not an import contract. Browser VT support is capability-probed. CSS is scoped, nonce-aware where style injection is required, and removable on HMR.

## Deterministic acceptance tests

Navigation promises, VT promises, Motion frames, and clocks are controlled manually; no test sleeps.

- Scenario 9: route navigation while an in-page exit runs; VT ownership/cancellation leaves no retained route writes.
- Scenario 12/18: unique cross-route id morph, Motion suspension, duplicate-name fallback, no-VT page fade.
- Scenario 17: crossfade old/new snapshots with no transparent first paint, flash, or scroll jump.
- Scenario 19: second navigation at each state, abort before/after commit, stale promise resolution, opacity/velocity continuity.
- Scenario 20: negative/positive pop delta, replace, restored element/page scroll, focus outcomes, `preventScroll` fallback.
- Scenario 21: unsupported VT, broken VT, missing WAAPI, reduced motion, and cleanup.
- SSR/HMR: opacity-one server markup, no first-load animation, one coordinator after replacement.
- Trace tests: no library geometry reads, no Motion/VT simultaneous ownership, and cleanup of names/classes/opacity/`will-change` after every terminal path.
