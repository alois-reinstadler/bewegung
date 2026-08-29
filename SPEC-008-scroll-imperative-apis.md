# SPEC-008 — Scroll-linked, in-view, and imperative APIs

Status: implementation-ready target contract  
Release: R2  
Canonical coverage: scroll/layout integration for scenarios 14, 24, 26, 27

## Context, goals, and non-goals

This specification binds Motion's scroll, in-view, scoped animate, frame, and vanilla effect APIs to Svelte attachment and teardown. Goals are page/container/target scroll progress, typed offsets, in-view state, scoped selectors/elements, imperative controls, animation-frame callbacks, cancellation, SSR safety, and shared scheduler use. Non-goals are a new scroll engine, smooth-scroll routing, route scroll restoration, component projection, or arbitrary document-wide selectors by default.

## Public TypeScript surface

```ts
import type {
	AnimationPlaybackControls,
	AnimationScope as CoreAnimationScope,
	DOMKeyframesDefinition,
	ElementOrSelector,
	MotionValue,
	ScrollInfo,
	ScrollOptions,
	SequenceOptions,
	TimelineSequence,
	ValueAnimationTransition
} from 'motion';

export type ElementReference<E extends Element = Element> = E | (() => E | null | undefined);
export type ScrollAxis = 'x' | 'y';
export type ScrollNamedEdge = 'start' | 'center' | 'end';
export type ScrollEdge =
	ScrollNamedEdge | number | `${number}px` | `${number}%` | `${number}vw` | `${number}vh`;
export type ScrollIntersection = `${ScrollEdge} ${ScrollEdge}`;
export type ScrollOffset = readonly ScrollIntersection[];

export interface UseScrollOptions {
	container?: ElementReference<HTMLElement>;
	target?: ElementReference<Element>;
	axis?: ScrollAxis;
	offset?: ScrollOffset;
	layoutEffect?: boolean;
}

export interface UseScrollReturn {
	scrollX: MotionValue<number>;
	scrollY: MotionValue<number>;
	scrollXProgress: MotionValue<number>;
	scrollYProgress: MotionValue<number>;
	destroy(): void;
}

export interface UseInViewOptions {
	root?: ElementReference<Element>;
	margin?: string;
	amount?: 'some' | 'all' | number;
	once?: boolean;
	initial?: boolean;
}

export interface InViewState {
	readonly current: boolean;
	subscribe(run: (value: boolean) => void): () => void;
	destroy(): void;
}

export interface AnimationScope<E extends Element = HTMLElement> {
	(node: E): void | (() => void);
	readonly current: E | null;
}

export interface ScopedAnimate {
	(
		subject: ElementOrSelector,
		keyframes: DOMKeyframesDefinition,
		options?: import('motion').AnimationOptions
	): AnimationPlaybackControls;
	(sequence: TimelineSequence, options?: SequenceOptions): AnimationPlaybackControls;
}

export interface AnimateViewOptions {
	transition?: import('motion-dom').ViewTransitionOptions;
	fallback?:
		| 'instant'
		| {
				subject: ElementReference<HTMLElement>;
				out?: import('motion').AnimationOptions;
				in?: import('motion').AnimationOptions;
		  };
}

export interface AnimateViewControls {
	readonly ready: Promise<void>;
	readonly finished: Promise<void>;
	skip(): void;
}

export function useScroll(options?: UseScrollOptions): UseScrollReturn;
export function useInView<E extends Element = HTMLElement>(
	target: ElementReference<E>,
	options?: UseInViewOptions
): InViewState;
export function useAnimate<E extends Element = HTMLElement>(): readonly [
	AnimationScope<E>,
	ScopedAnimate
];

export function animate<T>(
	value: MotionValue<T>,
	keyframes: T | readonly T[],
	options?: ValueAnimationTransition<T>
): AnimationPlaybackControls;
export function animate(
	subject: ElementOrSelector,
	keyframes: DOMKeyframesDefinition,
	options?: import('motion').AnimationOptions
): AnimationPlaybackControls;
export function animate(
	sequence: TimelineSequence,
	options?: SequenceOptions
): AnimationPlaybackControls;

export function useAnimationFrame(
	callback: (time: DOMHighResTimeStamp, delta: number) => void
): () => void;
export function animateView(
	update: () => void | Promise<void>,
	options?: AnimateViewOptions
): AnimateViewControls;
export function scroll(
	onScroll: (progress: number, info: ScrollInfo) => void,
	options?: ScrollOptions
): () => void;
export function inView(
	subject: ElementOrSelector,
	onStart: (element: Element, entry: IntersectionObserverEntry) => void | (() => void),
	options?: import('motion').InViewOptions
): () => void;
```

Scoped selectors resolve only below `scope.current`. The unscoped `animate`/`inView` exports intentionally retain Motion's document selector behavior; SSR calls fail safely and are not run at module evaluation.

## Svelte usage

```svelte
<script lang="ts">
	import { motion, useScroll, useSpring } from '@humanspeak/svelte-motion';
	const { scrollYProgress } = useScroll();
	const progress = useSpring(scrollYProgress, { stiffness: 180, damping: 30 });
</script>

<motion.div class="progress" style={{ scaleX: progress }} />
```

```svelte
<script lang="ts">
	import { useAnimate } from '@humanspeak/svelte-motion';
	const [scope, animate] = useAnimate<HTMLElement>();
	function start() {
		animate('.row', { opacity: [0, 1], y: [8, 0] }, { duration: 0.25 });
	}
</script>

<section {@attach scope}>
	<p class="row">Ergebnis</p>
</section>
<button onclick={start}>Animation starten</button>
```

`animateView` is a generic application-state transaction, not a SvelteKit navigation coordinator. It acquires View Transition ownership for registered shared elements, calls `update`, and releases ownership on every terminal path. Unsupported browsers use the supplied fallback subject's opacity fade-through; without one, they perform an instant visible update. Route changes must use SPEC-004 so navigation gates, scroll, focus, and aborts remain correct.

## Ownership and state machines

Each `useScroll` owns four Motion values and one Motion scroll subscription. Element references may be `pending -> resolved -> disconnected`; subscription activation follows the resolved connected state. Equivalent page/container listeners are pooled by Motion where supported. Progress offsets are immutable normalized input.

Imperative controls are `idle -> running -> finished|cancelled`. A scoped control also stores scope generation; detachment cancels controls created by that hook. Sequences compile through Motion and retain per-subject controls. `useAnimationFrame` registers exactly one callback with Motion's scheduler while mounted.

Generic view state is `idle -> capturing-old -> updating -> capturing-new -> animating -> finished`, with `skip/cancel -> cleanup -> finished` from every active state. A second call that targets the same registered ownership root skips the prior transaction rather than queues it.

In-view is `unobserved -> outside|inside -> destroyed`; `once` moves from first inside to completed and disconnects. Start cleanup returned by vanilla `inView` runs on leave/destroy exactly once.

## Scheduling and phase contract

Scroll event input is sampled/coalesced through Motion. Scroll position, target/container boxes, and offset resolution occur in READ; progress calculation in COMPUTE; Motion-value and DOM animation writes in WRITE. Layout-affecting scroll measurements coordinate with SPEC-002 scroll roots. No scroll handler writes visual style synchronously.

`useAnimationFrame` runs in Motion UPDATE with `(timestamp, delta)` and must enqueue DOM mutations through Motion APIs; direct geometry reads from that callback are outside the library's guarantee and documented as application responsibility. The library creates no native rAF. Observer callbacks only enqueue state.

## Interruption, cancellation, and velocity

Imperative retargeting of the same Motion value/visual channel samples current value and velocity. `stop()` freezes; `cancel()` semantics follow Motion controls and restores only when Motion defines restoration. Scope detach/HMR cancels before element removal and prevents later sequence writes. Scroll discontinuities update values truthfully; springs layered by SPEC-005 provide visual smoothing and preserve velocity. No smoothing is hidden in `useScroll`.

Container/target replacement cancels the old listener generation, takes a fresh READ baseline, and updates values without emitting stale old-container samples. An aborted in-view callback cleanup runs before observing the replacement.

## SSR, hydration, async forks, and HMR

SSR returns scroll values at `0`, in-view at `initial ?? false`, a null scope, and no listeners/frames. Calling imperative DOM animate during SSR throws typed `PRESENCE_IMPERATIVE_SSR` in development and returns an already-finished no-op control in production. Hydration resolves references after attachment and samples current scroll before first visual use, avoiding an animated 0-to-current jump unless the application adds a spring.

Pending forks install no listeners, scopes, observers, or controls. Discarded forks leave none. Committed forks activate once. HMR cancels every owned control/frame/listener, destroys values, runs in-view cleanups, clears scope current, and ignores stale callbacks.

## Reduced motion and accessibility

Scroll/in-view values remain accurate under reduced motion. DOM animations invoked through a component context follow MotionConfig: terminal values are applied immediately and controls complete deterministically. Vanilla `animate` has no implicit Svelte context and follows its explicit options/global Motion policy. `useAnimationFrame` still runs because it may power non-visual work; users must opt out if appropriate.

Scroll-linked animation cannot trap scrolling, change scroll position, or be the only carrier of information. Progress indicators expose semantic values separately (`<progress>` or `aria-valuenow`) and avoid per-frame live announcements. In-view content remains accessible when visually offscreen unless application semantics explicitly hide it.

## Failure modes and diagnostics

| Condition                        | Behavior                              | Diagnostic                                                 |
| -------------------------------- | ------------------------------------- | ---------------------------------------------------------- |
| unresolved container/target      | wait without listeners; zeros/initial | `PRESENCE_SCROLL_TARGET_PENDING` after one committed flush |
| disconnected replacement         | unsubscribe and await new root        | `PRESENCE_SCROLL_TARGET_DETACHED`                          |
| invalid offset                   | use default start/end                 | `PRESENCE_SCROLL_OFFSET_INVALID`                           |
| selector escapes scope           | no match                              | `PRESENCE_ANIMATE_SCOPE_ESCAPE`                            |
| imperative call on SSR           | no-op/throw in strict dev             | `PRESENCE_IMPERATIVE_SSR`                                  |
| IntersectionObserver unavailable | return initial and no observe         | `PRESENCE_INVIEW_UNAVAILABLE`                              |
| stale sequence/listener callback | ignore by generation                  | `PRESENCE_STALE_COMPLETION`                                |

## Package, bundle, and version requirements

Scroll and imperative APIs are separate entry points over Motion exports plus Svelte lifecycle adapters. They depend on values, not components/presence/projection implementation or Kit. `useScroll` import excludes drag, generated elements, View Transitions, and sequence code when unused. `useAnimate` scopes selectors without bundling projection.

Svelte floor is `5.56.10`; public attachment/lifecycle APIs suffice. Motion types and behavior are exact-minor conformance tested per SPEC-011. No private Svelte APIs, browser globals at module evaluation, or added dependencies.

## Deterministic acceptance tests

Use programmable page/container geometry, manual scroll/observer delivery, fake Motion clock/frame. Test every offset unit/axis, target inside container, layout scroll coordination, replacement/disconnection, pooled teardown, hydration current-position adoption, in-view options/cleanup, scoped selectors, sequences, value/element animate overloads, stop/cancel/retarget velocity, frame registration, reduced motion, async forks, HMR, and SSR. Scenario 14 verifies projection and scroll share READ snapshots; scenarios 24/27 verify complete cleanup and one frame loop. No test sleeps.
