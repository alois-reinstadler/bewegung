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
| Scenario 2 caller-owned wait                | test authored; expected approximate path           | same                                       | browser execution not claimed because preview infrastructure failed before Vite startup                             |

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

## Infrastructure blocker

`/workspace/previews/preview.env` allocates `hetzner-server.tail.alrein.casa:4010`, but the hostname does not resolve in the container. Vite exits with `getaddrinfo ENOTFOUND` before opening a listener; the documented tailnet IP also times out. The mandated shared Chrome is healthy, but cannot load a server that never starts. No alternate public or `0.0.0.0` listener was created. The temporary Chrome tab was closed.

## Next test-first slice

Continue with scenarios 1–9 in this order: live-node finite exit identity, ownership diagnostic for caller-controlled wait, owned wait admission, effective exit-plan timing, same-key re-entry, nested orchestration, connected DOM order, pop-layout, then ownership exclusion with projection. Deterministic clocks and Motion frame controls must precede behavior changes; browser-dependent assertions remain pending until preview DNS is restored.
