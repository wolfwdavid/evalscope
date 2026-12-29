<script lang="ts">
	import { analysePaste, parsePaste } from '#lib/core/paste.ts';
	import { BOOTSTRAP_RESAMPLES, fmt, width } from '#lib/core/stats.ts';
	import { announce } from '#lib/ui/status.svelte.ts';

	// The pasted text, its reading and its error live in this page's memory and nowhere else.
	let box: HTMLTextAreaElement | undefined = $state();
	let error = $state<string | null>(null);
	let reading = $state.raw<ReturnType<typeof analysePaste> | null>(null);
	const estimates = $derived(
		reading
			? [
					{
						name: 'Difference in means (treatment minus control)',
						method: 'Normal approximation',
						interval: reading.diff
					},
					{
						name: 'Difference in means, bootstrap interval',
						method: `Percentile bootstrap, ${BOOTSTRAP_RESAMPLES} resamples`,
						interval: reading.bootstrap
					}
				]
			: []
	);

	function analyse(event: SubmitEvent) {
		event.preventDefault();
		const parsed = parsePaste(box?.value ?? '');
		if (!parsed.ok) {
			reading = null;
			error = parsed.error;
			box?.focus();
			void announce(parsed.error);
			return;
		}
		error = null;
		reading = analysePaste(parsed.control, parsed.treatment);
		void announce(
			`Analysed ${reading.control.n} control and ${reading.treatment.n} treatment values. ${reading.verdict}.`
		);
	}
</script>

<svelte:head>
	<title>Your own numbers - evalscope</title>
</svelte:head>

<h1>Your own numbers</h1>

<p>
	Paste two columns of numbers and read them with the same code as the bundled experiments: the
	difference in means, its 95% interval by normal approximation and by bootstrap, and the verdict.
</p>

<p data-testid="privacy">
	Your numbers stay in this page. They are not stored and not sent anywhere, and reloading the page
	clears them.
</p>

<form onsubmit={analyse} novalidate>
	<label for="paste-box">Two columns of numbers: control, then treatment</label>
	<p id="paste-hint">
		One row per line, the two values separated by a tab, a comma or a semicolon. A cell may be left
		empty when one column is shorter. Numbers only, no header row; at most 5,000 rows.
	</p>
	<textarea
		id="paste-box"
		bind:this={box}
		rows="10"
		autocomplete="off"
		spellcheck="false"
		aria-describedby={error ? 'paste-hint paste-error' : 'paste-hint'}
		aria-invalid={error ? 'true' : undefined}
	></textarea>
	{#if error}
		<p id="paste-error" data-testid="paste-error">{error}</p>
	{/if}
	<p><button type="submit">Analyse</button></p>
</form>

{#if reading}
	<h2>Reading of your numbers</h2>

	<p data-testid="unpublished">This reading is not part of the published calibration numbers.</p>

	<p data-testid="paste-verdict">{reading.verdict}.</p>

	<p data-testid="paste-naive">
		{reading.naive}. A naive reading compares the two means and ignores the noise.
	</p>

	<div class="scroll">
		<table>
			<caption>Your columns</caption>
			<thead>
				<tr>
					<th scope="col">Column</th>
					<th scope="col">Values</th>
					<th scope="col">Mean</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<th scope="row">Control</th>
					<td>{reading.control.n}</td>
					<td>{fmt(reading.control.mean)}</td>
				</tr>
				<tr>
					<th scope="row">Treatment</th>
					<td>{reading.treatment.n}</td>
					<td>{fmt(reading.treatment.mean)}</td>
				</tr>
			</tbody>
		</table>
	</div>

	<div class="scroll">
		<table>
			<caption>Estimates for your numbers</caption>
			<thead>
				<tr>
					<th scope="col">Estimate</th>
					<th scope="col">Method</th>
					<th scope="col">Value</th>
					<th scope="col">95% lower</th>
					<th scope="col">95% upper</th>
					<th scope="col">Width</th>
				</tr>
			</thead>
			<tbody>
				{#each estimates as { name, method, interval } (name)}
					<tr>
						<th scope="row">{name}</th>
						<td>{method}</td>
						<td>{fmt(interval.estimate)}</td>
						<td>{fmt(interval.lower)}</td>
						<td>{fmt(interval.upper)}</td>
						<td>{fmt(width(interval))}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	label {
		display: block;
		font-weight: bold;
	}

	textarea {
		display: block;
		box-sizing: border-box;
		width: 100%;
		max-width: 40rem;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		font: inherit;
	}
</style>
