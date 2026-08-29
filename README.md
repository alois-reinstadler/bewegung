# Project Presence

Svelte binding for Motion, developed from the contracts in [ARCHITECTURE.md](./ARCHITECTURE.md) and the numbered specifications. Phase 2 evidence is recorded in [CONFORMANCE.md](./CONFORMANCE.md).

The package is private during the conformance phase. The first implementation gate is a test-first comparison with `@humanspeak/svelte-motion`; publishing and final package naming remain deferred.

## Toolchain

The project was scaffolded with the Svelte CLI library template:

```sh
pnpm dlx sv@0.17.0 create --template library --types ts --add prettier eslint vitest="usages:unit,component" playwright --no-download-check --install pnpm .
```

Use pnpm only:

```sh
pnpm check
pnpm lint
pnpm test:unit:run
pnpm test:e2e
pnpm build
```

`src/lib` is the package surface. `src/routes` is the German-language conformance and preview application.
