# SPEC-003 — Motion element and component binding

Status: implementation-ready target contract  
Owns canonical scenarios: 8, 22, 25, 26; composes all in-page features  
Release: R1 core, R2 lazy feature completion

## Context, goals, and non-goals

The binding translates Svelte props, attachments, snippets, lifecycle, and events into Motion visual elements. `motion`/`motion-dom` generate animations and own visual state. The binding does not reimplement keyframe resolution, generators, interpolation, projection math, or drag physics.

Goals are typed native HTML/SVG components, stable refs, root-forwarded custom components, feature loading, transform composition, lifecycle/callback consistency, SSR styles, reduced motion, and tree-shakeable entry points. Non-goals are magical discovery of an unknown component's root, multi-root motion components, private Svelte lifecycle access, React child semantics, route navigation, or a second animation scheduler.

## Public TypeScript surface

The actual declaration generator must preserve every native element's attributes/events and add the following motion contract without unsafe public types.

```ts
import type { Component, Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type {
	AnimationPlaybackControls,
	MotionValue,
	TargetAndTransition,
	Transition
} from 'motion';

export type ElementForTag<K extends keyof SvelteHTMLElements> =
	K extends keyof HTMLElementTagNameMap
		? HTMLElementTagNameMap[K]
		: K extends keyof SVGElementTagNameMap
			? SVGElementTagNameMap[K]
			: Element;

export type MotionRootAttachment<E extends Element = Element> = (element: E) => void | (() => void);

export interface MotionLifecycleEvent<E extends Element = Element> {
	element: E;
	generation: number;
}

export interface MotionUpdateEvent<E extends Element = Element> extends MotionLifecycleEvent<E> {
	latest: Readonly<Record<string, string | number>>;
}

export interface MotionBaseProps<E extends Element = Element, TCustom = unknown> {
	initial?: false | string | readonly string[] | TargetAndTransition;
	animate?: string | readonly string[] | TargetAndTransition | AnimationControls;
	exit?: TargetAndTransition;
	transition?: Transition;
	variants?: Variants<TCustom>;
	custom?: TCustom;
	inherit?: boolean;
	style?: string | Readonly<Record<string, MotionStyleValue>>;
	transformTemplate?: (
		generatedTransform: string,
		latest: Readonly<Record<string, string | number>>
	) => string;
	reducedMotion?: ReducedMotionPolicy;
	rootRef?: (element: E | null) => void;
	onMotionStart?: (event: MotionLifecycleEvent<E>) => void;
	onMotionUpdate?: (event: MotionUpdateEvent<E>) => void;
	onMotionComplete?: (event: MotionLifecycleEvent<E>) => void;
	children?: Snippet;
}

export type MotionStyleValue =
	string | number | MotionValue<string> | MotionValue<number> | null | undefined;
export type ReducedMotionPolicy = 'user' | 'always' | 'never';

export interface MotionConfigProps {
	transition?: Transition;
	reducedMotion?: ReducedMotionPolicy;
	skipAnimations?: boolean;
	nonce?: string;
	children: Snippet;
}

export interface FeatureBundle {
	animation?: true;
	exit?: true;
	layout?: true;
	gestures?: true;
	drag?: true;
}

export type LazyFeatureBundle = FeatureBundle | (() => Promise<FeatureBundle>);

export interface LazyMotionProps {
	features: LazyFeatureBundle;
	strict?: boolean;
	children: Snippet;
}

export interface AnimationControls {
	start(definition: string | readonly string[] | TargetAndTransition): Promise<void>;
	set(definition: string | TargetAndTransition): void;
	stop(): void;
	mount(subscriber: AnimationControlsSubscriber): () => void;
}

export interface AnimationControlsSubscriber {
	start(definition: string | readonly string[] | TargetAndTransition): Promise<void>;
	set(definition: string | TargetAndTransition): void;
	stop(): void;
}

export type VariantTarget = TargetAndTransition;
export type VariantResolver<TCustom = unknown> = (custom: TCustom) => VariantTarget;
export type Variants<TCustom = unknown> = Readonly<
	Record<string, VariantTarget | VariantResolver<TCustom>>
>;

export type MotionProps<
	K extends keyof SvelteHTMLElements,
	TCustom = unknown
> = SvelteHTMLElements[K] &
	MotionBaseProps<ElementForTag<K>, TCustom> &
	import('./presence').MotionExitProps &
	import('./projection').LayoutMotionProps &
	import('./gestures').MotionGestureProps<ElementForTag<K>>;

export type MotionComponent<K extends keyof SvelteHTMLElements> = Component<
	MotionProps<K>,
	{ readonly element: ElementForTag<K> | null }
>;

export type MotionElements = {
	readonly [K in keyof SvelteHTMLElements]: MotionComponent<K>;
};

export interface ForwardedMotionRootProps<E extends Element> {
	motionRoot: MotionRootAttachment<E>;
}

export interface CreateMotionOptions<E extends Element> {
	displayName?: string;
	rootProp?: 'motionRoot';
	namespace?: 'html' | 'svg';
	validateRoot?: (element: Element) => element is E;
}

export function createMotionComponent<P extends Record<string, unknown>, E extends Element>(
	component: Component<P & ForwardedMotionRootProps<E>>,
	options?: CreateMotionOptions<E>
): Component<
	P &
		MotionBaseProps<E> &
		import('./presence').MotionExitProps &
		import('./projection').LayoutMotionProps
>;

export const motion: MotionElements & {
	create: typeof createMotionComponent;
};
export const m: typeof motion;

export const domMin: FeatureBundle;
export const domAnimation: FeatureBundle;
export const domMax: FeatureBundle;
```

`m` is the LazyMotion-oriented alias and has identical types; using it without an enclosing resolved `LazyMotion` feature bundle reports a strict-mode diagnostic instead of eagerly loading features.

Generated named exports such as `MotionDiv` and `MotionPath` are `MotionComponent<'div'>` and `MotionComponent<'path'>`. The string index in `MotionElements` is convenience only; generated named properties must preserve exact tag types. The implementation's declaration tests reject public `any`, generic loss, event widening, or HTML/SVG namespace mixups.

## Svelte usage

```svelte
<script lang="ts">
	import { motion, MotionConfig } from '@humanspeak/svelte-motion';
</script>

<MotionConfig reducedMotion="user" transition={{ type: 'spring', damping: 24 }}>
	<motion.button
		initial={{ opacity: 0, y: 8 }}
		animate={{ opacity: 1, y: 0 }}
		whileTap={{ scale: 0.97 }}
	>
		Speichern
	</motion.button>
</MotionConfig>
```

A custom component must forward exactly one real root:

```svelte
<!-- Card.svelte -->
<script lang="ts">
	import type { MotionRootAttachment } from '@humanspeak/svelte-motion';
	let { motionRoot, title }: { motionRoot: MotionRootAttachment<HTMLElement>; title: string } =
		$props();
</script>

<article {@attach motionRoot}><h2>{title}</h2></article>
```

```svelte
<script lang="ts">
	import Card from './Card.svelte';
	import { motion } from '@humanspeak/svelte-motion';
	const MotionCard = motion.create(Card, { displayName: 'MotionCard' });
</script>

<MotionCard title="Übersicht" layout exit={{ opacity: 0 }} />
```

The factory does not inspect compiled component internals. Zero roots, multiple invocations, a changing root, or a failed namespace validator disables root-bound features and reports `PRESENCE_ROOT_FORWARDING_REQUIRED`.

## Visual-element ownership and state machine

One mounted real root owns one Motion visual element. Its state is:

```text
UNATTACHED -> ATTACHED -> RESOLVED -> ANIMATING <-> RETARGETING
ATTACHED/RESOLVED/ANIMATING -> DETACHING -> DESTROYED
ANIMATING -> EXITING (SPEC-001) or PROJECTING (SPEC-002), still same visual element
```

The component owns prop resolution and the root attachment. Motion owns latest values, generators, playback controls, and render state. Feature instances are mounted once per root and disposed in reverse dependency order. Gesture and projection features write through the visual element; direct competing `style.transform` writers are forbidden.

Authored static style, motion values, declarative animation, gestures, drag, and projection form distinct channels. A deterministic priority resolver composes them per property: projection transform wraps the visual transform; drag owns its axes while active; gesture variants override animate keys while active; imperative controls replace the animate channel only; authored untouched keys persist. On channel release, the next lower channel is revealed without reseeding from stale DOM style.

## Scheduling and read/write phases

Prop and variant resolution is COMPUTE. Root geometry and computed style required for origin parsing are READ. Visual-element render is WRITE. DOM callbacks and prop changes enqueue into Motion's frame scheduler. No Svelte effect directly mutates animated style outside WRITE, and no feature creates its own rAF.

Initial attachment may read baseline style before any Motion write. All later layout reads follow SPEC-002. User `onMotionUpdate` runs after internal WRITE with an immutable numeric/string snapshot and must not be used as a scheduler hook.

## Interruption, cancellation, and velocity

Prop changes and controls retarget from current Motion values and velocities. `stop()` freezes current values, clears controls, and retains those values as the authored animation channel until another target is set. Detaching a controls subscriber removes its channel and reveals declarative targets without resetting DOM to pre-animation styles.

Exit and re-entry follow SPEC-001 generation semantics. Projection interruption follows SPEC-002. A feature cancellation cannot cancel another channel's playback control. Completion promises resolve for completed work and reject with a typed `MotionCancellationError` only for imperative APIs that document rejection; component callbacks use `interrupted: true` event state rather than unhandled rejection.

## SSR and hydration

The server resolves serializable initial styles without browser globals. `initial={false}` renders animate/final styles. Motion values contribute their current value. Functions requiring DOM measurement are deferred. SVG attributes are serialized in their SVG names, and transform-origin output is deterministic across server/client.

Hydration adopts the server values into the visual element before enabling animation. It does not replay `initial` if the server already emitted it. A mismatch in serializable target logs `PRESENCE_HYDRATION_STYLE_MISMATCH` and uses the client target without tearing down the root. Optimized appear is optional and must prove identical handoff values.

## Async boundaries, forks, and HMR

Pending fork components may resolve pure props but do not attach roots, create visual elements, load browser features, or invoke lifecycle callbacks before commit. Discarded forks release loaded feature promises by generation. Committed forks attach once. An async LazyMotion feature completion applies only when root and generation still match.

HMR disposal cancels controls, unregisters values and frames, detaches gestures/observers, releases presence/projection ownership, clears `will-change`, calls `rootRef(null)`, and destroys the visual element. Module replacement must not produce duplicate attachments or callbacks.

## Reduced motion and accessibility

Policy resolves nearest MotionConfig then element override. `always` skips transform/layout/spatial animation and applies terminal values; `never` ignores the media preference; `user` snapshots `prefers-reduced-motion` reactively on the client. Essential opacity is permitted only if explicitly configured by the target and must be immediate under `always`.

Native semantics are preserved: a motion button remains a button, events retain their types, disabled state blocks gestures, and SVG roles are not invented. Motion does not make a non-interactive element keyboard accessible automatically; SPEC-007 defines gesture warnings. Transform animation cannot remove visible focus outlines. `skipAnimations` still invokes lifecycle completion in deterministic microtask order.

## Failure modes and diagnostics

| Condition                            | Behavior                                               | Diagnostic                          |
| ------------------------------------ | ------------------------------------------------------ | ----------------------------------- |
| custom root missing/multiple/changes | disable root-bound features; retain ordinary component | `PRESENCE_ROOT_FORWARDING_REQUIRED` |
| HTML/SVG mismatch                    | static render, reject feature mount                    | `PRESENCE_ROOT_NAMESPACE_MISMATCH`  |
| unsupported animated value           | leave authored value and skip key                      | `PRESENCE_VALUE_UNSUPPORTED`        |
| transform writer conflict            | visual-element channel wins in dev strict mode         | `PRESENCE_TRANSFORM_OWNER_CONFLICT` |
| late lazy feature                    | ignore stale generation                                | `PRESENCE_STALE_FEATURE`            |
| server browser-global access         | build/test failure; static fallback                    | `PRESENCE_SSR_GLOBAL_ACCESS`        |

German UI-facing diagnostic text and data-minimization rules follow ARCHITECTURE.md.

## Package, bundle, and version requirements

Core binding depends on Motion, values, variants, and capability interfaces. Presence, projection, gestures, drag, and route integration are lazy/optional. Named tag imports must not pull the complete generated element registry. `domMin` excludes gestures/layout/drag; `domAnimation` adds declarative animation and presence; `domMax` adds in-page features but never SvelteKit transitions.

Every entry is side-effect-free except explicitly declared CSS assets. Server import performs no DOM access. The Svelte floor is `5.56.10`; attachment syntax and component typings are tested at the floor/latest. No default module imports private Svelte runtime functions.

## Deterministic acceptance tests

- Scenario 8: native root, forwarded custom root, nested custom root, zero/multiple root failure, replacement root, HTML/SVG namespaces.
- Scenario 22: SSR output, hydration adoption, `initial={false}`, MotionValue style, SVG, and no browser globals.
- Scenario 25: generated props/events/generics, custom component prop preservation, declaration scan, clean `svelte-check`.
- Scenario 26: global/nearest/element reduced-motion precedence, media changes, skip completion.
- Channel tests cover declarative, controls, hover/tap/drag, projection wrapping, stop/freeze, detach/reveal, and velocity-continuous retargeting.
- Phase tests instrument every geometry/style read and write; HMR and async fork tests assert one attachment and zero stale work.

All clocks and frames are deterministic; no test sleeps.
