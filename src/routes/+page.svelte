<script lang="ts">
	import { AnimatePresence, motion } from '@humanspeak/svelte-motion';
	import { resolve } from '$app/paths';
	import LifecycleProbe from '$lib/demo/LifecycleProbe.svelte';

	let nativeVisible = $state(true);
	let callerIncoming = $state(false);
	let ownedPresent = $state(true);
	let ownedLabel = $state('Nordlicht');
	let ownedQueued = $state('Morgenrot');
	let ownedSettled = $state(true);

	function swapOwned(): void {
		if (!ownedPresent) return;
		ownedQueued = ownedLabel === 'Nordlicht' ? 'Morgenrot' : 'Nordlicht';
		ownedLabel = ownedQueued;
		ownedSettled = false;
		ownedPresent = false;
	}

	function finishOwnedSwap(): void {
		ownedSettled = true;
		ownedPresent = true;
	}
</script>

<svelte:head>
	<title>Project Presence – Szenarien 1 und 2</title>
	<meta
		name="description"
		content="Interaktive Konformitätsdemo für native Exit-Retention und echte Wait-Semantik in Svelte."
	/>
</svelte:head>

<header class="hero">
	<nav aria-label="Projektstatus">
		<a class="brand" href={resolve('/')}>Presence</a>
		<span class="phase">Phase 2 · Slice 01</span>
	</nav>
	<div class="hero-copy">
		<p class="eyebrow">Svelte 5 × Motion 13</p>
		<h1>Das Element, das geht,<br /><em>bleibt es selbst.</em></h1>
		<p class="intro">
			Zwei kanonische Präsenzszenarien als laufende Implementierung: echte DOM-Identität während des
			Exits und ein Wait-Pfad, der seinen Inhalt tatsächlich besitzt.
		</p>
	</div>
	<div class="status-row" aria-label="Verifizierungsstatus">
		<span><i></i> 8 kanonische Tests grün</span>
		<span>91 relevante Regressionstests</span>
		<span>0 Typfehler</span>
	</div>
</header>

<main>
	<section class="scenario" aria-labelledby="scenario-1-title">
		<div class="scenario-copy">
			<p class="number">01 / Native Exit</p>
			<h2 id="scenario-1-title">Eine Instanz bis zum letzten Frame</h2>
			<p>
				Der Exit läuft auf dem echten Element. Sveltes Outro hält DOM und Komponente am Leben;
				Motion berechnet und schreibt die Animation. Kein Klon übernimmt heimlich.
			</p>
			<ul>
				<li>Live-DOM-Identität bleibt erhalten</li>
				<li>Exakte gemeinsame Exit-Zeit: 720 ms</li>
				<li>Re-Entry bricht die Entfernung sicher ab</li>
			</ul>
		</div>

		<div class="demo-shell">
			<div class="demo-toolbar">
				<span>Live-Ausgabe</span>
				<button onclick={() => (nativeVisible = !nativeVisible)}>
					{nativeVisible ? 'Element entfernen' : 'Element einsetzen'}
				</button>
			</div>
			<div class="stage stage-native">
				<div class="orbit" aria-hidden="true"></div>
				<AnimatePresence>
					{#if nativeVisible}
						<motion.article
							key="native-card"
							class="presence-card aurora"
							initial={{ opacity: 0, scale: 0.92, y: 18 }}
							animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
							exit={{
								opacity: 0,
								scale: 0.86,
								y: -28,
								filter: 'blur(8px)',
								transition: { duration: 0.72, ease: [0.22, 1, 0.36, 1] }
							}}
						>
							<LifecycleProbe label="Live-Knoten" />
							<strong>Native Retention</strong>
							<small>Diese Karte wird nicht geklont.</small>
						</motion.article>
					{/if}
				</AnimatePresence>
			</div>
			<p class="hint">Tipp: Entfernen und sofort wieder einsetzen testet die Unterbrechung.</p>
		</div>
	</section>

	<section class="scenario wait-scenario" aria-labelledby="scenario-2-title">
		<div class="scenario-copy">
			<p class="number">02 / Wait Ownership</p>
			<h2 id="scenario-2-title">Wait ist eine Eigentumsfrage</h2>
			<p>
				Nur der benannte <code>child</code>-Pfad kann garantieren, dass eingehender Inhalt vor
				Exit-Ende weder aufgerufen noch gemountet wird. Aufrufereigene Kontrolle bleibt
				näherungsweise und wird diagnostiziert.
			</p>
			<div class="boundary">
				<strong>Capability Boundary</strong>
				<code>PRESENCE_WAIT_REQUIRES_OWNERSHIP</code>
			</div>
		</div>

		<div class="wait-grid">
			<div class="demo-shell compact">
				<div class="demo-toolbar">
					<span>Caller-owned · näherungsweise</span>
					<button onclick={() => (callerIncoming = !callerIncoming)}>Wechseln</button>
				</div>
				<div class="stage mini-stage">
					<AnimatePresence mode="wait">
						{#if callerIncoming}
							<motion.div
								key="caller-incoming"
								class="wait-card incoming"
								initial={{ opacity: 0, x: 20 }}
								animate={{ opacity: 1, x: 0 }}
							>
								Eingehend
							</motion.div>
						{:else}
							<motion.div
								key="caller-outgoing"
								class="wait-card outgoing"
								exit={{ opacity: 0, x: -20, transition: { duration: 0.72 } }}
							>
								Ausgehend
							</motion.div>
						{/if}
					</AnimatePresence>
				</div>
				<p class="hint warning">Der neue Zweig wird sofort vom Aufrufer erzeugt.</p>
			</div>

			<div class="demo-shell compact owned">
				<div class="demo-toolbar">
					<span>Owned child · garantiert</span>
					<button disabled={!ownedPresent} onclick={swapOwned}>Wechseln</button>
				</div>
				<div class="stage mini-stage">
					<AnimatePresence present={ownedPresent} mode="wait" onExitComplete={finishOwnedSwap}>
						{#snippet child()}
							<motion.div
								class="wait-card owned-card"
								initial={{ opacity: 0, y: 16 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -16, transition: { duration: 0.72 } }}
							>
								{ownedLabel}
							</motion.div>
						{/snippet}
					</AnimatePresence>
				</div>
				<p class="hint success">
					{ownedSettled
						? 'Bereit: eingehender Inhalt ist gemountet.'
						: 'Exit läuft: neuer Inhalt bleibt ungemountet.'}
				</p>
			</div>
		</div>
	</section>

	<section class="evidence" aria-labelledby="evidence-title">
		<p class="number">Evidence</p>
		<h2 id="evidence-title">Nicht nur eine hübsche Animation.</h2>
		<div class="metrics">
			<div><strong>120 ms</strong><span>exakte Testgrenze</span></div>
			<div><strong>1 → 1</strong><span>DOM-Identität im Hold</span></div>
			<div><strong>0</strong><span>späte Writes nach Teardown</span></div>
			<div><strong>0</strong><span>neue öffentliche <code>any</code></span></div>
		</div>
	</section>
</main>

<footer>
	<span>Project Presence · Conformance slice 001–002</span>
	<a href="https://github.com/alois-reinstadler/bewegung">Quellcode auf GitHub</a>
</footer>

<style>
	:global(*) {
		box-sizing: border-box;
	}
	:global(html) {
		background: #090b10;
		color-scheme: dark;
		font-family: Inter, ui-sans-serif, system-ui, sans-serif;
	}
	:global(body) {
		margin: 0;
		color: #eef0f6;
		background: radial-gradient(circle at 78% 4%, #22344a 0, transparent 30rem), #090b10;
	}
	:global(button),
	:global(a) {
		font: inherit;
	}
	.hero {
		min-height: 88vh;
		padding: 1.4rem clamp(1.25rem, 5vw, 5rem) 3rem;
		display: flex;
		flex-direction: column;
		border-bottom: 1px solid #ffffff18;
	}
	nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.brand {
		color: #fff;
		text-decoration: none;
		font-weight: 800;
		letter-spacing: -0.04em;
		font-size: 1.2rem;
	}
	.phase,
	.number {
		color: #9ba7b9;
		text-transform: uppercase;
		letter-spacing: 0.16em;
		font:
			700 0.72rem/1.3 ui-monospace,
			monospace;
	}
	.hero-copy {
		margin: auto 0;
		max-width: 70rem;
		padding: 6rem 0;
	}
	.eyebrow {
		color: #82e6c4;
		font:
			700 0.82rem/1.2 ui-monospace,
			monospace;
		text-transform: uppercase;
		letter-spacing: 0.12em;
	}
	h1 {
		font-size: clamp(3.3rem, 9vw, 8.5rem);
		line-height: 0.88;
		letter-spacing: -0.075em;
		margin: 1rem 0 2rem;
		font-weight: 780;
	}
	h1 em {
		color: #92abff;
		font-style: normal;
	}
	.intro {
		max-width: 47rem;
		color: #b9c0ce;
		font-size: clamp(1.1rem, 2vw, 1.4rem);
		line-height: 1.65;
	}
	.status-row {
		display: flex;
		flex-wrap: wrap;
		gap: 1.8rem;
		color: #a9b1bf;
		font:
			600 0.76rem/1.3 ui-monospace,
			monospace;
	}
	.status-row i {
		display: inline-block;
		width: 0.55rem;
		height: 0.55rem;
		margin-right: 0.35rem;
		border-radius: 50%;
		background: #65e6a7;
		box-shadow: 0 0 1rem #65e6a7;
	}
	main {
		max-width: 94rem;
		margin: 0 auto;
		padding: 0 clamp(1.25rem, 5vw, 5rem);
	}
	.scenario {
		display: grid;
		grid-template-columns: minmax(16rem, 0.7fr) minmax(25rem, 1.3fr);
		gap: clamp(3rem, 7vw, 8rem);
		align-items: center;
		min-height: 48rem;
		padding: 7rem 0;
		border-bottom: 1px solid #ffffff14;
	}
	h2 {
		font-size: clamp(2.2rem, 4.5vw, 4.6rem);
		line-height: 1;
		letter-spacing: -0.055em;
		margin: 1rem 0 1.5rem;
	}
	.scenario-copy > p:not(.number) {
		color: #aeb6c5;
		line-height: 1.72;
		font-size: 1.04rem;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 2rem 0 0;
		color: #dfe3ea;
	}
	li {
		padding: 0.6rem 0;
		border-bottom: 1px solid #ffffff12;
	}
	li::before {
		content: '↳';
		color: #82e6c4;
		margin-right: 0.7rem;
	}
	.demo-shell {
		background: #11151d;
		border: 1px solid #ffffff1c;
		border-radius: 1.25rem;
		overflow: hidden;
		box-shadow: 0 2rem 6rem #0008;
	}
	.demo-toolbar {
		min-height: 4rem;
		padding: 0.75rem 1rem 0.75rem 1.25rem;
		display: flex;
		gap: 1rem;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid #ffffff14;
		color: #aab3c2;
		font:
			650 0.72rem/1.2 ui-monospace,
			monospace;
	}
	button {
		color: #10131a;
		background: #eef2f8;
		border: 0;
		border-radius: 99rem;
		padding: 0.7rem 1rem;
		cursor: pointer;
		font-weight: 750;
	}
	button:hover {
		background: #9eebd1;
	}
	button:disabled {
		cursor: wait;
		opacity: 0.45;
	}
	.stage {
		position: relative;
		min-height: 27rem;
		display: grid;
		place-items: center;
		overflow: hidden;
		background: linear-gradient(145deg, #111a27, #0b0e14);
	}
	.orbit {
		position: absolute;
		width: 22rem;
		aspect-ratio: 1;
		border: 1px solid #91aaff30;
		border-radius: 50%;
		box-shadow: inset 0 0 5rem #6684d413;
	}
	.orbit::after {
		content: '';
		position: absolute;
		inset: 17%;
		border: 1px dashed #81e2c630;
		border-radius: inherit;
	}
	:global(.presence-card) {
		width: min(20rem, 72vw);
		min-height: 14rem;
		border-radius: 1.1rem;
		padding: 1.5rem;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		box-shadow: 0 1.5rem 4rem #0009;
	}
	:global(.aurora) {
		background:
			radial-gradient(circle at 75% 10%, #bbceff, transparent 32%),
			linear-gradient(145deg, #5575dc, #32b99c);
	}
	:global(.presence-card strong) {
		font-size: 1.7rem;
		letter-spacing: -0.04em;
	}
	:global(.presence-card small) {
		margin-top: 0.3rem;
		color: #effffcbd;
	}
	.hint {
		margin: 0;
		padding: 0.85rem 1.25rem;
		color: #838e9f;
		font-size: 0.76rem;
		border-top: 1px solid #ffffff10;
	}
	.wait-scenario {
		grid-template-columns: 1fr;
		align-items: start;
	}
	.wait-scenario .scenario-copy {
		max-width: 50rem;
	}
	.boundary {
		margin-top: 2rem;
		padding: 1rem;
		border-left: 2px solid #f4ba69;
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		background: #f4ba690b;
	}
	.boundary code {
		color: #f4ba69;
		font-size: 0.76rem;
		overflow-wrap: anywhere;
	}
	code {
		font-family: ui-monospace, monospace;
	}
	.wait-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
	}
	.compact {
		box-shadow: none;
	}
	.mini-stage {
		min-height: 16rem;
		padding: 2rem;
	}
	:global(.wait-card) {
		position: absolute;
		width: min(17rem, 70%);
		padding: 2rem;
		border-radius: 0.9rem;
		text-align: center;
		font-weight: 800;
		letter-spacing: -0.02em;
	}
	:global(.outgoing) {
		background: #303948;
	}
	:global(.incoming) {
		background: #a8bfef;
		color: #111725;
	}
	:global(.owned-card) {
		background: linear-gradient(135deg, #4dceac, #85a8ee);
		color: #07110f;
	}
	.warning {
		color: #e5b76f;
	}
	.success {
		color: #70dcb6;
	}
	.evidence {
		padding: 8rem 0;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1px;
		margin-top: 3rem;
		background: #ffffff16;
		border: 1px solid #ffffff16;
	}
	.metrics div {
		background: #0c0f15;
		padding: 2rem 1.4rem;
	}
	.metrics strong {
		display: block;
		color: #a7baff;
		font-size: clamp(2rem, 4vw, 3.5rem);
		letter-spacing: -0.06em;
	}
	.metrics span {
		color: #8e98a9;
		font-size: 0.78rem;
	}
	footer {
		max-width: 94rem;
		margin: 0 auto;
		padding: 2rem clamp(1.25rem, 5vw, 5rem) 4rem;
		display: flex;
		justify-content: space-between;
		gap: 2rem;
		color: #737e90;
		font-size: 0.8rem;
	}
	footer a {
		color: #aeb9ca;
	}
	@media (max-width: 800px) {
		.hero {
			min-height: 42rem;
		}
		.scenario {
			grid-template-columns: 1fr;
			min-height: auto;
			padding: 5rem 0;
		}
		.wait-grid,
		.metrics {
			grid-template-columns: 1fr;
		}
		.stage {
			min-height: 22rem;
		}
		footer {
			flex-direction: column;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(*) {
			scroll-behavior: auto !important;
		}
	}
</style>
