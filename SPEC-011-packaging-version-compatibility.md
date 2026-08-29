# SPEC-011 — Packaging, entry points, version compatibility, and contribution delivery

Status: implementation-ready distribution contract  
Applies: C0 and R1–R4  
Canonical coverage: scenarios 22, 25–27 and every feature's bundle/version lane

## Context, goals, and non-goals

The first implementation path is a conformance/contribution branch against `@humanspeak/svelte-motion@0.10.0`. This specification keeps logical package boundaries enforceable whether humanspeak accepts them as internal modules/subpaths or contribution termination later justifies a narrower package. Goals are explicit entry points, peer policy, feature isolation, SSR-safe modules, capability-based Svelte compatibility, reproducible pnpm builds, declaration quality, and a tested migration path. Non-goals are scaffolding in Phase 1, bundling a Svelte fork, deep-runtime aliases, duplicating Motion, or publishing before conformance.

## Distribution and export surface

The preferred humanspeak mapping is one package with explicit subpaths:

| Export               | Required contents                                                       | Explicit exclusions                                        |
| -------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| `.`                  | MotionConfig, LazyMotion, named core components, common values/variants | SvelteKit coordinator, testing, all generated tags eagerly |
| `./motion`           | typed `motion` registry/factory and named tag components                | route/testing code                                         |
| `./presence`         | AnimatePresence, PresenceChild, usePresence APIs                        | projection/drag/Kit implementation                         |
| `./layout`           | LayoutGroup/root/controller and projection lazy feature                 | Kit and presence control flow                              |
| `./values`           | Svelte lifecycle values/hooks/effects                                   | components, projection, gestures, Kit                      |
| `./values/vanilla`   | explicit-lifecycle Motion values/effects                                | Svelte component lifecycle                                 |
| `./gestures`         | gesture props/helpers                                                   | drag/reorder unless imported                               |
| `./drag`             | controls and drag feature                                               | route code                                                 |
| `./reorder`          | generic Reorder components                                              | route code                                                 |
| `./scroll`           | scroll/in-view APIs                                                     | drag/projection implementation                             |
| `./imperative`       | animate/useAnimate/frame/controls                                       | generated tag registry                                     |
| `./sveltekit`        | PageTransitions and route shared attachment                             | base import                                                |
| `./optimized-appear` | optional SSR handoff                                                    | gestures/layout/Kit                                        |
| `./testing`          | conditional development harness                                         | every production bundle                                    |

Generated per-tag components are exported by exact named symbols and pattern subpaths where packaging tools preserve types. The root may re-export common names only when isolated bundle tests prove feature exclusion. `./testing` is unavailable under a production export condition.

If a new binding is justified, equivalent roles may use separate workspace packages (`svelte-compat`, values, presence, projection, binding, transitions), but public import migration aliases follow the same table. The architecture remains distribution-neutral.

## Public TypeScript and internal compatibility surface

The compatibility boundary is internal but normative and contains no deep imports:

```ts
export type SvelteCapabilityName =
	| 'attachments'
	| 'snippets'
	| 'native-outro-retention'
	| 'same-key-outro-reversal'
	| 'async-boundary-forks'
	| 'dom-commit-lifecycle';

export interface SvelteVersionPolicy {
	minimum: '5.56.10';
	maximumExclusive: '6.0.0';
	tested: readonly string[];
}

export interface SvelteCapabilities {
	version: string;
	supported: boolean;
	features: Readonly<Record<SvelteCapabilityName, boolean>>;
	projectionMode:
		'automatic-commit-hook' | 'bounded-observer' | 'explicit-transaction' | 'disabled';
	reasons: readonly string[];
}

export interface DOMCommitLifecycleAdapter {
	readonly mode: SvelteCapabilities['projectionMode'];
	register(scope: Element, callbacks: DOMCommitCallbacks): () => void;
}

export interface DOMCommitCallbacks {
	before(generation: number): void;
	after(generation: number): void;
}

export function detectSvelteCapabilities(): Readonly<SvelteCapabilities>;
export function createDOMCommitLifecycleAdapter(): DOMCommitLifecycleAdapter;
```

On current Svelte the adapter mode is bounded/explicit and `dom-commit-lifecycle` is false. It never attempts a dynamic import of private names. When SPEC-012 ships publicly, a supported adapter is added behind this interface.

The compatibility types/functions above are package-internal unless a maintainer explicitly exposes the already-specified `getMotionRuntimeCapabilities` facade from SPEC-009. Public passthroughs retain upstream declarations exactly:

```ts
export {
	MotionGlobalConfig,
	anticipate,
	backIn,
	backInOut,
	backOut,
	cancelFrame,
	circIn,
	circInOut,
	circOut,
	clamp,
	cubicBezier,
	delay,
	distance,
	distance2D,
	easeIn,
	easeInOut,
	easeOut,
	frame,
	frameData,
	hover,
	inView,
	interpolate,
	mirrorEasing,
	mix,
	pipe,
	press,
	progress,
	resize,
	reverseEasing,
	scroll,
	scrollInfo,
	spring,
	stagger,
	steps,
	transform,
	wrap
} from 'motion';
export { arc } from 'motion-dom';
export type { ArcOptions, MotionPath, PathInterpolator, PathState, Point2D } from 'motion-dom';
```

Locally wrapped overloads in SPEC-005/008 take precedence where Svelte-augmented values require wider but still safe types.

## Svelte usage example

```svelte
<script lang="ts">
	import MotionButton from '@humanspeak/svelte-motion/motion/Button.svelte';
	import { useSpring } from '@humanspeak/svelte-motion/values';
	const scale = useSpring(1);
</script>

<MotionButton style={{ scale }}>Speichern</MotionButton>
```

The exact pattern-subpath spelling is validated against the contribution package generator before R1; if pattern exports cannot preserve the tag type, the named root export `MotionButton` is normative and the pattern is omitted rather than shipped incorrectly.

## Dependency and peer policy

Initial contribution policy:

- `svelte`: peer `>=5.56.10 <6`; development matrix pins floor and latest supported exact versions;
- `motion` and `motion-dom`: use the same compatible `13.1.x` family at C0, with one resolved copy and exact lockfile; upgrade minors only through conformance/trace review;
- `@sveltejs/kit`: optional peer `>=2.70.3` used only by `./sveltekit`; floor/latest exact lanes;
- TypeScript/Svelte check tool versions are pinned in development and matrixed per maintainer support;
- no production dependency may bundle another Svelte copy or Motion engine;
- no new dependency is added merely for a small helper that can be typed/tested locally.

Every future package manifest uses pnpm and an exact `packageManager: "pnpm@x.y.z"` selected at implementation start. Lockfile is committed. CI uses frozen pnpm installs. `npm install` and Yarn are never used.

## Svelte compatibility policy

Version range permits installation; capability tests decide behavior. At startup/build, the binding verifies supported public primitives and reports `PRESENCE_SVELTE_UNSUPPORTED` for a range/behavior mismatch. Unsupported versions render static final DOM and disable lifecycle-sensitive features rather than importing private fallbacks.

Matrix lanes:

1. exact floor `5.56.10`;
2. latest supported 5.x (currently drift-checked `5.57.0`);
3. each Motion-supported async mode/boundary configuration;
4. prerelease/next informational lane, non-blocking until adopted;
5. Svelte 6 blocking adoption branch, never silently included by peer semver.

Required behaviors include native outro retention, same-key reversal, attachments, snippets, SSR/hydration, `flushSync`, committed/discarded forks, and HMR. Source citations in `FINDINGS.md` explain expectations; tests, not private imports, enforce them.

## Tree shaking and bundle contract

Every package/module is ESM and declares side effects narrowly (`**/*.css` only where true). No browser-global read or registry mutation occurs at module evaluation. Generated component registries use statically analyzable imports; importing `MotionDiv` does not instantiate or import every tag. Lazy feature promises are generation-safe.

Required module-graph absence checks:

- values-only excludes Svelte components, drag, projection, observers, VT, Kit, and generated tags;
- core `MotionDiv` excludes drag, reorder, scroll, VT, Kit, testing, and unused tags;
- presence excludes projection math and Kit;
- layout excludes drag/reorder unless explicitly used;
- SvelteKit excludes drag/reorder/generated registry;
- testing is absent from all production graphs;
- `domMin`, `domAnimation`, and `domMax` are strictly increasing feature sets without duplicate Motion copies.

C0 records gzip/brotli/raw module-graph baselines for Vite/Rollup and a second bundler. Subsequent unexplained growth over 3% blocks release. Absolute budgets are approved after the C0 split because applying a greenfield number to the existing humanspeak graph would be fabricated; the approved baseline becomes a checked-in numeric gate before R1.

## Build, declarations, and release state machine

```text
C0_TESTS_FAILING
  -> C0_ARCHITECTURE_SEAMS_PROVEN
  -> R1_CANDIDATE(check/types/unit/component/SSR/bundle)
  -> R1_RELEASED
  -> R2_CANDIDATE(browser/trace/device)
  -> R2_RELEASED
  -> R3_CANDIDATE(Kit/VT/fallback)
  -> R3_RELEASED
  -> R4_CANDIDATE(upstream lifecycle matrix)
```

Each candidate uses `pnpm` scripts, clean generated declarations, package build, `publint`, isolated consumer projects, and provenance/SBOM/signing according to maintainer policy. Source maps point to authored Svelte/TypeScript. Package output excludes tests, plans, vendors, secrets, and private source aliases.

Public declarations are scanned per SPEC-009. Deprecated compatibility exports include JSDoc replacement and one planned removal release. Breaking changes required by ARCHITECTURE.md use a major release unless the upstream package is still explicitly pre-1.0 and maintainers choose a documented minor-breaking policy.

## Contribution mapping and termination

Direct contribution starts from humanspeak tag `v0.10.0` / commit `8edc3c8c`. Canonical tests land before changes. Existing visual-element, values, drag, SVG, reduced-motion, and generated-element work is retained where conformance passes. Clone canonical presence, universal observer claims, instant no-VT Kit behavior, unsafe declarations, and monolithic eager graphs are replaced as specified.

Contribution termination uses only ARCHITECTURE.md section 12.5 evidence. A new package cannot be started because a refactor is inconvenient or a maintainer has not yet replied. A dated report must include failing scenario ids, changed-line/module graphs, check/type/bundle outputs, and maintainer decisions where applicable.

## Scheduling, interruption, SSR, async, HMR, reduced motion, accessibility

Packaging introduces no runtime scheduling. Entry splitting must not create duplicate schedulers, values, context symbols, capability instances, or ownership registries. All entries share singleton identity through one resolved package copy and well-known internal module, not globals exposed to applications.

Server conditions resolve SSR-safe files. Lazy imports in pending forks/HMR are generation-checked. Reduced-motion and accessibility behavior must be identical across root and subpath imports. CSS splitting cannot cause a flash or remove focus styles; optional CSS has deterministic SSR inclusion instructions.

## Failure modes and diagnostics

| Condition                         | Required result                  | Diagnostic/gate               |
| --------------------------------- | -------------------------------- | ----------------------------- |
| multiple Svelte/Motion copies     | fail consumer test/build warning | `PRESENCE_RUNTIME_DUPLICATE`  |
| unsupported Svelte behavior       | static safe mode                 | `PRESENCE_SVELTE_UNSUPPORTED` |
| deep/private import in output     | block build                      | package import audit          |
| feature appears in excluded graph | block release                    | bundle graph gate             |
| SSR entry touches browser global  | block release                    | SSR import fixture            |
| declaration/check warning         | block release                    | scenario 25                   |
| testing code in production        | block release                    | export/module graph gate      |
| lockfile/packageManager drift     | block CI                         | reproducibility gate          |

## Deterministic acceptance tests

Use isolated consumer fixtures for Svelte floor/latest, SSR, Kit optional peer, each export, named HTML/SVG tags, custom component generics, lazy bundles, duplicate dependency detection, and production/development conditions. Compare root/subpath singleton behavior. Build module graphs twice from a clean pnpm frozen install and compare. Scan output imports/export maps, declaration AST, side effects, browser globals, source maps, and license files. Scenarios 22, 25, 26, and 27 are blocking; no timing sleeps.
