# Project Presence — Phase 1 architecture

Status: normative Phase 1 design; implementation is not authorized by this document  
Phase 0 record: [FINDINGS.md](./FINDINGS.md)  
Specification index: [SPEC-001](./SPEC-001-presence-primitive.md), [SPEC-002](./SPEC-002-projection-tree.md), [SPEC-003](./SPEC-003-motion-binding.md), [SPEC-004](./SPEC-004-page-transitions.md), [SPEC-005](./SPEC-005-motion-values.md), [SPEC-006](./SPEC-006-variants-orchestration.md), [SPEC-007](./SPEC-007-gestures-drag.md), [SPEC-008](./SPEC-008-scroll-imperative-apis.md), [SPEC-009](./SPEC-009-ssr-async-hmr-types.md), [SPEC-010](./SPEC-010-testing-performance.md), [SPEC-011](./SPEC-011-packaging-version-compatibility.md), [SPEC-012](./SPEC-012-upstream-primitives.md)

## 1. Executive decision

Project Presence is a Svelte renderer binding around `motion` and `motion-dom`, not an animation engine. The binding owns Svelte components, snippets, lifecycle adaptation, DOM registration, event wiring, SvelteKit navigation coordination, and diagnostics. Motion owns generators, easing, value integration, visual-element animation, drag physics, projection math, scale correction, and the animation frame scheduler.

The default architecture is supported-userland Track A′. It uses native elements, attachments, context, snippets, and Svelte transitions. It imports no private effect or batch function. Track D specifies the missing public pre/post DOM-commit primitive in parallel. Track B is dormant and requires separate approval. Track C and the original private-import Track A are rejected.

The accepted product contract is:

- exact `mode="wait"` uses an owned `present` prop and named `child` snippet;
- caller-owned control flow supports `sync`, `popLayout`, and documented approximate wait only;
- `motion.create(Component)` requires that the component forward one root attachment/ref;
- View Transitions exclusively own route pixels and cross-route shared elements;
- Motion projection exclusively owns in-page live DOM;
- browsers without View Transitions receive an opacity fade-through and no shared-element morph.

## 2. Evidence and five-day drift check

Phase 0 remains the evidence baseline. Its exact `svelte@5.56.10` citations establish branch retention, transition aggregation, the missing passive pre-commit lifecycle, and the unavailable private exports. In particular, see `FINDINGS.md` P1–P3 and its citations to `effects.js:599-629`, `effects.js:675-720`, `branches.js:76-163`, `transitions.js:182-299`, `batch.js:383-390`, `batch.js:450-457`, and `internal/client/index.js:109,115-127`.

Only two drift checks could materially alter Phase 1 and were repeated on 2026-08-29:

1. `svelte@5.57.0` corresponds to release commit [`7bc0a70f`](https://github.com/sveltejs/svelte/tree/7bc0a70fe64dbb3fa3848b741963f31d1e10a8dc). Its [`src/internal/client/index.js:115`](https://github.com/sveltejs/svelte/blob/7bc0a70fe64dbb3fa3848b741963f31d1e10a8dc/packages/svelte/src/internal/client/index.js#L115) still exports only `eager` and `flushSync as flush` from the batch module; [`:121-133`](https://github.com/sveltejs/svelte/blob/7bc0a70fe64dbb3fa3848b741963f31d1e10a8dc/packages/svelte/src/internal/client/index.js#L121-L133) still omits pause/resume/destroy; and [`package.json:53-64`](https://github.com/sveltejs/svelte/blob/7bc0a70fe64dbb3fa3848b741963f31d1e10a8dc/packages/svelte/package.json#L53-L64) still exposes only the aggregate client entry. Track A remains impossible without a patch or transform.
2. `@humanspeak/svelte-motion` advanced from pinned `v0.9.4` to [`v0.10.0` / `8edc3c8b`](https://github.com/humanspeak/svelte-motion/tree/8edc3c8cbe9169bcb81ea7a5e8457fe9073c8e2e). Source inspection confirms that clone-based default presence, owned `PresenceChild`, and bounded Resize/Mutation observer projection all remain. The release adds meaningful Motion 13, visual-element, drag, SVG, reduced-motion, and type work. This strengthens the contribution-first decision but does not close P1 or P3.

The second paragraph is a source-based inference: new upstream work reduces the amount to replace, while retained clone and observer seams preserve the same termination questions.

## 3. Workspace observation

The directory is not a Git repository and has no on-disk `AGENTS.md`. The session-supplied AGENT-BASELINE is therefore the operative instruction set. Before Phase 1 writes, the directory contained only:

- `FINDINGS.md`;
- `scratch/` with a pnpm manifest, lockfile, and installed Phase 0 audit dependencies;
- four clean, commit-pinned Git repositories under `vendor/` matching the Phase 0 pins.

No pre-existing user edits were found. The absent root Git history is operationally important: Phase 1 documents cannot be reviewed with a root `git diff`, and Phase 2 must not assume the current directory is a clone.

## 4. Logical package boundaries

These roles are normative even if contribution maps them to internal modules and export subpaths of `@humanspeak/svelte-motion`.

| Logical package  | Responsibility                                                                 | May depend on                                                                      | Must not depend on                        |
| ---------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----------------------------------------- |
| `svelte-compat`  | Svelte capability/version policy; lifecycle adapter interface                  | public `svelte` APIs                                                               | Motion, SvelteKit, private Svelte modules |
| `motion-values`  | Svelte-lifecycle augmentation of Motion values                                 | `motion`, `motion-dom` value types                                                 | DOM components, projection, SvelteKit     |
| `presence`       | registration, native outro holds, owned wait, nested exit accounting           | `motion`, `motion-dom`, `svelte-compat`, values                                    | projection implementation, SvelteKit      |
| `projection`     | projection-node adapter, invalidation, ownership registry, phased scheduling   | `motion-dom`, `svelte-compat`, values                                              | presence control flow, SvelteKit          |
| `motion-binding` | generated native components, custom-component factory, visual-element features | values, presence, projection, variants, gestures                                   | SvelteKit                                 |
| `transitions`    | persistent SvelteKit route coordinator, View Transition naming/fallback        | public SvelteKit navigation APIs, projection ownership interface, `motion` animate | private SvelteKit runtime                 |
| `testing`        | deterministic clocks, conformance fixtures, trace tooling                      | public package surfaces                                                            | production packages depending on testing  |

Dependency direction is acyclic: `svelte-compat` and Motion core are leaves; values sit above Motion; presence/projection sit above leaves; the binding composes them; transitions integrates the binding with Kit; test utilities depend inward only from test code.

No public entry exposes raw `pause_effect`, `resume_effect`, effect nodes, DOM ranges, `Batch`, or `current_batch`.

## 5. Global runtime model

### 5.1 One frame loop

All animated work uses Motion's frame scheduler. Each frame has strict phases:

```text
Svelte invalidation
  -> before-commit snapshot (when supported)
  -> Svelte DOM commit
  -> Motion READ: post-commit geometry, scroll, computed style
  -> Motion COMPUTE: projection delta, targets, velocities
  -> Motion WRITE: transforms, opacity, CSS variables
  -> completion/callback dispatch
```

Observers may invalidate a future transaction; they never create an independent animation rAF loop. No geometry API may be called after the first write in a frame. Idle registered nodes are not measured. Active drag and pop-layout may request bounded per-frame reads only for their active nodes.

### 5.2 Transaction and ownership identities

Every mutable operation carries a monotonically increasing `generation`. Async completions apply only if their generation is current. Every DOM root carries exactly one pixel owner:

- `motion-projection` for in-page layout;
- `view-transition` during an opted-in route transaction;
- `none` when static or reduced motion suppresses transforms.

Acquiring `view-transition` suspends Motion projection and removes its projection transform before the old snapshot. Releasing it occurs in unconditional route cleanup. Conflicting acquisition logs `PRESENCE_OWNER_CONFLICT` in development and selects View Transition ownership for route safety.

### 5.3 Cancellation and continuity

Cancellation is retargeting, not resetting. A new target samples current value and velocity from the Motion value, cancels the obsolete control, and starts the replacement with that velocity where the generator accepts it. Projection interruption promotes the current corrected visual box to the next snapshot. Same-key presence re-entry resumes the retained Svelte branch on supported control-flow paths; a cloned or second mount never qualifies.

Callbacks settle exactly once and in this order: internal state update, value/projection cleanup, user cancellation/completion callback, parent accounting. Stale promises may resolve but perform no writes.

## 6. Svelte lifecycle policy

The supported baseline is Svelte `>=5.56.10 <6` initially, tested at the floor, latest supported minor, and explicit async-capable lanes. Capability probes, not version strings alone, decide optional lifecycle support. Svelte 6 is unsupported until the same conformance matrix passes and its batch/fork semantics are documented.

The current adapter modes are:

- `commit-hook`: future automatic P3, using the SPEC-012 public primitive;
- `bounded-observer`: default supported-userland fallback for known mutations and external DOM changes;
- `explicit-transaction`: `layout.update(fn)` captures before, invokes `fn`, and schedules post-commit measurement; it is exact only when all relevant mutation is inside the transaction;
- `disabled`: final geometry is applied without layout animation.

`$effect.pre` may help a component observe its own dependencies but is never described as a passive renderer-wide before-commit hook. Discarded async forks create no visible presence, projection, or callback side effects. Committed forks behave as one transaction. HMR disposal increments generations, cancels animation controls, disconnects observers, releases ownership/names, and unregisters frame work.

## 7. Presence policy

Native motion elements install a real Svelte global transition/outro hold on their actual element. The visual Motion exit and the no-op Svelte hold share one immutable resolved exit plan. The plan includes per-property transition precedence, delay, repeat count/type/delay, spring settling thresholds, and parent/child orchestration.

Finite hold duration is the maximum critical path through that plan. An infinite repeat is invalid for exit and is normalized to one terminal iteration with a development diagnostic; the library never retains a branch forever. At the hold deadline, the binding commits the exact terminal sample before Svelte may remove DOM. If the actual Motion animation and estimator disagree beyond one frame or 5%, the binding reports `PRESENCE_EXIT_ESTIMATOR_DRIFT`; an underrun forces the terminal sample first, while an overrun retains an already-complete inert branch until the declared hold expires.

True wait is owned:

```svelte
<AnimatePresence present={open} mode="wait">
	{#snippet child()}
		<motion.section key="panel">Inhalt</motion.section>
	{/snippet}
</AnimatePresence>
```

Caller-owned `{#if}` inside default children cannot prevent the new branch from mounting and is labelled approximate wait. Stable DOM order is refreshed only while connected and stored as parent id, sibling rank, and connected anchors through exit; disconnected `compareDocumentPosition` is never the sole ordering source.

## 8. Projection policy

`motion-dom` projection nodes and math remain authoritative. A binding adapter supplies mount/unmount, `willUpdate`, `didUpdate`, scroll/root configuration, shared `layoutId` registration, and phase-safe rendering.

Automatic unrelated-state FLIP is conditional on SPEC-012's pre/post commit lifecycle. Until then, bounded observers cover an explicit mutation envelope and `layout.update()` offers an exact application-owned transaction. The product must not call these equivalent to universal automatic P3. If an invalidation arrives without a valid before snapshot, projection is skipped and final geometry is committed; guessing from a post-mutation box is prohibited.

Over an empirically established active-node ceiling, low-priority layout animations are skipped for the transaction. The system never falls back to animating width/height and never begins continuous idle measurement.

## 9. Route-transition policy

One coordinator is installed in a persistent root layout. Supported browsers use `document.startViewTransition`; the coordinator resolves Kit's navigation gate inside the update callback and awaits `navigation.complete` so restored scroll is part of the new snapshot. A generation token and `skipTransition()` handle double navigation and aborts. Direction is derived from navigation type and popstate delta.

Shared route elements receive unique, CSS-safe temporary `view-transition-name` values. Duplicate registration disables the morph for that id and logs a diagnostic; it never risks skipping the entire document transition. Focus remains Kit/application owned. Initial SSR/hydration has no enter animation. Reduced motion bypasses snapshots and animation. Unsupported browsers fade the persistent route shell out, commit and restore, then fade in. Cleanup runs after success, skip, abort, rejection, and HMR.

## 10. Release allocation and complete scope ledger

`C0` is a non-published conformance branch against humanspeak `v0.10.0`. Tests are added before implementation. Published release labels are semantic capability milestones; exact upstream version numbers are chosen by humanspeak maintainers.

| Scope item                                                                                    | Owning spec      | Allocation   | Ship condition                                                                                                  |
| --------------------------------------------------------------------------------------------- | ---------------- | ------------ | --------------------------------------------------------------------------------------------------------------- |
| Native motion elements; HTML/SVG props; root refs/attachments; `motion.create`                | SPEC-003         | R1           | typed generated elements and forwarded-root contract pass                                                       |
| Sync/wait/pop presence; nested exits; order; re-entry; spring holds                           | SPEC-001         | R1           | scenarios 1–3 and 5–8 pass on owned/supported paths; scenario 4 retention passes before R2 neighbour projection |
| Motion values, springs, transforms, velocity, time, templates, `will-change`                  | SPEC-005         | R1           | deterministic value/event/cleanup suite passes                                                                  |
| Variants, inheritance, custom data, stagger, child orchestration, controls                    | SPEC-006         | R1           | cancellation and critical-path orchestration pass                                                               |
| SSR, hydration, `initial={false}`, reduced motion, types                                      | SPEC-009         | R1           | floor/latest Svelte and SSR lanes pass                                                                          |
| Projection tree, layout, `layoutId`, LayoutGroup, layoutScroll, scale correction              | SPEC-002         | R2           | supported invalidation envelope and scenarios 3–16 pass or expose specified block                               |
| Hover, press/tap, focus, in-view, pan, drag, constraints, reorder                             | SPEC-007         | R2           | pointer/keyboard/accessibility and velocity tests pass                                                          |
| Scroll values, in-view hooks, imperative animate/scope/frame APIs                             | SPEC-008         | R2           | lifecycle, container, offset, cancellation tests pass                                                           |
| Generic `animateView` state transaction (not Kit navigation)                                  | SPEC-008         | R2           | exclusive ownership and explicit fade subject/instant fallback pass                                             |
| Reorder, `useCycle`, value-follow/template/style-string helpers                               | SPEC-005/006/007 | R1–R2        | generic, lifecycle, keyboard, and tree-shaking fixtures pass                                                    |
| Motion passthroughs: easing, interpolation, frame/delay, generators, DOM effects, `arc` paths | SPEC-005/008/011 | R1–R2        | upstream-exact types and isolated import graphs pass                                                            |
| `m`/LazyMotion and `domMin`/`domAnimation`/`domMax` bundles                                   | SPEC-003/011     | R1–R2        | strict lazy loading, stale import cancellation, and increasing feature graphs pass                              |
| Optimized appear, style serialization, capability/diagnostic hooks                            | SPEC-005/009     | R1           | deterministic SSR handoff, CSP, cleanup, and privacy gates pass                                                 |
| Async boundaries/forks and HMR hardening for all R1/R2 features                               | SPEC-009         | R2           | committed/discarded fork and HMR leak suites pass                                                               |
| SvelteKit crossfade, route shared elements, double/aborted/pop navigation, fallback           | SPEC-004         | R3           | scenarios 9, 12, 17–21 pass in VT and fallback lanes                                                            |
| Canonical conformance, trace budgets, bundle gates, device baselines                          | SPEC-010         | C0–R3        | test-first gates pass for each release                                                                          |
| Entry points, lazy features, tree shaking, peers, Svelte compatibility                        | SPEC-011         | C0–R3        | isolated-entry bundle and version matrix passes                                                                 |
| Public pre/post commit and optional promise-backed outro RFC contracts                        | SPEC-012         | Track D / R4 | upstream primitive exists; universal automatic P3 then enabled                                                  |
| Automatic unrelated-state FLIP beyond observer/explicit envelope                              | SPEC-002/012     | R4           | commit-hook conformance passes; not claimed earlier                                                             |

Nothing in the requested scope is omitted. R1–R3 provide the supported-userland product; R4 upgrades automatic P3 when an upstream primitive exists. The absence of R4 must be visible in capabilities and diagnostics, never hidden behind optimistic documentation.

## 11. Canonical scenario traceability

Test types: `U` unit with deterministic clock, `C` Svelte component/browser DOM, `E` browser end-to-end, `T` performance trace, `Y` compile/type/SSR matrix.

|   # | Scenario                         | Owner/spec                         | Release | Test  | Supported mechanism                                                     | Expected fallback                                    | Blocking primitive                               |
| --: | -------------------------------- | ---------------------------------- | ------- | ----- | ----------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------ |
|   1 | sync exit                        | presence / SPEC-001                | R1      | U,C   | native global Svelte outro + Motion exit                                | immediate final state under reduced motion           | none                                             |
|   2 | true wait                        | presence / SPEC-001                | R1      | C     | owned `present` + named `child`                                         | caller-owned flow is approximate and diagnosed       | opaque-snippet ownership for drop-in only        |
|   3 | popLayout                        | presence+projection / SPEC-001/002 | R1      | C,E   | connected snapshot, retained real node, absolute pop                    | sync exit without pop if snapshot invalid            | none                                             |
|   4 | keyed removal + neighbour layout | projection / SPEC-002              | R2      | C,E   | presence transaction plus projection snapshot                           | explicit transaction or final geometry               | UP-001 for universal automatic trigger           |
|   5 | interrupted same-key exit        | presence / SPEC-001                | R1      | C     | Svelte branch reversal + generation retarget                            | new mount only after completed destruction           | none on owned/native keyed path                  |
|   6 | nested presence, parent removed  | presence / SPEC-001                | R1      | U,C   | recursive Svelte outros + library group accounting                      | force-settle invalid registrations with diagnostic   | none                                             |
|   7 | spring exit, no duration         | presence / SPEC-001                | R1      | U,C   | shared resolved generator and finite hold estimate                      | terminal sample at deadline + drift diagnostic       | promise outro would remove estimation need       |
|   8 | component root is component      | binding / SPEC-003                 | R1      | Y,C   | forwarded root attachment/ref                                           | explicit host or non-motion-capable error            | generic root discovery intentionally unsupported |
|   9 | exit during Kit navigation       | transitions+presence / SPEC-004    | R3      | E     | VT owns route; in-page exits settle before/are skipped at commit policy | shell fade-through                                   | none                                             |
|  10 | unrelated-state automatic FLIP   | projection / SPEC-002              | R4      | C,E,T | UP-001 batch pre/post hook                                              | bounded observers, `layout.update`, or skip          | UP-001                                           |
|  11 | sibling shared `layoutId`        | projection / SPEC-002              | R2      | C,E   | Motion shared projection registry                                       | crossfade/final geometry when invalid snapshot       | UP-001 only for universal triggers               |
|  12 | cross-route `layoutId`           | transitions / SPEC-004             | R3      | E     | unique View Transition names; Motion suspended                          | whole-route opacity fade                             | browser VT support for morph                     |
|  13 | LayoutGroup keyed reorder        | projection / SPEC-002              | R2      | C,E   | group transaction and Motion projection                                 | explicit transaction/final geometry                  | UP-001 for universal triggers                    |
|  14 | layoutScroll                     | projection / SPEC-002              | R2      | C,E   | phase-read scroll snapshots in projection nodes                         | final geometry if root unavailable                   | none                                             |
|  15 | nested layout + correction       | projection / SPEC-002              | R2      | C,E,T | Motion tree and scale correctors                                        | skip low-priority projection                         | UP-001 for universal triggers                    |
|  16 | interrupted layout               | projection / SPEC-002              | R2      | U,C,E | promote current visual box, preserve velocity                           | commit final geometry if ownership changes           | none                                             |
|  17 | route crossfade, no flash        | transitions / SPEC-004             | R3      | E,T   | document VT route pseudo-elements                                       | compositor opacity fade-through                      | none                                             |
|  18 | route shared element             | transitions / SPEC-004             | R3      | E     | exclusive VT name registry                                              | route fade, no morph                                 | browser VT support                               |
|  19 | interrupted navigation           | transitions / SPEC-004             | R3      | E     | generation + `skipTransition`, gates never queued                       | immediate commit/fade retarget                       | none                                             |
|  20 | back/forward + scroll            | transitions / SPEC-004             | R3      | E     | Kit `delta`, await complete/restoration in update                       | immediate restored page under reduced motion         | none                                             |
|  21 | no-VT animated fallback          | transitions / SPEC-004             | R3      | E     | persistent shell fade-out/commit/fade-in                                | immediate swap if animation APIs absent              | none                                             |
|  22 | SSR/hydration/initial false      | runtime / SPEC-009                 | R1      | Y,E   | deterministic server styles and hydration adoption                      | static final content                                 | none                                             |
|  23 | async boundary pending           | runtime / SPEC-009                 | R2      | C,E   | generation-scoped committed fork registration                           | discarded fork produces no animation                 | UP-001 for automatic projection across commit    |
|  24 | HMR mid-animation cleanup        | runtime / SPEC-009                 | R2      | C,E   | disposer registry and generation invalidation                           | immediate final DOM after replacement                | none                                             |
|  25 | clean checks and types           | packaging / SPEC-009/011           | R1      | Y     | generic-preserving public declarations, zero diagnostics                | no publish on failure                                | none                                             |
|  26 | global reduced motion            | binding / SPEC-003/009             | R1      | U,C,E | MotionConfig policy and media snapshot                                  | final state with essential opacity only if requested | none                                             |
|  27 | all performance gates            | testing / SPEC-010                 | R2, R3  | T     | deterministic phase assertions + controlled traces                      | skip low-priority layout over ceiling                | reference devices/ceiling must be measured       |

## 12. Humanspeak adoption plan

### 12.1 Contribution baseline

Phase 2 begins from humanspeak `v0.10.0`, not the Phase 0 `v0.9.4` pin. The first commits add the 27 canonical tests and performance/type gates before behavior changes. No Project Presence package is scaffolded unless contribution termination evidence is recorded.

### 12.2 Direct contributions

The following fit existing architecture and should be contributed without replacement:

- canonical deterministic tests and a Svelte floor/latest/async matrix;
- generation-token cancellation and continuity assertions around the existing visual-element core;
- formalized owned `PresenceChild` API, nested accounting, use-presence data, and exact wait examples;
- exit plan normalization shared by actual Motion animation and native Svelte hold;
- connected DOM-order snapshots and stable retained ranks;
- stricter projection phase guards around the existing `MotionDomProjectionAdapter`;
- observer bounding, diagnostics, explicit `layout.update`, and capability reporting;
- reduced-motion completion, SSR guards, HMR disposers, public type cleanup;
- isolated entry points/lazy feature bundle and bundle budgets;
- SvelteKit coordinator as an optional subpath, if maintainers accept Kit integration.

### 12.3 Code that must be replaced

- Clone presence cannot be the contract path for retained state, same-key re-entry, canvas/media, focus, or wait. It may remain only as an explicitly named `ghost` visual utility outside canonical presence.
- Projection code that reads geometry outside READ or relies on post-mutation inference as universal P3 must be replaced by the adapter modes in section 6.
- Any independent per-node rAF measurement, sleep-based timing helper, or unbounded observer fan-out must be removed from production/conformance paths.
- Instant unsupported-browser `animateView` behavior must be replaced for SvelteKit routes by the shell fade coordinator.
- Monolithic eager exports that pull drag, scroll, route transitions, or all generated tags into a basic element import must be split.

### 12.4 Breaking API changes

- Exact wait requires `present` plus named `child`; default `children` wait is renamed/documented as `approximate-wait` or rejects in strict mode.
- Canonical clone unmount semantics are deprecated and removed from `AnimatePresence`; users needing ghosts opt into a separately named utility.
- `motion.create(Component)` adds a required root-forwarding contract and rejects zero/multiple/unresolved roots.
- Projection capability becomes observable (`automatic`, `bounded-observer`, `explicit`, `disabled`) rather than claiming universal automatic layout.
- Route `layoutId` opt-in acquires exclusive VT ownership, so code relying on simultaneous Motion transforms is rejected.
- Entry-point splitting may remove undocumented root-barrel imports; compatibility re-exports may remain for one deprecation cycle only if bundle gates still pass.

### 12.5 Exact contribution termination evidence

Contribution terminates, and a narrower new binding is justified, only when a dated conformance report contains at least one of the following reproducible results against the maintainer's requested branch:

1. Maintainers explicitly reject real-node owned presence as canonical and require clone semantics for scenarios 2 or 5.
2. Maintainers reject the read/compute/write guards, no-idle-measurement rule, active-node degradation, or canonical performance gates.
3. A minimal branch replacing clone presence and isolating projection still cannot pass scenarios 1, 3–7, 11, 13, 14, 22, and 26 without replacing the generated component/visual-element core; the report must include failing test names and a dependency graph showing why.
4. `pnpm check` cannot reach zero errors and warnings or exported declarations cannot eliminate public unsafe types without changing more than 40% of binding source files, measured by changed non-test lines against the pinned branch.
5. Isolated entry imports cannot keep basic `motion.div` free of drag, scroll, View Transition, and generated-tag registries after an attempted export split; evidence is a metafile module graph from two bundlers.
6. The projection adapter cannot be reduced to one replaceable lifecycle interface: a code-ownership report shows observer assumptions spread through more than the generated container plus two projection modules after a focused refactor attempt.
7. Maintainers close or reject the contribution direction in writing. Silence or elapsed time alone is not technical termination evidence and requires product-owner governance, not an architectural claim.

A new binding must still reuse Motion engines, carry the same specs/tests, and remain narrower than humanspeak. Termination never authorizes a Svelte fork or private imports.

## 13. Diagnostics contract

All development diagnostics use stable codes, a German default message, machine-readable details, and a documentation URL. Production suppresses warnings but preserves safe fallback behavior. Required codes include:

- `PRESENCE_WAIT_REQUIRES_OWNERSHIP`;
- `PRESENCE_EXIT_INFINITE_NORMALIZED`;
- `PRESENCE_EXIT_ESTIMATOR_DRIFT`;
- `PRESENCE_ROOT_FORWARDING_REQUIRED`;
- `PRESENCE_ORDER_UNAVAILABLE`;
- `PRESENCE_LAYOUT_SNAPSHOT_MISSING`;
- `PRESENCE_LAYOUT_CAPABILITY_BOUNDED`;
- `PRESENCE_LAYOUT_BUDGET_EXCEEDED`;
- `PRESENCE_OWNER_CONFLICT`;
- `PRESENCE_VT_DUPLICATE_NAME`;
- `PRESENCE_SVELTE_UNSUPPORTED`.

Diagnostics must not contain DOM text, URLs with query parameters, source props, or user data by default.

## 14. Decisions intentionally deferred

The technical contract is complete enough for test-first implementation. Three release/governance values still require product-owner input before GA, without blocking C0:

1. the final package name if humanspeak contribution terminates;
2. the named reference laptop/Android devices and measured active-node ceiling used for R2 performance budgets;
3. the governance response window for maintainer silence, because silence is not technical termination evidence.

Phase 2 must not begin from this document unless separately authorized.
