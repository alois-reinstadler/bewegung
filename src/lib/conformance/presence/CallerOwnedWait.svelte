<script lang="ts">
	import { AnimatePresence, motion } from '@humanspeak/svelte-motion';

	let active = $state<'outgoing' | 'incoming'>('outgoing');
</script>

<button onclick={() => (active = 'incoming')}>Inhalt wechseln</button>

<AnimatePresence mode="wait">
	{#if active === 'outgoing'}
		<motion.div
			key="outgoing"
			data-testid="outgoing"
			exit={{ opacity: 0, transition: { duration: 10 } }}
		>
			Ausgehender Inhalt
		</motion.div>
	{:else}
		<motion.div key="incoming" data-testid="incoming">Eingehender Inhalt</motion.div>
	{/if}
</AnimatePresence>
