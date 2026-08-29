import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import CallerOwnedWait from './CallerOwnedWait.svelte';

describe('[presence-002] caller-owned wait capability boundary', () => {
	it('diagnoses approximate wait while caller-owned incoming content mounts immediately', async () => {
		const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(CallerOwnedWait);

		await page.getByRole('button', { name: 'Inhalt wechseln' }).click();

		await expect.element(page.getByTestId('outgoing')).toBeInTheDocument();
		await expect.element(page.getByTestId('incoming')).toBeInTheDocument();
		expect(warning).toHaveBeenCalledWith(
			expect.stringContaining('PRESENCE_WAIT_REQUIRES_OWNERSHIP')
		);
	});
});
