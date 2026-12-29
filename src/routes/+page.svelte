<script lang="ts">
	import { resolve } from '$app/paths';
	import { verdictOf } from '#lib/core/analysis.ts';
	import { EXPERIMENTS } from '#lib/core/generator.ts';

	const list = EXPERIMENTS.map((experiment) => ({ experiment, ...verdictOf(experiment) }));
</script>

<svelte:head>
	<title>Experiments - evalscope</title>
</svelte:head>

<h1>Experiments</h1>

<p>
	All data on this page is invented. The 36 experiments (24 A/B tests and 12 model-run comparisons)
	are generated in the page from a fixed seed.
</p>

<p>
	How to read the verdict: for an A/B test, it says whether the 95% interval of the difference in
	means (normal approximation) excludes zero. For model runs, it says whether the 95% interval
	of the paired difference between the two configurations across 5 seeds excludes zero.
</p>

<div class="scroll">
	<table>
		<caption>Experiments</caption>
		<thead>
			<tr>
				<th scope="col">Experiment</th>
				<th scope="col">Kind</th>
				<th scope="col">Verdict</th>
			</tr>
		</thead>
		<tbody>
			{#each list as { experiment, verdict, warning } (experiment.id)}
				<tr>
					<th scope="row">
						<a href={resolve('/experiments/[id]', { id: experiment.id })}>{experiment.name}</a>
					</th>
					<td>{experiment.kind === 'ab' ? 'A/B test' : 'Model runs'}</td>
					<td>{verdict}{#if warning}. {warning}.{/if}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
