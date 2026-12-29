<script lang="ts">
	import {
		commas,
		coverageCell,
		falsePositiveCell,
		powerCell,
		type Results
	} from '#lib/core/grading.ts';
	import file from '#lib/data/results.json';

	// The committed measurement. Nothing is computed here except the texts around the counts.
	const results: Results = file;
	const { ab, paired } = results.design;
	const abMethods = results.methods.filter((method) => method.id !== 'paired');
	const pairedMethods = results.methods.filter((method) => method.id === 'paired');

	// "0, 5 and 10".
	const listed = (values: number[]) =>
		`${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`;
	const nonZero = (values: number[]) => values.filter((value) => value !== 0);
</script>

<svelte:head>
	<title>Calibration - evalscope</title>
</svelte:head>

<h1>Calibration</h1>

<p>All data on this page is invented.</p>

<p>
	The experiment pages give 95% intervals. This page checks the methods behind them on simulated
	experiments whose true effect is known, and counts how often each interval contains it.
</p>

<p data-testid="design-ab">
	{commas(ab.experiments)} simulated A/B experiments at each true effect of {listed(ab.effects)}
	seconds, with {commas(ab.perArm)} units in each arm, drawn from the same model as the bundled experiments
	on a separate seeded stream. The 36 bundled experiments are not used here.
</p>

<p data-testid="design-bootstrap">
	The bootstrap uses {commas(ab.bootstrapResamples)} resamples.
	{#if ab.bootstrapExperiments < ab.experiments}
		To keep the check fast it was run on the first {commas(ab.bootstrapExperiments)} experiments of each
		set, so its denominators are smaller.
	{/if}
</p>

<p data-testid="design-paired">
	{commas(paired.comparisons)} simulated comparisons of two configurations across {paired.seeds}
	seeds at each true difference of {listed(paired.differences)} basis points.
</p>

<div class="scroll">
	<table>
		<caption>A/B interval methods</caption>
		<thead>
			<tr>
				<th scope="col">Method</th>
				<th scope="col">Intervals containing the true effect</th>
				<th scope="col">False positives at zero effect</th>
				{#each nonZero(ab.effects) as effect (effect)}
					<th scope="col">Power at +{effect} seconds</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each abMethods as method (method.id)}
				<tr>
					<th scope="row">{method.name}</th>
					<td>{coverageCell(method)}</td>
					{#each method.sets as set (set.effect)}
						<td>{set.effect === 0 ? falsePositiveCell(set) : powerCell(set)}</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<div class="scroll">
	<table>
		<caption>Across-seed paired interval</caption>
		<thead>
			<tr>
				<th scope="col">Method</th>
				<th scope="col">Intervals containing the true difference</th>
				<th scope="col">False positives at zero difference</th>
				{#each nonZero(paired.differences) as difference (difference)}
					<th scope="col">Power at +{difference} basis points</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each pairedMethods as method (method.id)}
				<tr>
					<th scope="row">{method.name}</th>
					<td>{coverageCell(method)}</td>
					{#each method.sets as set (set.effect)}
						<td>{set.effect === 0 ? falsePositiveCell(set) : powerCell(set)}</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<p data-testid="reading">
	How to read the numbers. An interval counts as containing the true effect when the effect lies
	between its rounded bounds, ends included. A false positive is an interval that excludes zero when
	the true effect is zero. Power is the share of intervals that exclude zero when the true effect is
	not zero; it has no pass mark, because it depends on the size of the effect. A correct 95% method
	contains the truth in 95% of experiments on average, and the range beside each count is two
	standard errors either side of that for the number of experiments run.
</p>

<p data-testid="source">
	These numbers are read from a results file committed with the code. A test reruns the whole
	simulation and fails when the file differs. This page does not rerun it. Nothing was changed after
	the first run.
</p>
