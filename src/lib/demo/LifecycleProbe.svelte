<script lang="ts" module>
	let nextInstance = 0;

	function createInstance(): number {
		nextInstance += 1;
		return nextInstance;
	}
</script>

<script lang="ts">
	let { label }: { label: string } = $props();
	const instance = createInstance();
</script>

<span class="probe" data-instance={instance}>{label} · Instanz {instance}</span>

<style>
	.probe {
		align-self: flex-start;
		margin-bottom: auto;
		padding: 0.35rem 0.55rem;
		border: 1px solid #ffffff4a;
		border-radius: 99rem;
		background: #08110f2b;
		font:
			650 0.66rem/1.2 ui-monospace,
			monospace;
		letter-spacing: 0.04em;
	}
</style>
