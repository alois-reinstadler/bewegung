# SPEC-007 — Gestures, pan, drag, constraints, and reorder

Status: implementation-ready target contract  
Release: R2  
Canonical coverage: interruption/performance integration for scenarios 14, 16, 24, 26, 27

## Context, goals, and non-goals

This feature maps pointer, keyboard, focus, intersection, and drag-control input into Motion gesture/drag features and the shared visual element. Motion owns gesture utilities, pan sessions, inertia, constraints math, and animation. Goals are hover, tap/press, focus, in-view, pan, drag axes, constraints, direction lock, elastic/momentum/snap, controls, reorder, cleanup, and accessibility. Non-goals are custom physics, a second pointer loop, generic sortable semantics without application labels, scroll APIs, or direct transform writers.

## Public TypeScript surface

```ts
import type { Component, Snippet } from 'svelte';
import type {
	DragControls as CoreDragControls,
	DragInfo,
	PanInfo,
	TargetAndTransition,
	Transition
} from 'motion';

export type GestureTarget = string | readonly string[] | TargetAndTransition;
export type DragAxis = true | 'x' | 'y';
export type DragConstraintBox = { top?: number; right?: number; bottom?: number; left?: number };
export type ElementReference<E extends Element = HTMLElement> = E | (() => E | null | undefined);

export interface ViewportOptions {
	root?: ElementReference<Element>;
	margin?: string;
	amount?: 'some' | 'all' | number;
	once?: boolean;
}

export interface MotionGestureProps<E extends Element = Element> {
	whileHover?: GestureTarget;
	whileTap?: GestureTarget;
	whileFocus?: GestureTarget;
	whileInView?: GestureTarget;
	whileDrag?: GestureTarget;
	viewport?: ViewportOptions;
	onHoverStart?: (event: PointerEvent, element: E) => void;
	onHoverEnd?: (event: PointerEvent, element: E) => void;
	onTapStart?: (event: PointerEvent | KeyboardEvent, element: E) => void;
	onTap?: (event: PointerEvent | KeyboardEvent, element: E) => void;
	onTapCancel?: (event: PointerEvent | KeyboardEvent, element: E) => void;
	onFocusStart?: (event: FocusEvent, element: E) => void;
	onFocusEnd?: (event: FocusEvent, element: E) => void;
	onViewportEnter?: (entry: IntersectionObserverEntry) => void;
	onViewportLeave?: (entry: IntersectionObserverEntry) => void;
	onPanSessionStart?: (event: PointerEvent, info: PanInfo) => void;
	onPanStart?: (event: PointerEvent, info: PanInfo) => void;
	onPan?: (event: PointerEvent, info: PanInfo) => void;
	onPanEnd?: (event: PointerEvent, info: PanInfo) => void;
	drag?: DragAxis;
	dragConstraints?: DragConstraintBox | ElementReference<Element>;
	dragElastic?: boolean | number | DragConstraintBox;
	dragMomentum?: boolean;
	dragTransition?: Transition;
	dragDirectionLock?: boolean;
	dragPropagation?: boolean;
	dragSnapToOrigin?: boolean;
	dragListener?: boolean;
	dragControls?: DragControls;
	onDirectionLock?: (axis: 'x' | 'y') => void;
	onDragStart?: (event: PointerEvent, info: DragInfo) => void;
	onDrag?: (event: PointerEvent, info: DragInfo) => void;
	onDragEnd?: (event: PointerEvent, info: DragInfo) => void;
	onDragTransitionEnd?: () => void;
}

export interface DragStartOptions {
	snapToCursor?: boolean;
	distanceThreshold?: number;
}

export interface DragControls extends CoreDragControls {
	start(event: PointerEvent, options?: DragStartOptions): void;
	stop(): void;
	cancel(): void;
}

export function createDragControls(): DragControls;

export interface ReorderGroupProps<T> {
	axis?: 'x' | 'y' | 'auto';
	values: readonly T[];
	onReorder: (values: readonly T[]) => void;
	itemKey: (item: T) => string | number;
	as?: 'ul' | 'ol' | 'div';
	label: string;
	children: Snippet;
}

export interface ReorderItemProps<T> {
	value: T;
	disabled?: boolean;
	as?: 'li' | 'div';
	ariaLabel: string;
	children: Snippet;
}

export interface ReorderComponents {
	Group: <T>() => Component<ReorderGroupProps<T>>;
	Item: <T>() => Component<ReorderItemProps<T>>;
}

export const Reorder: ReorderComponents;
```

The concrete generic Svelte declarations may use generated component helpers, but consumer inference for `T`, events, and refs is mandatory.

## Svelte usage

```svelte
<script lang="ts">
	import { createDragControls, motion } from '@humanspeak/svelte-motion';
	const controls = createDragControls();
</script>

<button onpointerdown={(event) => controls.start(event)}> Ziehen starten </button>
<motion.div
	drag="x"
	dragControls={controls}
	dragListener={false}
	dragConstraints={{ left: -120, right: 120 }}
	whileDrag={{ scale: 1.03 }}
	aria-label="Horizontale Position"
/>
```

```svelte
<Reorder.Group
	axis="y"
	values={items}
	itemKey={(item) => item.id}
	onReorder={(nextItems) => (items = [...nextItems])}
	label="Prioritäten"
>
	{#each items as item (item.id)}
		<Reorder.Item value={item} ariaLabel={`${item.name} verschieben`}>
			{item.name}
		</Reorder.Item>
	{/each}
</Reorder.Group>
```

## Ownership and state machines

Gesture channels are independent booleans with deterministic priority in SPEC-003. Hover uses Motion's true-hover gating. Tap owns one pointer/keyboard press session and uses pointer capture. Focus responds to focus-visible semantics. In-view owns one shared IntersectionObserver bucket per equivalent options tuple.

Drag states:

```text
IDLE -> POINTER_PENDING -> DRAGGING_FREE|DRAGGING_LOCKED_X|DRAGGING_LOCKED_Y
DRAGGING_* -> RELEASING(inertia/spring) -> IDLE
POINTER_PENDING/DRAGGING/RELEASING -> CANCELLED -> IDLE
```

Only one writer owns each drag axis. Drag writes x/y Motion values through the visual element. Projection wraps the resulting transform and may read active geometry. Gesture variant channels may own other transform keys but cannot replace the active drag axis. Reorder consumes drag position/velocity and projection boxes; it never directly writes layout transforms.

Nested drags honor `dragPropagation`. The nearest eligible session wins pointer ownership unless propagation is explicit. Controls are handles, not global singletons; a start event selects currently mounted subscribers according to hit testing and root association.

## Scheduling and read/write phases

Pointer events enqueue samples. Active drag reads constraint/root/scroll geometry in Motion READ, computes axis/elastic/inertia/reorder in COMPUTE, and writes visual-element transforms in WRITE. Pointer handlers do not synchronously call geometry APIs after a Motion write. Constraint element resize/scroll invalidates a future READ through shared observers.

Drag may request per-frame reads only for the active node, its constraint element, scroll ancestors, and reorder candidates within the active group ceiling. All reads stop on release/cancel. Hover/tap/focus need no rAF. Intersection callbacks enqueue into Motion, never write styles directly.

## Interruption, cancellation, and velocity continuity

Pointer cancel, lost capture, window blur, Escape, element detach, HMR, and route owner transfer cancel the active session. Cancel freezes or restores according to `dragSnapToOrigin`; it releases pointer capture and axis ownership before callbacks. Inertia interrupted by a new drag samples the current x/y values and velocity, then seeds the new session without jumping. Constraint changes clamp/retarget from current value; they do not reset velocity unless the value is forcibly clamped at a hard boundary.

Gesture start/end retarget only keys owned by that gesture and reveal lower channels on release. Rapid press, hover during drag, and direction-lock handoff preserve unaffected values and velocities. `onDragEnd` fires at pointer release; `onDragTransitionEnd` fires after momentum/snap settlement and exactly once unless cancelled, in which case no transition-end callback fires.

## SSR, hydration, async forks, and HMR

SSR renders props/styles but attaches no event, media, observer, or pointer session. Hydration attaches after the root and does not synthesize hover/focus/in-view starts until actual browser state is observed. A server-rendered focused state is not assumed.

Pending forks create no listeners, observers, controls subscribers, or drag locks. Discarded forks are invisible. Committed forks attach once. HMR cancels sessions/inertia, releases pointer capture/axis locks, removes listeners/observer refs, clears gesture channels and `will-change`, and prevents old callbacks from reaching the new root.

## Reduced motion and accessibility

Input remains functional under reduced motion. Hover/tap/focus/drag targets apply terminal states immediately; drag follows the pointer because that is direct manipulation, while momentum, elastic bounce, and snap animation are disabled or made immediate. Reorder commits correct DOM order without animated projection.

Tap keyboard support applies only to natively interactive elements or elements with appropriate role and focusability. Enter/Space follows button semantics and avoids double activation. Development warns when `whileTap`/tap callbacks are placed on a non-interactive, unfocusable element. Focus animation never removes the focus ring.

Drag alone is not keyboard accessible. Reorder requires an application-visible keyboard mechanism: arrow-key move commands on the item/handle, updated DOM order, and a polite status such as “Eintrag 2 von 5”. The library provides event/state hooks but does not invent localized item names. Pointer target size, touch-action, and scroll-lock remain application CSS responsibilities, with diagnostics for impossible axis/touch-action combinations.

## Failure modes and diagnostics

| Condition                           | Behavior                                      | Diagnostic                          |
| ----------------------------------- | --------------------------------------------- | ----------------------------------- |
| constraints unresolved/disconnected | unconstrained drag or cancel if strict        | `PRESENCE_DRAG_CONSTRAINTS_MISSING` |
| second axis writer                  | active drag owner wins                        | `PRESENCE_DRAG_AXIS_CONFLICT`       |
| non-interactive tap target          | pointer still works; keyboard contract absent | `PRESENCE_GESTURE_INACCESSIBLE`     |
| pointer capture lost                | deterministic cancel                          | `PRESENCE_DRAG_CAPTURE_LOST`        |
| candidate ceiling exceeded          | reorder only nearest bounded candidates       | `PRESENCE_LAYOUT_BUDGET_EXCEEDED`   |
| callback throws                     | cleanup first, then surface through boundary  | `PRESENCE_GESTURE_CALLBACK_ERROR`   |
| unsupported IntersectionObserver    | initial static state; optional eager enter    | `PRESENCE_INVIEW_UNAVAILABLE`       |

## Package, bundle, and version requirements

Gestures depend on Motion gesture/drag utilities, motion values, visual-element channels, and projection interfaces for constraints/reorder. They do not depend on presence control flow or SvelteKit. `domAnimation` may include hover/tap/focus/in-view; drag/reorder belong to `domMax` or explicit entry points. Importing hover must exclude drag, reorder, and projection math.

Svelte floor is `5.56.10`; only supported attachment/lifecycle/context APIs are used. Browser capabilities are probed at attachment time. No private Svelte APIs or independent frame libraries.

## Deterministic acceptance tests

Use synthetic pointer/keyboard/focus/intersection events, programmable geometry, fake clock, and fake Motion frames. Cover hover capability, tap capture/keyboard/cancel, focus-visible, observer pooling/once, pan thresholds, every drag axis/constraint/elastic/momentum/snap/lock/propagation/controls option, scroll during drag, nested projection, reorder x/y/auto/RTL/grid, DOM-order output, callback order, inertia interruption velocity, reduced motion, async forks, HMR, and accessibility diagnostics. Phase tests prove bounded active reads, zero idle reads, and no geometry during WRITE. No test sleeps.
