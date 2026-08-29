export type CanonicalTestType = 'unit' | 'component' | 'e2e' | 'trace' | 'type-ssr';

export type CanonicalScenarioId = `presence-${
	| '001'
	| '002'
	| '003'
	| '004'
	| '005'
	| '006'
	| '007'
	| '008'
	| '009'
	| '010'
	| '011'
	| '012'
	| '013'
	| '014'
	| '015'
	| '016'
	| '017'
	| '018'
	| '019'
	| '020'
	| '021'
	| '022'
	| '023'
	| '024'
	| '025'
	| '026'
	| '027'}`;

export interface CanonicalScenario {
	id: CanonicalScenarioId;
	title: string;
	owner: string;
	spec: `SPEC-${string}`;
	release: 'R1' | 'R2' | 'R3' | 'R4' | 'R2/R3';
	testTypes: readonly CanonicalTestType[];
	mechanism: string;
	fallback: string;
	blockingPrimitive: string | null;
}

export const canonicalScenarios = [
	{
		id: 'presence-001',
		title: 'sync exit',
		owner: 'presence',
		spec: 'SPEC-001',
		release: 'R1',
		testTypes: ['unit', 'component'],
		mechanism: 'native Svelte outro retention plus Motion exit',
		fallback: 'immediate terminal state under reduced motion',
		blockingPrimitive: null
	},
	{
		id: 'presence-002',
		title: 'true wait',
		owner: 'presence',
		spec: 'SPEC-001',
		release: 'R1',
		testTypes: ['component'],
		mechanism: 'owned present prop and named child snippet',
		fallback: 'caller-owned control flow is approximate and diagnosed',
		blockingPrimitive: 'opaque snippet ownership for drop-in wait only'
	},
	{
		id: 'presence-003',
		title: 'popLayout',
		owner: 'presence/projection',
		spec: 'SPEC-001/002',
		release: 'R1',
		testTypes: ['component', 'e2e'],
		mechanism: 'connected snapshot and retained real node',
		fallback: 'sync exit when the snapshot is invalid',
		blockingPrimitive: null
	},
	{
		id: 'presence-004',
		title: 'keyed removal and neighbour layout',
		owner: 'projection',
		spec: 'SPEC-002',
		release: 'R2',
		testTypes: ['component', 'e2e'],
		mechanism: 'presence transaction and projection snapshot',
		fallback: 'explicit transaction or final geometry',
		blockingPrimitive: 'UP-001 for universal automatic triggers'
	},
	{
		id: 'presence-005',
		title: 'interrupted same-key exit',
		owner: 'presence',
		spec: 'SPEC-001',
		release: 'R1',
		testTypes: ['component'],
		mechanism: 'Svelte branch reversal and generation retarget',
		fallback: 'new mount only after completed destruction',
		blockingPrimitive: null
	},
	{
		id: 'presence-006',
		title: 'nested presence with parent removal',
		owner: 'presence',
		spec: 'SPEC-001',
		release: 'R1',
		testTypes: ['unit', 'component'],
		mechanism: 'recursive Svelte outros and group accounting',
		fallback: 'force-settle invalid registrations with a diagnostic',
		blockingPrimitive: null
	},
	{
		id: 'presence-007',
		title: 'spring exit without duration',
		owner: 'presence',
		spec: 'SPEC-001',
		release: 'R1',
		testTypes: ['unit', 'component'],
		mechanism: 'shared resolved generator and finite hold estimate',
		fallback: 'terminal sample at the deadline and drift diagnostic',
		blockingPrimitive: 'promise outro would remove estimation'
	},
	{
		id: 'presence-008',
		title: 'custom component root',
		owner: 'motion-binding',
		spec: 'SPEC-003',
		release: 'R1',
		testTypes: ['type-ssr', 'component'],
		mechanism: 'forwarded root attachment or ref',
		fallback: 'explicit host or non-motion-capable error',
		blockingPrimitive: 'generic root discovery is intentionally unsupported'
	},
	{
		id: 'presence-009',
		title: 'exit during SvelteKit navigation',
		owner: 'transitions/presence',
		spec: 'SPEC-004',
		release: 'R3',
		testTypes: ['e2e'],
		mechanism: 'View Transition route ownership',
		fallback: 'persistent-shell fade-through',
		blockingPrimitive: null
	},
	{
		id: 'presence-010',
		title: 'unrelated-state automatic FLIP',
		owner: 'projection',
		spec: 'SPEC-002/012',
		release: 'R4',
		testTypes: ['component', 'e2e', 'trace'],
		mechanism: 'batch-scoped pre/post DOM-commit lifecycle',
		fallback: 'bounded observers, explicit layout.update, or skip',
		blockingPrimitive: 'UP-001'
	},
	{
		id: 'presence-011',
		title: 'sibling shared layoutId',
		owner: 'projection',
		spec: 'SPEC-002',
		release: 'R2',
		testTypes: ['component', 'e2e'],
		mechanism: 'Motion shared projection registry',
		fallback: 'crossfade or final geometry',
		blockingPrimitive: 'UP-001 for universal automatic triggers'
	},
	{
		id: 'presence-012',
		title: 'cross-route layoutId',
		owner: 'transitions',
		spec: 'SPEC-004',
		release: 'R3',
		testTypes: ['e2e'],
		mechanism: 'unique View Transition names with Motion suspended',
		fallback: 'whole-route opacity fade',
		blockingPrimitive: 'browser View Transition support for morphing'
	},
	{
		id: 'presence-013',
		title: 'LayoutGroup keyed reorder',
		owner: 'projection',
		spec: 'SPEC-002',
		release: 'R2',
		testTypes: ['component', 'e2e'],
		mechanism: 'group transaction and Motion projection',
		fallback: 'explicit transaction or final geometry',
		blockingPrimitive: 'UP-001 for universal automatic triggers'
	},
	{
		id: 'presence-014',
		title: 'layoutScroll',
		owner: 'projection',
		spec: 'SPEC-002',
		release: 'R2',
		testTypes: ['component', 'e2e'],
		mechanism: 'phase-read scroll snapshots',
		fallback: 'final geometry when the root is unavailable',
		blockingPrimitive: null
	},
	{
		id: 'presence-015',
		title: 'nested layout and scale correction',
		owner: 'projection',
		spec: 'SPEC-002',
		release: 'R2',
		testTypes: ['component', 'e2e', 'trace'],
		mechanism: 'Motion projection tree and scale correctors',
		fallback: 'skip low-priority projection',
		blockingPrimitive: 'UP-001 for universal automatic triggers'
	},
	{
		id: 'presence-016',
		title: 'interrupted layout change',
		owner: 'projection',
		spec: 'SPEC-002',
		release: 'R2',
		testTypes: ['unit', 'component', 'e2e'],
		mechanism: 'promote current visual box and preserve velocity',
		fallback: 'final geometry after ownership transfer',
		blockingPrimitive: null
	},
	{
		id: 'presence-017',
		title: 'route crossfade without flash',
		owner: 'transitions',
		spec: 'SPEC-004',
		release: 'R3',
		testTypes: ['e2e', 'trace'],
		mechanism: 'document View Transition route pseudo-elements',
		fallback: 'compositor opacity fade-through',
		blockingPrimitive: null
	},
	{
		id: 'presence-018',
		title: 'route shared element',
		owner: 'transitions',
		spec: 'SPEC-004',
		release: 'R3',
		testTypes: ['e2e'],
		mechanism: 'exclusive View Transition name registry',
		fallback: 'route fade without morph',
		blockingPrimitive: 'browser View Transition support'
	},
	{
		id: 'presence-019',
		title: 'interrupted navigation',
		owner: 'transitions',
		spec: 'SPEC-004',
		release: 'R3',
		testTypes: ['e2e'],
		mechanism: 'generation and skipTransition',
		fallback: 'immediate commit or fade retarget',
		blockingPrimitive: null
	},
	{
		id: 'presence-020',
		title: 'back/forward and scroll restoration',
		owner: 'transitions',
		spec: 'SPEC-004',
		release: 'R3',
		testTypes: ['e2e'],
		mechanism: 'Kit delta and completion/restoration handshake',
		fallback: 'immediate restored page under reduced motion',
		blockingPrimitive: null
	},
	{
		id: 'presence-021',
		title: 'no-View-Transition animated fallback',
		owner: 'transitions',
		spec: 'SPEC-004',
		release: 'R3',
		testTypes: ['e2e'],
		mechanism: 'persistent-shell fade-through',
		fallback: 'instant swap when animation APIs are unavailable',
		blockingPrimitive: null
	},
	{
		id: 'presence-022',
		title: 'SSR, hydration, and initial false',
		owner: 'runtime',
		spec: 'SPEC-009',
		release: 'R1',
		testTypes: ['type-ssr', 'e2e'],
		mechanism: 'deterministic server styles and hydration adoption',
		fallback: 'static final content',
		blockingPrimitive: null
	},
	{
		id: 'presence-023',
		title: 'async boundary pending',
		owner: 'runtime',
		spec: 'SPEC-009',
		release: 'R2',
		testTypes: ['component', 'e2e'],
		mechanism: 'generation-scoped committed-fork registration',
		fallback: 'discarded forks create no animation',
		blockingPrimitive: 'UP-001 for automatic projection across commit'
	},
	{
		id: 'presence-024',
		title: 'HMR mid-animation cleanup',
		owner: 'runtime',
		spec: 'SPEC-009',
		release: 'R2',
		testTypes: ['component', 'e2e'],
		mechanism: 'disposer registry and generation invalidation',
		fallback: 'immediate final DOM after replacement',
		blockingPrimitive: null
	},
	{
		id: 'presence-025',
		title: 'clean checks and public types',
		owner: 'packaging',
		spec: 'SPEC-009/011',
		release: 'R1',
		testTypes: ['type-ssr'],
		mechanism: 'generic-preserving declarations with zero diagnostics',
		fallback: 'publishing is blocked',
		blockingPrimitive: null
	},
	{
		id: 'presence-026',
		title: 'global reduced motion',
		owner: 'motion-binding',
		spec: 'SPEC-003/009',
		release: 'R1',
		testTypes: ['unit', 'component', 'e2e'],
		mechanism: 'MotionConfig policy and media snapshot',
		fallback: 'terminal state without spatial animation',
		blockingPrimitive: null
	},
	{
		id: 'presence-027',
		title: 'performance gates',
		owner: 'testing',
		spec: 'SPEC-010',
		release: 'R2/R3',
		testTypes: ['trace'],
		mechanism: 'phase assertions and controlled traces',
		fallback: 'skip low-priority layout over the ceiling',
		blockingPrimitive: 'named reference devices and measured ceiling'
	}
] as const satisfies readonly CanonicalScenario[];
