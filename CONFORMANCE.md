# Phase 2 conformance record

Status: C0 active  
Recorded: 2026-08-29 UTC  
Subject: `@humanspeak/svelte-motion@0.10.0` (`8edc3c8cbe9169bcb81ea7a5e8457fe9073c8e2e`)

## Scope and workspace

The user explicitly authorized scaffolding after Phase 1, overriding the deferred-scaffold condition in `ARCHITECTURE.md` section 12.1. The private harness was created with the Svelte CLI library template and pnpm. It is not evidence that the contribution path has terminated and is not a publishable replacement binding.

The clean contribution worktree is `/workspace/wt/presence-humanspeak-v010` on branch `agent/presence-humanspeak-v010`, based on tag `v0.10.0`. The vendored Phase 0 prior-art checkout remains unchanged at `v0.9.4`; only its Git tag refs and external worktree were added.

## C0 results

| Gate                                        | Published v0.10.0                                  | Contribution worktree                      | Evidence                                                                                                            |
| ------------------------------------------- | -------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 27-scenario manifest                        | pass                                               | shared harness                             | 27 ordered, unique ids with owner, spec, release, test type, mechanism, fallback, and blocker                       |
| Scenario 25 public declaration completeness | fail                                               | pass                                       | published `dist/index.d.ts` exports `./reorder`, but `dist/reorder.d.ts` is absent; patched packaging emits it      |
| Scenario 25 explicit public `any`           | blocked by missing declaration                     | pass for the reachable public export graph | TypeScript AST traversal starts at `dist/index.d.ts` and follows relative declaration edges                         |
| Reorder regression suite                    | not rerun                                          | pass                                       | 47 deterministic tests across six files                                                                             |
| Package generation and `publint`            | published artifact is incomplete despite `publint` | pass                                       | `pnpm package` emits `dist/reorder.d.ts`; the new package gate checks existence and explicit `any` before `publint` |
| Upstream `svelte-check`                     | Phase 0: 0 errors, 39 warnings                     | 0 errors, 39 warnings                      | no new diagnostic; the warnings remain a separate scenario 25 failure                                               |
| Scenario 1 native live-node exit            | fail: clone replaces the exiting instance          | pass                                       | deterministic component test retains the same DOM/component instance through the shared 120 ms exit plan            |
| Scenario 2 caller-owned wait                | fail: approximate path has no ownership diagnostic | pass as an explicit capability boundary    | incoming content still mounts immediately; development emits `PRESENCE_WAIT_REQUIRES_OWNERSHIP`                     |
| Scenario 2 owned wait                       | fail: incoming snippet content is admitted in hold | pass                                       | `present` plus named `child` freezes snippet invocation and component mounting until outgoing settlement            |

The published-package red test reports:

```text
index.d.ts: missing-declaration ./reorder
```

The same test passes with `PRESENCE_SUBJECT_DIST=/workspace/wt/presence-humanspeak-v010/dist`.

## First contribution change

The contribution worktree now:

1. gives `Reorder.Group` and `Reorder.Item` explicit generic component interfaces;
2. annotates the exported namespace so TypeScript does not need to name svelte2tsx's private `$$IsomorphicComponent` helper;
3. checks `dist/reorder.d.ts` for existence and explicit `any` during `pnpm package`;
4. includes a patch changeset.

This is directly contributable and does not require a breaking API. It is not contribution-termination evidence.

## Scenarios 1 and 2: test-first contribution slice

The canonical tests were recorded before changing presence behavior. Against the clean v0.10.0 presence implementation (with only the already-reviewed Reorder declaration work present), the valid baseline run was:

```text
pnpm test:only src/lib/components/presence.canonical.component.spec.ts
Test Files  1 failed (1)
Tests       3 failed | 1 passed (4)
```

The failures demonstrated that scenario 1 substituted a clone for the original node, caller-owned `mode="wait"` emitted no ownership warning, and the owned snippet exposed incoming content during the outgoing hold. The initial teardown assertion passed only because v0.10.0 removed the original immediately; the final suite strengthens the cancellation coverage with same-branch re-entry and late-write checks.

The contribution worktree now uses a native Svelte outro on the actual motion element. A single resolved exit plan supplies Motion's target/transition and Svelte's exact finite hold; Motion remains the animation writer and frame-loop owner. The owned presence child records whether it has a native retained root, freezes its snippet during the outro, and settles through its versioned `safeToRemove`. Generation guards stop Motion controls on completion, cancellation, and owner teardown. No clone is used on the supported exit-bearing path, and no geometry read or private Svelte effect API was added.

Deterministic post-change evidence:

```text
pnpm test:only src/lib/components/presence.canonical.component.spec.ts src/lib/utils/presenceExitPlan.spec.ts
Test Files  2 passed (2)
Tests       8 passed (8)

pnpm test:only src/lib/components/presence.canonical.component.spec.ts src/lib/utils/presenceExitPlan.spec.ts src/lib/utils/presence.spec.ts src/lib/utils/usePresence.spec.ts src/lib/components/animatePresenceKey.component.spec.ts src/lib/html/_MotionContainer.spec.ts
Test Files  6 passed (6)
Tests       91 passed (91)
```

Scenario 1 asserts identity and lifecycle counts at 0 ms and 119 ms, exact removal at 120 ms, same-branch re-entry without remount or late removal, restored animate styles after re-entry, and teardown without late style writes or pending frame callbacks. The shared planner delegates transition selection, defaults, terminal keyframes, and spring duration calculation to `motion-dom`, including delay, repeat, and repeat-delay timing. Live Pages verification exposed that Svelte could cancel an `out:` transition while leaving Motion's terminal exit styles applied; a paired native `in:` bridge now stops the exit generation and retargets the same node to its animate state.

Scenario 2 preserves the capability boundary: caller-owned control flow remains approximate and mounts incoming content immediately, with the exact development diagnostic `PRESENCE_WAIT_REQUIRES_OWNERSHIP`. Only the owned `present` plus named `child` path freezes incoming snippet invocation and component mounting until outgoing settlement. Clone-based double mounting is not classified as wait.

Packaging and compatibility evidence after the slice:

```text
pnpm package
src/lib -> dist
All good!

pnpm check
svelte-check found 0 errors and 39 warnings in 10 files

pnpm test:only <six targeted Reorder spec files>
Test Files  6 passed (6)
Tests       47 passed (47)

PRESENCE_SUBJECT_DIST=/workspace/wt/presence-humanspeak-v010/dist pnpm test:unit:run src/lib/conformance/public-types.spec.ts
Test Files  1 passed (1)
Tests       1 passed (1)
```

The complete upstream test run is not globally green: 74 of 77 files and 851 of 860 tests pass. The remaining failures reproduce in untouched files: the browser-conditioned `componentNames.spec.ts` cannot load Node built-ins, and nine DEV-warning assertions in the arc suites observe production `esm-env` conditions. The scenario 1/2 tests and their relevant regression surface are green; these unrelated failures were not changed in this slice.

The humanspeak contribution path remains viable. The presence behavior and Reorder declaration fix each have a patch changeset, but no commit, push, or upstream PR has been made.

## Infrastructure blocker

The configured preview was retried for both the contribution worktree and the root showcase. `/workspace/previews/preview.env` allocated ports 4011 and 4010 on `hetzner-server.tail.alrein.casa`, but Vite exited before opening either listener with `getaddrinfo ENOTFOUND`. No alternate public or `0.0.0.0` listener was created. The deployed GitHub Pages artifact was instead verified in the mandated shared Chrome: every document, script, and stylesheet returned 200; scenarios 1 and 2 were exercised; and no console error, warning, or browser issue was present.

## Slice boundary

Stop after scenarios 1 and 2. Projection, page transitions, and the remaining canonical scenarios are intentionally outside this contribution slice. Browser-dependent verification remains pending until preview DNS is restored.
