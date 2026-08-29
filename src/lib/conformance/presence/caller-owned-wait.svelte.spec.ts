import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import CallerOwnedWait from './CallerOwnedWait.svelte';

describe('[presence-002] caller-owned wait capability boundary', () => {
	it('does not claim true wait by mounting incoming content during exit', async () => {
		render(CallerOwnedWait);

		await page.getByRole('button', { name: 'Inhalt wechseln' }).click();

		await expect.element(page.getByTestId('outgoing')).toBeInTheDocument();
		await expect.element(page.getByTestId('incoming')).not.toBeInTheDocument();
	});
});
