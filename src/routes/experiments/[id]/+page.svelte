<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { analyseAb } from '#lib/core/analysis.ts';
	import { AB_METRIC, EXPERIMENTS, MODEL_RUN_METRIC } from '#lib/core/generator.ts';
	import { CHI2_1DF_001, fmt } from '#lib/core/stats.ts';
	import IntervalChart from '#lib/ui/IntervalChart.svelte';

	// The id from the address is only compared with the known ids; it is never written out.
	const experiment = $derived(EXPERIMENTS.find((e) => e.id === page.params.id));
	const ab = $derived(experiment?.kind === 'ab' ? analyseAb(experiment) : null);
</script>

<svelte:head>
	<title>{experiment ? experiment.name : 'Experiment not found'} - evalscope</title>
</svelte:head>

{#if !experiment}
	<h1>Experiment not found</h1>
	<p><a href={resolve('/')}>All experiments</a></p>
{:else}
	<h1>{experiment.name}</h1>

	<p>
		{experiment.kind === 'ab' ? 'A/B test' : 'Model runs'}, {experiment.id}. Metric:
		{experiment.kind === 'ab' ? AB_METRIC : MODEL_RUN_METRIC}.
	</p>

	<p>All data on this page is invented.</p>

	{#if ab}
		<p data-testid="verdict">
			{ab.warning ? `${ab.verdict}. ${ab.warning}.` : `${ab.verdict}.`}
		</p>

		<p data-testid="naive">
			{ab.naive}. A naive reading compares the two means and ignores the noise.
		</p>

		<div class="scroll">
			<table>
				<caption>Arms</caption>
				<thead>
					<tr>
						<th scope="col">Arm</th>
						<th scope="col">Units</th>
						<th scope="col">Mean</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<th scope="row">Control</th>
						<td>{ab.control.n}</td>
						<td>{fmt(ab.control.mean)}</td>
					</tr>
					<tr>
						<th scope="row">Treatment</th>
						<td>{ab.treatment.n}</td>
						<td>{fmt(ab.treatment.mean)}</td>
					</tr>
				</tbody>
			</table>
		</div>

		<div class="pair">
			<figure>
				<IntervalChart
					title="Difference in means with its 95% interval"
					rows={[{ label: 'Difference', ...ab.diff }]}
					zero
				/>
				<figcaption>
					The line is the 95% interval, the dot is the estimate and the dashed line is zero.
				</figcaption>
			</figure>

			<div class="scroll">
				<table>
					<caption>Estimates</caption>
					<thead>
						<tr>
							<th scope="col">Estimate</th>
							<th scope="col">Method</th>
							<th scope="col">Value</th>
							<th scope="col">95% lower</th>
							<th scope="col">95% upper</th>
						</tr>
					</thead>
					<tbody>
						<tr>
							<th scope="row">Difference in means (treatment minus control)</th>
							<td>Normal approximation</td>
							<td>{fmt(ab.diff.estimate)}</td>
							<td>{fmt(ab.diff.lower)}</td>
							<td>{fmt(ab.diff.upper)}</td>
						</tr>
					</tbody>
				</table>
			</div>
		</div>

		<p data-testid="srm">
			Sample-ratio check. Observed split: {ab.control.n} control / {ab.treatment.n}
			treatment ({fmt(ab.srm.controlPct)}% / {fmt(ab.srm.treatmentPct)}%). Intended split:
			50% / 50%. Chi-square {fmt(ab.srm.chi2)} against the critical value {CHI2_1DF_001} (1 degree
			of freedom, significance level 0.001).
			{#if ab.srm.pass === null}
				Not defined.
			{:else if ab.srm.pass}
				Passed: the split is consistent with the intended one.
			{:else}
				Failed: the split differs from the intended one.
			{/if}
		</p>
	{/if}
{/if}

<style>
	/* The chart and its table sit side by side, and stack on a narrow screen. */
	.pair {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		align-items: start;
	}

	figure {
		flex: 1 1 18rem;
		min-width: 0;
		max-width: 40rem;
		margin: 0;
	}
</style>
