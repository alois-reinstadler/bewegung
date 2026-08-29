import { describe, expect, it } from 'vitest';
import { canonicalScenarios } from './scenarios.js';

describe('canonical scenario manifest', () => {
	it('contains the 27 stable scenario ids exactly once', () => {
		const ids = canonicalScenarios.map((scenario) => scenario.id);
		const expected = Array.from(
			{ length: 27 },
			(_, index) => `presence-${String(index + 1).padStart(3, '0')}`
		);

		expect(ids).toEqual(expected);
		expect(new Set(ids).size).toBe(27);
	});

	it('allocates every scenario to a test, mechanism, fallback, spec, and release', () => {
		for (const scenario of canonicalScenarios) {
			expect(scenario.testTypes.length, scenario.id).toBeGreaterThan(0);
			expect(scenario.mechanism.length, scenario.id).toBeGreaterThan(0);
			expect(scenario.fallback.length, scenario.id).toBeGreaterThan(0);
			expect(scenario.spec).toMatch(/^SPEC-\d{3}(\/\d{3})?$/);
			expect(scenario.release).toMatch(/^R\d(?:\/R\d)?$/);
		}
	});

	it('keeps universal automatic FLIP explicitly blocked on UP-001', () => {
		const scenario = canonicalScenarios.find(({ id }) => id === 'presence-010');

		expect(scenario?.release).toBe('R4');
		expect(scenario?.blockingPrimitive).toBe('UP-001');
	});
});
