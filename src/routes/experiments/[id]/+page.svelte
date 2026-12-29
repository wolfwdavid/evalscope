<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { abMethods, analyseAb, analyseModelRun } from '#lib/core/analysis.ts';
	import { AB_METRIC, EXPERIMENTS, MODEL_RUN_METRIC } from '#lib/core/generator.ts';
	import { BOOTSTRAP_RESAMPLES, CHI2_1DF_001, fmt, width } from '#lib/core/stats.ts';
	import IntervalChart from '#lib/ui/IntervalChart.svelte';

	// The id from the address is only compared with the known ids; it is never written out.
	const experiment = $derived(EXPERIMENTS.find((e) => e.id === page.params.id));
	const ab = $derived(experiment?.kind === 'ab' ? analyseAb(experiment) : null);
	// The bootstrap is seeded from the experiment id, so it is the same on every visit.
	const methods = $derived(experiment?.kind === 'ab' ? abMethods(experiment) : null);
	const abRows = $derived(
		ab && methods
			? [
					{
						label: 'Normal',
						name: 'Difference in means (treatment minus control)',
						method: 'Normal approximation',
						interval: ab.diff
					},
					{
						label: 'Bootstrap',
						name: 'Difference in means, bootstrap interval',
						method: `Percentile bootstrap, ${BOOTSTRAP_RESAMPLES} resamples`,
						interval: methods.bootstrap
					},
					{
						label: 'CUPED',
						name: 'Difference in means, adjusted with the pre-experiment covariate',
						method: 'CUPED, normal approximation',
						interval: methods.cuped
					}
				]
			: []
	);
	const runs = $derived(
		experiment?.kind === 'model-run' ? { experiment, reading: analyseModelRun(experiment) } : null
	);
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

	{#if ab && methods}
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
					rows={abRows.map(({ label, interval }) => ({ label, ...interval }))}
					zero
				/>
				<figcaption>
					One line per method: the line is the 95% interval, the dot is the estimate and the dashed
					line is zero.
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
							<th scope="col">Width</th>
						</tr>
					</thead>
					<tbody>
						{#each abRows as { name, method, interval } (name)}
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
		</div>

		<p data-testid="bootstrap">
			The bootstrap interval comes from {BOOTSTRAP_RESAMPLES} resamples of each arm, drawn with a fixed
			seed, so it is the same on every reload.
		</p>

		<p data-testid="cuped">
			CUPED subtracts the part of the metric that a measurement taken before the experiment already
			explains (coefficient {fmt(methods.cuped.theta)}). Interval width: {fmt(width(ab.diff))}
			unadjusted, {fmt(width(methods.cuped))} adjusted.
		</p>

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
	{:else if runs}
		<p data-testid="verdict">
			{runs.reading.verdict}. This reading pairs the two configurations seed by seed.
		</p>

		<p data-testid="overlap">Read as two separate intervals: {runs.reading.overlap}.</p>

		<div class="scroll">
			<table>
				<caption>Results by seed</caption>
				<thead>
					<tr>
						<th scope="col">Seed</th>
						<th scope="col">Configuration A</th>
						<th scope="col">Configuration B</th>
						<th scope="col">Difference (B minus A)</th>
						<th scope="col">This seed alone</th>
					</tr>
				</thead>
				<tbody>
					{#each runs.experiment.a as result, i (i)}
						<tr>
							<th scope="row">{i + 1}</th>
							<td>{result}</td>
							<td>{runs.experiment.b[i]}</td>
							<td>{runs.reading.diffs[i]}</td>
							<td>{runs.reading.singles[i]}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<p data-testid="disagree">
			{#if runs.reading.disagree === null}
				Seeds that disagree with the verdict from all seeds: not defined.
			{:else}
				{runs.reading.disagree} of 5 seeds, read alone, disagree with the verdict from all seeds.
			{/if}
		</p>

		<div class="pair">
			<figure>
				<IntervalChart
					title="Mean across seeds with its 95% interval"
					rows={[
						{ label: 'A', ...runs.reading.a },
						{ label: 'B', ...runs.reading.b }
					]}
				/>
				<figcaption>
					A and B are the two configurations. The line is the 95% interval across the 5 seeds and
					the dot is the mean.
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
							<th scope="col">Width</th>
						</tr>
					</thead>
					<tbody>
						{#each [runs.reading.a, runs.reading.b] as interval, i (i)}
							<tr>
								<th scope="row">Configuration {i === 0 ? 'A' : 'B'}</th>
								<td>Student t, 4 degrees of freedom</td>
								<td>{fmt(interval.estimate)}</td>
								<td>{fmt(interval.lower)}</td>
								<td>{fmt(interval.upper)}</td>
								<td>{fmt(width(interval))}</td>
							</tr>
						{/each}
						<tr>
							<th scope="row">Paired difference (B minus A)</th>
							<td>Paired, Student t, 4 degrees of freedom</td>
							<td>{fmt(runs.reading.paired.estimate)}</td>
							<td>{fmt(runs.reading.paired.lower)}</td>
							<td>{fmt(runs.reading.paired.upper)}</td>
							<td>{fmt(width(runs.reading.paired))}</td>
						</tr>
					</tbody>
				</table>
			</div>
		</div>

		<div class="pair">
			<figure>
				<IntervalChart
					title="Paired difference with its 95% interval"
					rows={[{ label: 'B minus A', ...runs.reading.paired }]}
					zero
				/>
				<figcaption>
					The line is the 95% interval of the mean difference across the 5 seeds, the dot is the mean
					difference and the dashed line is zero.
				</figcaption>
			</figure>
		</div>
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
