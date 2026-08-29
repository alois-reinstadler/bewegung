<script lang="ts">
	import CallerOwnedWait from '$lib/conformance/presence/CallerOwnedWait.svelte';
</script>

<svelte:head>
	<title>Szenario 2 – Project Presence</title>
</svelte:head>

<main>
	<h1>Szenario 2: Caller-owned wait</h1>
	<p>Der eingehende Inhalt darf erst nach dem Ausgang erscheinen.</p>
	<CallerOwnedWait />
</main>
