# SPEC-010 — Test-first conformance, performance traces, and budgets

Status: implementation-ready quality contract  
Applies: C0 and every release  
Owns canonical scenario: 27 and the 27-scenario traceability suite

## Context, goals, and non-goals

Test-first means each canonical test is committed failing before implementation. Timing tests use controlled clocks and frames, never sleeps. Performance correctness separates deterministic phase invariants from noisy device traces. Goals are reproducible conformance, phase instrumentation, leak/bundle/version gates, controlled-device targets, and actionable regression reports. Non-goals are a literal zero-dropped-frame assertion on arbitrary shared CI, synthetic benchmark marketing, or accepting final-state-only tests for interruption.

## Public TypeScript testing surface

The production package exposes no test hooks by default. An optional `@humanspeak/svelte-motion/testing` entry exports development-only contracts:

```ts
export type MotionPhase = 'read' | 'compute' | 'write' | 'post-write';

export interface MotionTestClock {
	readonly now: number;
	advance(milliseconds: number): void;
	frame(milliseconds?: number): void;
	flushMicrotasks(): Promise<void>;
	runUntilIdle(options?: { maxFrames?: number }): Promise<void>;
	pending(): Readonly<{ frames: number; timers: number; microtasks: number }>;
	restore(): void;
}

export interface PhaseEvent {
	phase: MotionPhase;
	operation: string;
	frame: number;
	nodeId?: string;
}

export interface PhaseProbe {
	readonly events: readonly PhaseEvent[];
	assertNoGeometryReadsAfterWrite(): void;
	assertNoIdleGeometryReads(): void;
	reset(): void;
	restore(): void;
}

export interface ResourceCounts {
	frames: number;
	resizeObservers: number;
	mutationObservers: number;
	intersectionObservers: number;
	eventListeners: number;
	motionValues: number;
	visualElements: number;
	projectionNodes: number;
	ownershipTokens: number;
}

export interface ResourceProbe {
	snapshot(): Readonly<ResourceCounts>;
	assertReturnedTo(baseline: Readonly<ResourceCounts>): void;
	restore(): void;
}

export interface MotionTestingHarness {
	clock: MotionTestClock;
	phases: PhaseProbe;
	resources: ResourceProbe;
	restore(): void;
}

export function createMotionTestingHarness(options?: {
	frameDuration?: number;
	strict?: boolean;
}): MotionTestingHarness;
```

The entry is marked development-only, side-effect-free until called, and excluded from production exports/bundles by conditions. Scenario fixtures and trace runners remain repository tooling, not runtime API.

## Svelte usage example

```svelte
<!-- Canonical fixture component; the harness is installed by the test runner. -->
<script lang="ts">
	import { motion } from '@humanspeak/svelte-motion';
	let open = $state(true);
</script>

{#if open}
	<motion.div presenceKey="test" exit={{ opacity: 0 }}>Testinhalt</motion.div>
{/if}
<button onclick={() => (open = false)}>Ausblenden</button>
```

```ts
const harness = createMotionTestingHarness({ frameDuration: 1000 / 60, strict: true });
// Render the fixture, click through the component driver, then advance explicitly.
harness.clock.frame();
await harness.clock.flushMicrotasks();
harness.phases.assertNoGeometryReadsAfterWrite();
harness.restore();
```

The fixture contains German UI strings; test selectors use roles/names or stable test ids, never timing.

## Internal state machine and ownership

```text
UNINSTALLED -> INSTALLED(baselines captured) -> DRIVING
DRIVING -> ASSERTING -> DRIVING
DRIVING/ASSERTING -> RESTORING -> RESTORED
```

One harness owns the patched clock/frame/geometry instrumentation for a test realm. Nested harnesses are rejected. Production owns animation behavior; the harness observes and drives it but never changes target resolution. Browser trace tooling owns trace collection only, while the canonical fixture owns application state.

## Test layers and required order

1. Type/SSR unit fixtures define the API/markup first.
2. Pure unit tests define exit-plan, variant graph, values, capability, naming, and state machines.
3. Svelte component tests define live DOM identity, lifecycle, forks, and cleanup.
4. Browser E2E defines real layout, pointer, scroll, VT, focus, navigation, and HMR.
5. Instrumented deterministic phase tests define read/compute/write invariants.
6. Controlled traces establish active-node ceiling and performance baseline.

For each behavior change, the smallest failing layer is added first. A repository test claim is not independent evidence; release reports distinguish existing upstream tests, newly added canonical tests, and locally rerun results.

## Canonical suite

There are exactly 27 numbered top-level scenario fixtures matching ARCHITECTURE.md. Each fixture has a stable id `presence-001` through `presence-027`, expected capability/fallback metadata, and subcases. No release may renumber them. A machine-readable manifest maps spec, package role, release, test type, mechanism, fallback, and blocker; generated documentation is compared with ARCHITECTURE.md's table.

Every timing-sensitive fixture receives a manual clock/frame/promise driver. Forbidden patterns include `sleep`, arbitrary `setTimeout` awaiting, retry-until-pass without a state predicate, real spring wall-clock duration in unit/component tests, and fixed navigation delays. Browser tests await DOM/events/promises and use virtual Motion time where possible.

## Deterministic performance invariants

These are Boolean release gates on every runner:

- zero geometry/style-layout reads attributable to the library after the first Motion WRITE in a frame;
- zero geometry reads while a projection tree is idle;
- exactly one Motion frame scheduler; no library-owned native rAF outside Motion;
- zero duplicate element measurements within one READ unless the element's coordinate space was invalidated between them;
- observer counts bounded by projection roots/options buckets, not total list rows times ancestors;
- callback fan-out coalesced once per root/generation;
- all `will-change`, projection transforms, temporary opacity, VT names/classes, pointer captures, listeners, observers, frames, values, nodes, and ownership tokens return to baseline after completion/cancel/HMR/abort;
- zero library long tasks over 50 ms in controlled traces;
- interruption tests assert value and velocity continuity, not only terminal values;
- over-ceiling behavior skips low-priority projection and commits final geometry, never width/height animation.

Geometry APIs instrumented include `getBoundingClientRect`, offsets, client/scroll dimensions and positions, `getComputedStyle`, SVG bounding methods, range bounds, and Motion projection measurements.

## Controlled-device trace contract

Literal zero dropped frames remains the target on controlled devices, not a universal shared-CI Boolean. Before R2, C0 must record and product must approve:

- one named current laptop with 60 Hz and 120 Hz runs;
- one named mid-range Android device at its native refresh rate;
- OS/browser/power state, thermal warm-up, viewport, trace categories, and background-process protocol;
- the largest active projection-node count whose library READ+COMPUTE+WRITE p95 is at most 2.0 ms on both devices. That measured minimum is the supported active-node ceiling.

At the ceiling, each checked-in scenario records p50/p95/p99 library work, frame-interval p95/p99, dropped-frame ratio, long tasks, read count, writes, and heap/resource delta. Acceptance is:

- library work p95 `<= 2.0 ms` and p99 `<= 3.0 ms`;
- no library task `> 50 ms`;
- controlled-device target `0` dropped frames; release blocker when dropped-frame ratio exceeds the approved baseline by more than `0.5 percentage points` or frame p99 regresses by more than `10%` across three clean runs;
- memory/resource steady-state within `5%` of baseline after forced GC where the harness supports it, with zero logical resource leaks regardless of GC;
- observer callback count and layout reads do not grow superlinearly with active nodes.

Shared CI runs deterministic invariants and baseline-relative traces only on labeled stable hardware. Unlabeled runners report traces but do not fail on frame drops. View Transition and Motion projection traces are separate because the browser owns VT compositor work.

## Workloads

Controlled traces include idle tree, 1/10/ceiling layout nodes, nested correction, shared-id swap, keyed removal/pop, interrupted projection, active drag with constraints, reorder candidates, scroll root, rapid gesture retarget, 100 consecutive presence cycles, double navigation VT, no-VT fade, reduced motion, and HMR teardown. Idle runs last enough frames to prove no library box loop but use deterministic harness state, not a sleep assertion.

## Scheduling and ownership assertions

The phase probe tags each library read/write with root, generation, owner, and call site. It rejects simultaneous `motion-projection` and `view-transition` ownership. Commit-hook tests assert pre-read occurs before every mutation and after-read before Motion WRITE for sync, `flushSync`, async, and committed forks; discarded forks have none.

Cancellation tests inject interruption at 0%, between read/compute, immediately before write, 40%, deadline, and after completion. Stale callbacks are deliberately resolved out of order. Velocity tolerance is derived from the generator integrator and fake frame duration, not wall time.

## SSR, async, HMR, reduced motion, accessibility

Every canonical scenario declares applicable lanes: SSR output/hydration, sync/`flushSync`, committed/discarded/rejected forks, HMR at every state, reduced motion, keyboard/screen-reader semantics, and unsupported capability fallback. Skipped lanes require a manifest reason and reviewer approval; no silent omission.

Accessibility automation covers roles/names/focus/inert/hidden states, keyboard tap/reorder, no duplicate announcements, and route focus. Manual assistive-technology checks are release checklist evidence, not substitutes for deterministic DOM assertions.

## Failure reporting and diagnostics

Failures print scenario id, generation, capability mode, Motion phase, owner, fake time/frame, current/target value and velocity where relevant, resource diff, and the first violating operation. They redact text content and application data. A trace regression report includes hardware fingerprint and baseline commit.

Flaky tests are quarantined only with a tracked owner, root-cause hypothesis, and non-canonical replacement gate. No canonical scenario or deterministic invariant may be quarantined for release.

Required failure modes are explicit: leaked harness patching fails teardown, unsupported virtual-time APIs skip only the virtual lane while the event-driven browser lane remains, missing hardware metadata invalidates a trace, stale baselines block comparison, and a quarantined canonical id blocks release. Reports use `PRESENCE_TEST_HARNESS_LEAK`, `PRESENCE_TRACE_METADATA_MISSING`, or `PRESENCE_TRACE_BASELINE_STALE` as stable codes.

## Package, bundle, and version requirements

Testing utilities are an optional conditional export and never imported by production modules. They add no production dependency. Browser E2E uses the existing pnpm toolchain and the shared configured browser; implementation must verify page, console, network, interactions, and close opened pages. Version lanes follow SPEC-011.

Bundle tests build each public entry independently in at least Vite/Rollup and esbuild-compatible analysis, record module graphs, and prove absent feature families. C0 establishes compressed absolute baselines; subsequent releases block a `>3%` unexplained increase per entry and enforce SPEC-011 feature-exclusion gates.

## Exit criteria

Scenario 27 passes only when deterministic invariants pass, named-device ceiling/baselines are checked in and approved, controlled regressions pass, and leak/bundle/version matrices pass. “Looks smooth” and a single screenshot are not results. If reference devices remain undecided, R2 verification is incomplete and progress cannot report 100%.
