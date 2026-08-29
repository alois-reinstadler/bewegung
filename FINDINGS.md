# Project Presence — Phase 0 findings

Date: 2026-08-24  
Status: investigation complete; no production implementation started

## Executive verdict

The headline blocker is misdiagnosed. [sveltejs/svelte#8547](https://github.com/sveltejs/svelte/issues/8547) is explicitly about **renderless** children and explicitly says DOM-rendering children can be ordered from the DOM. It does not diagnose Motion presence or layout projection.

The three proposed primitives resolve as follows:

| Primitive                                   | Verdict                                         | Consequence                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 — retained children                      | **Extended / mostly refuted for element exits** | Svelte already retains the outgoing branch effect and its live DOM for `transition:`/`out:`, and resumes the same effect if its key returns. A wrapper cannot, however, diff opaque snippets or prevent a caller-owned incoming branch from mounting.                                                                                 |
| P2 — deferrable unmount of unknown duration | **Partly refuted**                              | A transition on `motion.<tag>` really delays destruction of the whole containing branch. A finite Motion spring can be converted to a settling duration. There is still no public promise/manual-completion hold for genuinely unbounded work, and an arbitrary component root cannot receive an element transition directive.        |
| P3 — pre-mutation measurement               | **Confirmed; this is the durable gap**          | `$effect.pre` is dependency-driven, not a passive before-commit observer. Current `motion-dom` still expects the renderer to call `projection.willUpdate()` before mutation; Vue supplies `onBeforeUpdate`. Continuous measurement is a useful fallback for narrow cases, not an equivalent architecture for a whole projection tree. |

The original track prior needs one material correction:

- **Track A as written is not possible.** In the exact `svelte@5.56.10` package, `pause_effect`, `resume_effect`, `destroy_effect`, `Batch`, and `current_batch` are not exports of `svelte/internal/client`. Deep source imports are blocked by the package export map. A thin shim cannot wrap functions it cannot import without an alias, source transform, or patch.
- Use **A′: supported userland APIs only** now: wrapper components, attachments, context, and `transition:`. Do not ship a `svelte-compat` package that pretends private effect functions are an available API.
- Run **D in parallel**, initially for a batch-scoped pre/post DOM-commit hook. Consider promise-backed outro completion separately; do not ask upstream to expose raw effects or DOM ranges.
- Use **B only after an explicit product decision** that drop-in true `mode="wait"`, arbitrary component roots, or live-DOM cross-route projection are worth a Svelte fork. They are not required for the recommended route architecture.
- Reject **C as an element-syntax transform**. An invasive transform could theoretically rewrite control flow and therefore gain capability, so it is not universally “ergonomics only”; that version is effectively a second compiler and is unacceptable for SSR, HMR, source maps, and Svelte 6 migration.

There is also no good reason to start a fourth broad Motion port immediately. `@humanspeak/svelte-motion` is now v0.9.4, not the v0.5.x described in the brief. Its README contradiction has been resolved, its unit suite is large, and it implements substantially more of the target surface than the other Svelte ports. Its default presence path and layout invalidation are not strong enough for this contract, but those are focused architectural seams. The first implementation activity should be a conformance branch against that project, not a greenfield monorepo.

For routes, use **View Transitions as the owner of route-level pixels and Motion projection as the owner of in-page live DOM**. A route shared element may map a `layoutId` to a unique `view-transition-name`; while that transaction is active, Motion projection must be disabled on that element. Unsupported browsers get an opacity-only fade-through in a persistent route shell. They do not get a shared-element morph.

## Evidence baseline

### Exact versions and commits

The source-level Svelte citations in this document are against the exact npm artifact installed for the audit:

- `svelte@5.56.10`, published 2026-08-20
- npm integrity: `sha512-Lcxbj8I/KAbpY+VjtY4ENQBV0dDCipfGAhqb51XQZ67CIQqXgsv/8dPkbILaj4Fb6/b6JAEM/PIVbILXgDQy2g==`
- corresponding release commit: [`56a036f4ce873a24ee6631a06d03d372523d7a9b`](https://github.com/sveltejs/svelte/tree/56a036f4ce873a24ee6631a06d03d372523d7a9b)
- all cited runtime files were byte-compared with that release commit

Current HEAD was separately audited at [`fdb3aa8ba846a23e1bda47583507ac785e50f7e1`](https://github.com/sveltejs/svelte/commit/fdb3aa8ba846a23e1bda47583507ac785e50f7e1), 2026-08-24. HEAD still reports package version 5.56.10 and still does not export the lifecycle or batch functions needed by proposed Track A. No `6`, `6.0`, or `next` release branch existed in `git ls-remote --heads` on the audit date. The public [6.0 milestone](https://github.com/sveltejs/svelte/milestone/10) was 11% complete with no due date.

Prior-art pins:

- humanspeak/svelte-motion v0.9.4: [`e825f54604ca4d598caca48cfc8b655f475194ac`](https://github.com/humanspeak/svelte-motion/tree/e825f54604ca4d598caca48cfc8b655f475194ac)
- hanielu/motion-svelte / `motion-sv` v0.1.13: [`4ce53ba165f4976acda27b8162372645a9b9bc54`](https://github.com/hanielu/motion-svelte/tree/4ce53ba165f4976acda27b8162372645a9b9bc54)
- motion-v v2.4.0 source: [`d238fd75b50ebff82a99805a7e734d8a533dbdad`](https://github.com/motiondivision/motion-vue/tree/d238fd75b50ebff82a99805a7e734d8a533dbdad)
- epavanello/motion-svelte experimental: [`c995f0d2e5b10ead504618148fae13469ac4eea9`](https://github.com/epavanello/motion-svelte/tree/c995f0d2e5b10ead504618148fae13469ac4eea9)
- micha-lmxt/svelte-motion historical v0.12.2: [`c734f01e404b091450c1bb8c174ef9a950700e23`](https://github.com/micha-lmxt/svelte-motion/tree/c734f01e404b091450c1bb8c174ef9a950700e23)
- projection behavior checked against installed `motion-dom@13.1.1`
- route lifecycle checked against exact `@sveltejs/kit@2.70.3`

### Commands and suite results

All clones, installs, builds, and suite runs were confined to a disposable `/tmp/presence-phase0.*` directory. No project code was created before this document.

| Project    | What ran                              | Result                                                                                                                                                                                                                                          |
| ---------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| humanspeak | `pnpm test:only` with `NODE_ENV=test` | **846/846 assertions passed** across 74 unit files.                                                                                                                                                                                             |
| humanspeak | `pnpm check`                          | **0 errors, 39 warnings in 10 files**. This does not meet the requested “svelte-check clean” gate.                                                                                                                                              |
| humanspeak | build/package/publint                 | Build and package succeeded; publint reported all good.                                                                                                                                                                                         |
| humanspeak | focused Playwright run                | 120 spec files / 419 declared test calls were found. Browser launch was blocked by the host image missing `libglib-2.0.so.0`, so these were source-audited but not independently executed.                                                      |
| motion-v   | unit suite                            | 21/22 files passed, 177 tests passed, one LazyMotion strict-mode test failed, one test skipped. The failure is not in presence/layout.                                                                                                          |
| motion-sv  | install/test attempt                  | Frozen install fails because the lockfile pins older Motion ranges than the manifests. The non-frozen install then hit this host's pnpm build-script policy/browser dependency. Only four source test files exist, none for presence or layout. |
| epavanello | `svelte-check`                        | **3 errors**, including an undefined `createMotionComponentFactory`; there is no test script.                                                                                                                                                   |
| legacy     | type suite                            | 10 type assertions passed, but the suite exits with an unhandled typecheck error because it depends on the unrelated `tsc@2.0.4` package. There is no meaningful current runtime conformance suite.                                             |

This report distinguishes repository tests from independent passes. A scenario is not marked pass merely because a README claims it.

## What #8547 and its linked issues actually establish

[#8547](https://github.com/sveltejs/svelte/issues/8547) says, in its problem statement, that DOM-rendering children can use the DOM tree for order; its missing case is a declarative canvas library made from renderless components. [#5381](https://github.com/sveltejs/svelte/issues/5381) and [#4455](https://github.com/sveltejs/svelte/issues/4455) ask to enumerate or transform slotted children. [#7001](https://github.com/sveltejs/svelte/issues/7001) reports inconsistent parent/child `afterUpdate` ordering in legacy Svelte.

These issues support one narrow fact: a parent component cannot treat an opaque Svelte child snippet as a React element array. They do **not** establish that Svelte cannot retain an outgoing DOM branch, delay destruction, discover real-element order, or run FLIP. The citation in `motion-sv`'s README is stale relative to its own implementation, which now contains an `AnimatePresence` and uses `transition:motionExit|global`.

The more relevant current issues are:

- [#16351 — Allow reactivity in outroing elements](https://github.com/sveltejs/svelte/issues/16351), open in the 6.0 milestone. It confirms that retained outgoing branches are inert in current Svelte.
- [Asynchronous Svelte discussion #15845](https://github.com/sveltejs/svelte/discussions/15845), which states that async rendering changes the ordering contract: `beforeUpdate` and `$effect.pre` no longer necessarily run before control-flow blocks, possibly requiring Svelte 6.
- [#18610](https://github.com/sveltejs/svelte/issues/18610), a recent async-batch `{#each}` retention bug fixed in the audited release. It demonstrates that the retained/offscreen branch machinery is actively changing.

## P1 — retained children

### Verdict: the runtime already retains branches; parents still cannot retain opaque children

The working hypothesis is correct at the runtime level. Svelte's retained object is an **effect subtree plus its inclusive DOM range**, not a React element object:

- `src/internal/client/reactivity/effects.js:436-438` creates branch effects with `BRANCH_EFFECT | EFFECT_PRESERVED`.
- `src/internal/client/reactivity/effects.js:511-563` destroys an effect and removes the inclusive `effect.nodes.start` through `effect.nodes.end` range. The old `nodes_start` / `nodes_end` names in the brief are no longer current.
- `src/internal/client/reactivity/effects.js:599-629` says plainly that a removed block is kept in memory and DOM until its transitions finish and can be resumed if state reverses.
- `src/internal/client/reactivity/effects.js:675-720` resumes the same subtree and reverses its transition managers.
- `src/internal/client/dom/blocks/branches.js:22-62` maintains onscreen, offscreen, and outroing maps/sets. At `:76-163`, committing the same key resumes the existing onscreen effect; other branches are paused and destroyed only after transition completion.
- `{#if}` and `{#key}` are thin clients of that manager at `src/internal/client/dom/blocks/if.js:21-71` and `src/internal/client/dom/blocks/key.js:16-39`.
- Dynamic component replacement also uses it at `src/internal/client/dom/blocks/svelte-component.js:24-60`.
- Keyed `{#each}` has its own group coordinator at `src/internal/client/dom/blocks/each.js:66-166`. Reconciliation resumes inert keyed effects at `:432-657`; each item is a branch effect at `:691-701`, and its full DOM range moves at `:709-729`.

Therefore basic Motion presence does not require an `AnimatePresence` parent to hold a previous snippet. If every exiting `motion.<tag>` registers a Svelte outro, Svelte itself retains the live component/effect branch containing that tag.

What remains genuinely unavailable is **parent-owned arbitrary child diffing**. `AnimatePresence` cannot inspect an opaque `children` snippet, recover prior invocations, decide that incoming children must not render, or manufacture a keyed render list. There are only three honest choices:

1. Let motion elements self-register and use Svelte transitions. This supports normal exits but not true drop-in wait semantics.
2. Give `AnimatePresence` ownership explicitly, for example `present` plus a named `child` snippet. Humanspeak proves this can retain the real subtree and implement true wait, but it is a Svelte-native API rather than a mechanical React port.
3. Rewrite caller control flow in a compiler transform or expose a new framework primitive. Both are much larger commitments.

P1 should be removed from the list of blockers for scenarios 1, 3–7, and most of 9. It remains the blocker for **drop-in** scenario 2 and for generic child enumeration.

## P2 — deferrable unmount

### Verdict: finite Motion exits are supported; arbitrary completion is not

The supported path is real:

- The compiled transition manager attaches to the current effect at `src/internal/client/dom/elements/transitions.js:182-299`.
- `pause_effect` recursively collects applicable local/global transition managers and waits for all callbacks before destruction at `src/internal/client/reactivity/effects.js:609-629` and `:636-672`.
- Transition options are cached during reversal to avoid a jump at `src/internal/client/dom/elements/transitions.js:220-227`.
- Svelte's animation facade treats no `duration`/`delay` as immediate and otherwise constructs the WAAPI timeline at `src/internal/client/dom/elements/transitions.js:338-471`.

`motion-sv` demonstrates the intended bridge. It installs `transition:motionExit|global` on native motion elements at [`motion.svelte:380-395`](https://github.com/hanielu/motion-svelte/blob/4ce53ba165f4976acda27b8162372645a9b9bc54/packages/motion-sv/src/lib/components/motion/motion.svelte#L380-L395), and computes the maximum finite hold using `spring()` plus `calcGeneratorDuration()` at [`transition.svelte.ts:83-170`](https://github.com/hanielu/motion-svelte/blob/4ce53ba165f4976acda27b8162372645a9b9bc54/packages/motion-sv/src/lib/animation/transition.svelte.ts#L83-L170). The Motion animation itself remains externally driven; Svelte's transition duration is the branch hold.

This covers ordinary tween/keyframe/spring/inertia exits if the binding computes the same effective delays, repetitions, per-value transitions, orchestration, and settling tolerance as Motion. It does not cover these cases without more design:

- an exit controlled by an arbitrary promise or a manual `safeToRemove()` call;
- an infinite repeat, which must be rejected or normalized for exit;
- an incorrectly estimated spring, where underestimation tears down live DOM and overestimation leaves an inert branch behind;
- a component rendered through `motion.create(Component)` when the component does not forward an attachment/ref to exactly one real root. Svelte transition directives attach to elements, not component invocations;
- reactive exit content. Current Svelte pauses reactivity and marks the subtree inert during outro; #16351 exists for this reason.

A public promise-backed outro completion would close the first three cleanly, but it is not necessary to ship finite Motion-owned exits. Do not expose `pause_effect` merely to avoid calculating a duration.

## P3 — pre-mutation measurement

### Verdict: confirmed, and continuous caching is not equivalent to Motion's renderer contract

`$effect.pre` compiles to a dependency-tracked render effect at `src/internal/client/reactivity/effects.js:243-251`; normal reaction dependency collection is in `src/internal/client/runtime.js:226-290`. It only reruns when a value it read is invalidated. A layout node cannot subscribe to “some state anywhere will reflow me.”

Svelte's own keyed `animate:` directive has privileged knowledge of the reconciliation transaction. It measures existing items before moves at `src/internal/client/dom/blocks/each.js:466-479`, reconciles/moves/pauses at `:481-647`, and applies animations in a microtask at `:650-657`. That hook is scoped to keyed each blocks and is not a general projection lifecycle.

The async scheduler contains an attractive insertion point:

- `src/internal/client/reactivity/batch.js:99-215` stores current/previous values, roots, and private commit callbacks.
- Branch append/removal callbacks execute before queued effects at `:383-390`.
- `Batch.oncommit` exists at `:845-848`; `Batch.ensure` is at `:859-872`.
- `flushSync` drains batches at `:1013-1040`.

`Batch.oncommit` is **not itself the missing public hook**. During traversal, default/non-async mode can execute dirty render effects immediately at `src/internal/client/reactivity/batch.js:450-457`, before the callbacks at `:383-390`. Async mode instead collects those render effects and flushes them after commit callbacks. Exporting today's `oncommit` would therefore give mode-dependent measurement timing. A correct upstream callback must sit before mutation-producing traversal (with a paired post-mutation phase), not merely expose the existing branch-commit set.

But `Batch` and `current_batch` are not exported. `src/internal/client/index.js:109` exports only `eager` and `flushSync as flush` from the batch module; the effects export list at `:115-127` omits pause/resume/destroy. The package export map exposes only the aggregate `./internal/client` entry at `package.json:53-64`, so a deep source subpath is not a supported resolution path. A runtime import probe against the installed package returned `false` for all five names and `true` only for `flush`.

Current Motion also disproves the strong form of the proposed escape hatch. In installed `motion-dom@13.1.1`:

- `dist/es/projection/node/create-projection-node.mjs:396-447` makes `willUpdate()` mark the node dirty and capture its snapshot.
- `:448-523` performs transform reset, post-update layout reads, notifications, and `didUpdate()` scheduling.
- `:1608-1618` explicitly notes that when a renderer does not call `willUpdate()`, there is no snapshot; only animation-blocked drag nodes get a previous-layout fallback.
- `dist/es/frameloop/batcher.mjs:19-42` supplies the global read/update/render phase ordering, but it does not create pre-mutation snapshots on its own.

Motion Vue wires exactly that renderer contract: Vue `onBeforeUpdate` calls `state.beforeUpdate()` and `onUpdated` calls `state.update()` at [`use-motion-state.ts:132-157`](https://github.com/motiondivision/motion-vue/blob/d238fd75b50ebff82a99805a7e734d8a533dbdad/packages/motion/src/components/motion/use-motion-state.ts#L132-L157); its layout feature calls `projection.willUpdate()` at [`layout.ts:83-110`](https://github.com/motiondivision/motion-vue/blob/d238fd75b50ebff82a99805a7e734d8a533dbdad/packages/motion/src/features/layout/layout.ts#L83-L110).

### Evaluation of observer/rAF caching

A cached last-painted rect is semantically useful: if several mutations occur between paints, animating from the last painted geometry is often more correct than animating from an intermediate synchronous state. MutationObserver can then trigger a post-mutation read without a framework hook. This should be retained as a fallback for external DOM changes and `popLayout` position capture.

It is not a complete projection strategy:

- Measuring every active node every rAF forces ongoing layout work while the tree is idle and directly conflicts with the 120 Hz budget.
- ResizeObserver catches size, not pure position changes.
- MutationObserver reports mutations, not their geometric effects. It misses stylesheet/media-query/font changes that do not mutate an observed node, and broad observation creates callback storms.
- A cached rect may contain an in-flight transform; correct projection needs transform reset, scroll snapshots, and parent/child dirty propagation.
- A post-mutation observer cannot reliably restore a before snapshot if the node mounted and unmounted in one batch.
- Browser callbacks and Svelte async batches can interleave; “latest cached” is not a transactional guarantee.

Humanspeak's current implementation is a serious but heuristic version of this fallback, not a continuously cached projection tree. It combines `$effect.pre` reads of its own props at [`_MotionContainer.svelte:2216-2350`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/html/_MotionContainer.svelte#L2216-L2350) with shared Resize/Mutation observers. The observer implementation is bounded to four ancestors and documents its former 1,000-row observer explosion at [`layout.ts:551-608`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/utils/layout.ts#L551-L608) and [`layout.ts:688-840`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/utils/layout.ts#L688-L840). It covers common class/style/sibling changes, not the universal scenario 10 contract.

The correct architecture is therefore:

1. Motion's single phased scheduler remains the only animation frame loop.
2. A future public Svelte before/after commit hook supplies transactional `willUpdate`/`didUpdate` for Svelte-owned changes.
3. A bounded invalidation/observer layer covers external DOM changes.
4. Continuous per-frame box reads are opt-in only for active drag/pop-layout cases, never the idle projection default.

## Wrapping, patching, ordering, and scenarios 1–9

### Orthogonality verdict

The main claim is correct: attachment syntax and framework capability are independent. A patched runtime does not teach a bare `<div>` what `animate`, `layout`, or `exit` mean. Wrapper components remain the correct ergonomics. A preprocessor that only rewrites `<motion.div>`-like syntax adds no capability.

One qualification: a compiler transform allowed to rewrite `{#if}` / `{#each}` ownership could implement retained child lists or true wait. That is more than syntax sugar and is rejected because it becomes a version-sensitive alternate Svelte compiler pipeline.

### Is DOM ordering sufficient?

`Node.compareDocumentPosition` is sufficient while every registered child has one connected, real DOM root in the same document. That is the case #8547 explicitly excludes from its problem.

It is not sufficient after disconnection or for:

- multi-root or zero-root components;
- portals and different documents/shadow trees;
- `display: contents` registries whose logical child is not the ordering node;
- outgoing nodes moved into a detached fragment;
- a same-update removal where order is queried only from `onDestroy`.

The presence registry must capture a stable sibling rank/anchors while nodes are connected, use `compareDocumentPosition` only to refresh that rank, and retain it through exit. No Svelte patch is needed for real-root motion elements.

### Transition-directive coverage

|   # | Scenario                                  | Public `transition:` path verdict                                                                                                                                                                                     |
| --: | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | sync exit                                 | **Yes.** The containing branch stays live until the registered outro ends.                                                                                                                                            |
|   2 | true wait                                 | **No for drop-in caller-owned control flow.** The incoming branch mounts in the same commit. **Yes** if `AnimatePresence` owns `present` + `child`. Hiding an already mounted incoming node is only an approximation. |
|   3 | popLayout                                 | **Yes with a pre-pop position snapshot.** The exiting real node can be absolutely positioned while Svelte retains it; siblings then reflow immediately.                                                               |
|   4 | keyed each removal                        | **Yes for retention and re-entry.** Neighbour FLIP still depends on P3 or a reconciliation-specific snapshot.                                                                                                         |
|   5 | interrupted exit                          | **Yes at the Svelte level.** Same-key branches resume the same effect and transition managers reverse. The Motion binding must cancel/re-target its own exit animation and preserve velocity.                         |
|   6 | nested presence                           | **Mostly.** Svelte recursively waits for applicable transitions. Library-level exit counters and `onExitComplete` must survive parent teardown and settle exactly once.                                               |
|   7 | spring exit                               | **Yes for finite Motion springs** via the generator's calculated settling time. Not a general unknown-duration/manual completion solution.                                                                            |
|   8 | component whose root is another component | **No generically.** A directive cannot attach to a component invocation. Require a forwarded attachment/root ref, an explicit host wrapper valid for that namespace, or declare the component non-motion-capable.     |
|   9 | SvelteKit route teardown                  | **Mechanically reachable, not yet conformant.** A `                                                                                                                                                                   | global`transition below the route branch participates when the dynamic route component is replaced, because dynamic component blocks use`BranchManager`. Neither active Svelte port has a route teardown test, and AP accounting/projection lifetime across the persistent layout is unproved. |

This is a product decision, not a reason to fork by reflex. The proposed production profile can accept an owned-child API for exact wait, require attachment forwarding for custom components, and delegate route pixels to View Transitions. Under that profile, P1/P2 do not justify a fork.

## Prior-art audit

### humanspeak/svelte-motion v0.9.4

The README contradiction in the brief no longer exists: its current parity table says both `AnimatePresence` and shared layout are supported, and the body documents `layoutId`/`LayoutGroup`.

Presence has two different semantics, which the documentation now discloses at [`AnimatePresence.svelte:12-29`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/components/AnimatePresence.svelte#L12-L29):

- Default `children`: on unmount, clone the element and animate the styled ghost.
- Named `child` plus `present`: the AP owns the conditional and keeps the real DOM subtree mounted.

The owned path has a careful four-phase state machine, stale completion invalidation, re-entry cancellation, and outer teardown settlement at [`PresenceChild.svelte:44-213`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/components/PresenceChild.svelte#L44-L213). This is valid Svelte-native prior art for true wait.

The default path is not retained component presence. It calls `cloneNode(true)`, freezes computed styles, inserts placeholders, and animates the clone at [`presence.ts:807-1134`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/utils/presence.ts#L807-L1134). It explicitly refuses canvas, iframe, video, and audio because their state cannot be cloned at [`presence.ts:108-122`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/utils/presence.ts#L108-L122). Focus, selection, event listeners, component local state, and arbitrary imperative state are likewise not retained. Re-adding the same key mounts a new real subtree while the old clone can still be visible, so canonical scenario 5 does not pass on this default path.

Layout and `layoutId` are implemented and extensively tested for common cases. The root problem is invalidation, not absence: `$effect.pre` observes local motion props, while a bounded observer graph tries to infer unrelated changes after mutation. This is valuable code to reuse or improve, but it cannot be certified as the universal P3 solution.

The package also exposes `animateView`, a thin Motion View Transitions wrapper that calls `flushSync` around Svelte state changes. Its own source says unsupported browsers swap instantly at [`animateView.ts:41-44`](https://github.com/humanspeak/svelte-motion/blob/e825f54604ca4d598caca48cfc8b655f475194ac/src/lib/utils/animateView.ts#L41-L44), so it does not meet scenario 21 without a SvelteKit fallback coordinator.

**Verdict:** contribution target, not a drop-in acceptance. First try to land exact presence ownership, route integration, universal layout invalidation, types, and performance gates here.

### motion-sv v0.1.13

This is the cleanest current Motion binding core and the strongest proof that the sanctioned transition path works. The README still says Svelte has no AnimatePresence equivalent and cites #8547, but the source now ships an AP.

Its limitations are also unusually explicit:

- Wait mode mounts entering content with `display: none` and pauses its animation at [`animate-presence.svelte:39-48`](https://github.com/hanielu/motion-svelte/blob/4ce53ba165f4976acda27b8162372645a9b9bc54/packages/motion-sv/src/lib/components/animate-presence/animate-presence.svelte#L39-L48).
- Layout snapshots are manual because Svelte lacks a hook at [`layout-motion.svelte:57-95`](https://github.com/hanielu/motion-svelte/blob/4ce53ba165f4976acda27b8162372645a9b9bc54/packages/motion-sv/src/lib/components/motion/layout-motion.svelte#L57-L95). `update.with(fn)` relies on Svelte not committing the state change synchronously inside `fn`; `flushSync` or future scheduling changes can violate that assumption.
- PopLayout continuously reads offsets for every tracked node each rAF at [`use-pop-layout.ts:8-82`](https://github.com/hanielu/motion-svelte/blob/4ce53ba165f4976acda27b8162372645a9b9bc54/packages/motion-sv/src/lib/components/animate-presence/use-pop-layout.ts#L8-L82). That is not acceptable as the whole projection strategy.
- Native tags receive the Svelte transition, but the custom-component branch at `motion.svelte:393-395` does not.
- There are no presence or layout tests in the repository.

**Verdict:** reuse the binding/visual-state ideas and transition bridge; do not adopt its layout contract or README diagnosis.

### motion-v v2.4.0

Motion Vue is the best renderer reference:

- Wait uses Vue `Transition` with `mode="out-in"`; other modes use `TransitionGroup` at [`AnimatePresence.vue:19-42`](https://github.com/motiondivision/motion-vue/blob/d238fd75b50ebff82a99805a7e734d8a533dbdad/packages/motion/src/components/animate-presence/AnimatePresence.vue#L19-L42).
- Leave discovers scoped live Motion states and calls Vue's `done()` only after their actual exit promises finish at [`use-presence-container.ts:43-90`](https://github.com/motiondivision/motion-vue/blob/d238fd75b50ebff82a99805a7e734d8a533dbdad/packages/motion/src/components/animate-presence/use-presence-container.ts#L43-L90).
- Exit sessions abort on re-entry and retain the live DOM until completion at [`exit-session.ts:85-127`](https://github.com/motiondivision/motion-vue/blob/d238fd75b50ebff82a99805a7e734d8a533dbdad/packages/motion/src/components/animate-presence/exit-session.ts#L85-L127).
- Layout uses Vue's renderer lifecycle as described under P3.

It is transferable at the Motion state/feature boundary, not at the child-lifecycle boundary. Vue's primitives are exactly what Svelte lacks publicly.

### epavanello/motion-svelte

This repository does exist; it is commit-pinned above and describes itself as experimental. It is a single `Motion` component plus an action. Exit is an `out:` directive with `transition.duration ?? 0.3`, so spring settling and orchestration are not coordinated. It has no AP, projection, layoutId, route integration, reduced-motion config, or tests. Current `svelte-check` fails with three errors. Its SSR initial-style helper is instructive only.

### micha-lmxt/svelte-motion

This historical port directly exposes the child list as a `list`/`show` prop and diffs those data objects, which sidesteps opaque slots rather than solving them. Its layout measurement uses legacy `beforeUpdate`/`afterUpdate`. That was reasonable Svelte 3/4 prior art, but async Svelte explicitly weakens the before-control-flow ordering, the code tracks Framer Motion 4-era internals, and its current suite is only a broken type-only run. It is not a production base.

## Prior-art × canonical scenario matrix

Legend: **P** = implemented with matching source/test evidence; **△** = partial or alternate API; **F** = absent or fails the exact requirement; **U** = mechanism is plausible but no conforming evidence; **L** = historical/legacy-only and therefore a production fail; **—** = not applicable to the Vue reference. For definition-of-done purposes, △, U, and L are not passes.

|   # | Canonical scenario                          |                          humanspeak 0.9.4 |                        motion-sv 0.1.13 |      epavanello |           legacy |   motion-v reference |
| --: | ------------------------------------------- | ----------------------------------------: | --------------------------------------: | --------------: | ---------------: | -------------------: |
|   1 | sync exit                                   |                                         P |                                       P |               F |                L |                    P |
|   2 | true wait                                   |                  △ owned API P; default F |                      F (mounted hidden) |               F |                L |                    P |
|   3 | popLayout                                   |                                         P |                                       △ |               F |                F |                    P |
|   4 | keyed each removal + neighbour layout       |                            P common cases |                                       U |               F |                L |                    P |
|   5 | interrupted exit, same key, no double mount |                 △ owned API; clone path F |                                       U |               F |                L |                    P |
|   6 | nested AP, parent removed mid-child exit    |                                         U |                                       U |               F |                L |                    P |
|   7 | spring exit without declared duration       | P via actual Motion completion/owned path |                        △ estimated hold | F fixed default |                L |     P actual promise |
|   8 | component root is another component         |         F no generic custom component API | F transition absent on component branch |               F |                F |                    P |
|   9 | exit during SvelteKit navigation            |                     U clone fallback only |           U global transition mechanism |   F local outro |                F |                    — |
|  10 | unrelated-state FLIP, no dependency/update  |                      △ bounded heuristics |                        F manual trigger |               F | L sync-only hook |      P Vue lifecycle |
|  11 | sibling shared `layoutId`                   |                                         P |               △ manual-trigger contract |               F |                L |                    P |
|  12 | cross-route `layoutId`                      |                      F no Kit coordinator |               U live mechanism unproved |               F |                F |                    — |
|  13 | LayoutGroup keyed reorder                   |                                         P |                 △ manual/presence paths |               F |                L |                    P |
|  14 | layoutScroll                                |                                         P |                                       U |               F |                F |                    P |
|  15 | nested layout + text/scale correction       |                 △ partial tests/fallbacks |              △ Motion core, trigger gap |               F |                L |                    P |
|  16 | interrupted layout change                   |           △ Motion core, invalidation gap |                        △ manual trigger |               F |                L |                    P |
|  17 | route cross-fade, no flash/jump             |      △ manual VT possible, no Kit package |                                       F |               F |                F |                    — |
|  18 | route shared element                        |       △ `animateView` building block only |                                     F/U |               F |                F |                    — |
|  19 | interrupted navigation                      |        △ in-page VT interrupt option only |                                       F |               F |                F |                    — |
|  20 | back/forward + scroll restoration           |                                         F |                                       F |               F |                F |                    — |
|  21 | no-VT graceful animated fallback            |                   F explicit instant swap |                                       F |               F |                F |                    — |
|  22 | SSR/hydration/initial false                 |                        P for covered APIs |                                       U |  F check errors |                L |                    — |
|  23 | async `<svelte:boundary>` pending           |                                         U |                                       U |               F |                F |                    — |
|  24 | HMR mid-animation cleanup                   |                                         U |                                       U |               F |                F |                    U |
|  25 | clean checks + generic-preserving types     |                             F 39 warnings |               F public `any`/lock drift |      F 3 errors |    F suite error |                    — |
|  26 | global reduced motion                       |                                         P |                                       U |               F |                L |                    P |
|  27 | all performance gates                       |                   F no stated trace gates |         F continuous pop reads/no gates |               F |                F | F no requested gates |

Root causes, rather than bug labels:

- Scenarios 2 and default-path 5 fail from **control-flow ownership / opaque snippets (P1)**.
- Scenarios 7–9 custom/manual variants fail from **finite transition configuration and root attachment (P2)**.
- Scenarios 4 and 10–16 fail or degrade from **missing transactional pre-mutation measurement (P3)**.
- Scenarios 9, 12, and 17–21 fail because no port owns a **SvelteKit navigation transaction**.
- Humanspeak's clone-path failures are a **live-state retention** mismatch, not an animation bug.
- Scenario 27 fails because none of the projects treats traces and budgets as build gates.

## Page transitions recommendation

### Choose View Transitions for routes, Motion projection in-page

SvelteKit's current API is designed for this. Exact `@sveltejs/kit@2.70.3` source says `onNavigate` may return a promise to delay navigation and may return a callback that runs once the DOM updates at `src/runtime/client/client.js:2278-2291`. Route commit happens at `:1906-1986`; scroll restoration is applied before completion at `:1999-2015`; after-navigation callbacks run at `:2037-2048`. For popstate navigations, the target scroll is already exposed in `onNavigate` according to `src/exports/public.d.ts:1234-1245`.

The browser View Transitions algorithm captures the old snapshot, runs the DOM update, captures the new view, and animates old/new pseudo-elements. That is exactly the route teardown problem. The browser requires each rendered `view-transition-name` to be unique; duplicate names cause the transition to be skipped. See MDN's [View Transition API guide](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API/Using) and [`skipTransition()`](https://developer.mozilla.org/en-US/docs/Web/API/ViewTransition/skipTransition).

Required coordinator behavior:

1. Install one coordinator in the persistent root layout with `onNavigate`.
2. For supported browsers, start one document transition. Resolve SvelteKit's navigation gate inside the update callback and await `navigation.complete`, so the new snapshot includes Kit's restored scroll position.
3. Derive direction/type from `navigation.type` and `delta`; back/forward is not treated as a new forward navigation.
4. On a second navigation, increment a generation token, call `skipTransition()` on the active transition, resolve any outstanding navigation gate, and start the new transaction. Never queue user navigation behind a cosmetic animation.
5. Generate unique, CSS-safe `view-transition-name` values from an opted-in route `layoutId`. During the transaction, suspend Motion layout projection for those elements. Motion and VT never transform the same pixels concurrently.
6. On `finished`, clean every temporary name/class even if `ready` or the navigation promise rejects.
7. On SSR/hydration, do nothing: the initial document renders at opacity 1 with no enter transition. Respect reduced motion before starting snapshots.
8. On unsupported browsers, animate the persistent route shell opacity to zero, permit the route commit, let Kit restore scroll/focus, then animate the new shell from zero to one. This is a compositor-only fade-through, so content never visibly jumps. Shared elements degrade to the page fade; they do not morph.

Why not Motion-only cross-route by default:

- It couples route correctness to retained, inert live effects and projection registry lifetime across the persistent layout.
- Every old shared node needs a hold even when it has no visual exit.
- Double navigation and aborted async route batches become library-owned DOM/effect reconciliation problems.
- It duplicates a browser facility that is compositor-driven and intentionally survives DOM replacement.
- Its no-JS/unsupported fallback story is worse.

A Motion-only route experiment remains useful as a conformance spike, because global Svelte transitions may keep the old route branch live long enough for a persistent LayoutGroup to see both layoutId nodes. It is not the production recommendation unless product requirements demand interactive live outgoing DOM during route animation.

### Product boundary that needs sign-off

The recommended contract is:

- route-level crossfade/shared morph: View Transitions;
- in-page presence/layout/drag: Motion projection;
- no-VT browser: clean whole-page fade-through, no shared morph;
- no element is simultaneously owned by both systems.

If “shared element persists across a route change” means a morph must also occur in a browser without View Transitions, that is a different requirement and reopens Track B or a live-DOM route outlet design.

## Track decision

### A — reject as written; adopt A′

Do not import raw effect functions. They are not exported from `svelte/internal/client`, and the async branch/commit implementation is moving quickly. Runtime capability probes cannot make an absent export safe.

A′ uses only supported APIs:

- generated `motion.<tag>` components and attachments;
- a Svelte transition on the actual rendered element for finite exit holds;
- context-based presence/variant/layout registries;
- an owned `present` + snippet API for exact wait/manual completion;
- Motion's visual element, values, generators, and projection scheduler;
- bounded observers only as P3 fallback;
- View Transitions for routes.

Under A′, `packages/svelte-compat` should initially be a **capabilities/version policy module**, not an internals importer. If no private API is consumed, an unsupported minor should not be rejected merely by version; probe the required behavior. If a later patch is authorized, only then does this package become the patch adapter.

### B — hold in reserve

A patch is justified only if a signed-off production requirement still demands one of:

- drop-in true wait around caller-owned `{#if}`/`{#each}` without changing API shape;
- arbitrary promise/manual-completion branch retention without an owned wrapper;
- generic custom-component roots without attachment forwarding or a host element;
- live-DOM shared projection across routes in no-VT browsers.

Even then, patch a minimal public primitive and upstream the same design. Do not publish `@alrein/svelte` as the default dependency: SvelteKit peer resolution, duplicate Svelte copies, security updates, and every consumer's patch alignment make that a last resort.

### C — reject

A tag transform only changes spelling. A control-flow transform can gain capability but must reproduce keyed block semantics, async boundaries/forks, SSR hydration markers, HMR anchors, source maps, diagnostics, and Svelte 6 changes. That is a worse fork with a less visible failure mode.

### D — start in parallel

The first upstream proposal should be renderer-neutral and small:

1. A public, batch-scoped `beforeDOMCommit` / `afterDOMCommit` lifecycle registered at a component/root scope.
2. Exactly once per committed batch, including `flushSync`, async batches, forks that commit, and nested updates.
3. No callback for discarded forks.
4. Before callback runs after state invalidation but before branch append/remove and DOM render effects; after callback runs after DOM mutation but before paint.
5. Clear ordering and teardown behavior; no access to effects, DOM ranges, or private batch objects.

That primitive serves Motion, focus/selection preservation, editors, and measurement libraries. It is a better successor to the concerns behind #7001 than exposing `Batch.oncommit` directly.

A second, separable proposal may let a transition provide a `finished` promise or completion controller instead of a declared duration. It should preserve reversal and nested outro aggregation. P1-style child enumeration is not necessary for the recommended wrapper API and should not be bundled into either RFC.

### Svelte 6 timing risk

The risk is higher than “an internal name may move.” Async Svelte changes control-flow commit ordering, adds offscreen branches and forks, and explicitly changes `$effect.pre` semantics. The exact release already contains `Batch`, offscreen branch maps, and recent #18610 fixes; HEAD changed pause flags again four days after the npm release. Meanwhile the 6.0 milestone has no date.

Consequences:

- do not build months of code on private effects now;
- pin exact Svelte minors in conformance CI even for supported-API behavior;
- test async mode and `<svelte:boundary>` from the first projection/presence primitive, not at integration week;
- design the upstream hook around committed batches/forks, not the legacy component update lifecycle;
- expect the Svelte 5 observer fallback to have a shelf life and keep it behind one adapter.

## Performance contract corrections

The qualitative contract is right; two literal requirements need adjustment before Phase 1.

“Zero dropped frames in every CI run” is not a deterministic build assertion on shared runners. OS scheduling, tracing overhead, display cadence, thermal state, and browser background work can drop a frame without library fault. The enforceable version is:

- zero forced layout events attributable to the library's write/render phase;
- zero library long tasks over 50 ms;
- reference-device trace budgets for p95/p99 frame interval and dropped-frame ratio, with zero dropped frames as the acceptance target on controlled hardware;
- regression thresholds against a checked-in baseline on stable CI hardware, not a universal Boolean on arbitrary runners.

Similarly, a 120 Hz target leaves 8.33 ms for the whole app, not the library. A provisional library budget should reserve no more than 2 ms for projection read + compute + write at the supported active-node ceiling; the ceiling must be established by Phase 1 benchmarks on named laptop and Android hardware. It should not be invented from desktop CI.

Additional gates implied by this investigation:

- any `getBoundingClientRect`, offset, computed-style, or scroll read after the first Motion write phase is a failure;
- no idle rAF loop solely to cache layout boxes;
- observer count and callback fan-out are measured separately from node count;
- an active-node ceiling, not total registered nodes, controls measurement;
- over ceiling, skip low-priority layout animation for that transaction and commit final geometry; never degrade into width/height animation;
- interruption traces assert continuity of value and velocity, not merely final position;
- View Transition traces are separate from Motion projection traces because the browser owns their compositor work;
- `will-change` is checked after every completion, cancellation, HMR disposal, and navigation abort;
- bundle gates import each entry point in isolation. A generated barrel passing tree-shaking in one bundler is not sufficient.

## Kill criteria

These criteria apply before a greenfield Phase 2 implementation.

### Kill greenfield and contribute to humanspeak if all are true

Run the canonical tests against a branch of `@humanspeak/svelte-motion`. Contribute there instead of creating Project Presence when:

1. Maintainers accept an explicit real-node/owned-presence API and clearly label or deprecate clone semantics for cases requiring live state.
2. Scenarios 1, 3, 4, 7, 11, 13, 14, 22, and 26 pass without architectural replacement.
3. Scenarios 5 and 6 pass on the owned path with the same DOM/component instance.
4. The projection adapter can be isolated behind a future precommit hook, rather than baking observer logic throughout every generated tag.
5. Public types can reach zero `any` and zero `svelte-check` diagnostics without a rewrite.
6. The package can expose separate entry points so basic `motion.div` does not include drag, scroll, View Transitions, or every generated element.
7. Maintainers accept the canonical performance and Svelte-minor matrix as CI gates.

Most of the functional preconditions appear close already. This kill path is more likely than not.

Abandon contribution and proceed with a narrower new binding only if maintainers require clone presence as the canonical default, reject the lifecycle/performance gates, or the current monolithic component cannot meet bundle/type budgets without a breaking rewrite.

### Accept manual `layout.update()` and stop pursuing automatic P3 only if all are true

This is an explicit scope reduction and conflicts with current scenario 10; it requires product-owner sign-off. Accept it when:

1. Upstream rejects or indefinitely defers a commit lifecycle, and no supported Svelte 6 primitive replaces it.
2. The bounded observer fallback fails a randomized scenario-10 mutation suite or exceeds the reference-device read budget at the required active-node count.
3. Hubris ERP, Casa Hub, and client sites can enumerate all layout-changing transactions behind application commands/stores/router actions; third-party and arbitrary external DOM changes do not need automatic animation.
4. `layout.update(fn)` can wrap those transactions mechanically and tests can fail when a layout mutation occurs outside a transaction.
5. The product owner accepts that copied Framer Motion examples containing unrelated-state layout changes are not mechanically portable.

Do not keep an observer implementation that “usually works” after this kill criterion fires. Either the automatic contract is demonstrably met or the API becomes explicitly transactional.

### Do not fork Svelte when the only remaining gaps are these

- drop-in wait can be replaced by owned `present` + `child`;
- component roots can forward an attachment/ref;
- route shared elements can use View Transitions;
- no-VT browsers may use a clean page fade without shared morphs.

Those are product/API choices, not framework defects.

## Phase 1 implications, if authorized

The requested release surface should remain intact, but the primitive package descriptions need revision:

- `packages/presence`: element self-registration, stable DOM-order capture, finite Svelte outro bridge, owned `PresenceChild`, nested accounting, and interruption. Do not promise generic React-style child retention around arbitrary snippets.
- `packages/projection`: Motion projection adapter, one phased scheduler, commit-hook interface, and bounded observer fallback. No always-on whole-tree box cache.
- `packages/svelte-compat`: supported capability probes and one commit-lifecycle adapter. No deep imports in the default build.
- `packages/motion`: prefer porting/reusing the best binding layer rather than rewriting animation engines; exact custom-component root contract must be specified.
- `packages/transitions`: persistent SvelteKit coordinator with generation-based interruption, scroll-aware VT completion, unique naming, reduced motion, and opacity fallback.

Specs must make three product choices explicit before implementation:

1. Is a Svelte-native `present` + named snippet acceptable for **true** wait, while normal slotted control flow offers sync/pop and only approximate wait?
2. Must `motion.create(Component)` work without the component forwarding a root attachment/ref?
3. In browsers without View Transitions, is a clean page fade sufficient, or is a cross-route shared-element morph mandatory?

The recommended answers are **yes**, **no**, and **clean fade is sufficient**. With those answers, the project can stay on supported Svelte APIs while D proceeds and B remains unused.

## Phase 0 stop condition

Investigation is complete. The evidence does not support starting the originally proposed private-internals Track A, a Svelte fork, or a compiler transform. The next authorized action should be Phase 1 specification plus a contribution/conformance branch against humanspeak, after the three product choices above are confirmed.
