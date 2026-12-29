<script lang="ts">
	import { resolve } from '$app/paths';
	import { verdictOf } from '#lib/core/analysis.ts';
	import { EXPERIMENTS } from '#lib/core/generator.ts';
	import { announce } from '#lib/ui/status.svelte.ts';

	// Which verdict filter a verdict belongs to.
	function group(verdict: string): string {
		if (verdict.endsWith('is higher')) return 'higher';
		if (verdict.endsWith('is lower')) return 'lower';
		return verdict === 'Not distinguishable from noise' ? 'none' : 'undefined';
	}

	const list = EXPERIMENTS.map((experiment) => ({ experiment, ...verdictOf(experiment) }));

	// The filters live in the page only: not in the address, not stored.
	let kind = $state('all');
	let verdictGroup = $state('all');
	const shown = $derived(
		list.filter(
			({ experiment, verdict }) =>
				(kind === 'all' || experiment.kind === kind) &&
				(verdictGroup === 'all' || group(verdict) === verdictGroup)
		)
	);
	const count = $derived(`Showing ${shown.length} of ${list.length} experiments.`);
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

<p class="filters">
	<label>
		Kind
		<select
			value={kind}
			onchange={(event) => {
				kind = event.currentTarget.value;
				void announce(count);
			}}
		>
			<option value="all">All kinds</option>
			<option value="ab">A/B test</option>
			<option value="model-run">Model runs</option>
		</select>
	</label>
	<label>
		Verdict
		<select
			value={verdictGroup}
			onchange={(event) => {
				verdictGroup = event.currentTarget.value;
				void announce(count);
			}}
		>
			<option value="all">All verdicts</option>
			<option value="higher">Distinguishable: higher</option>
			<option value="lower">Distinguishable: lower</option>
			<option value="none">Not distinguishable from noise</option>
			<option value="undefined">Not defined</option>
		</select>
	</label>
</p>

<p data-testid="count">{count}</p>

{#if shown.length === 0}
	<p>No experiments match these filters.</p>
{/if}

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
			{#each shown as { experiment, verdict, warning } (experiment.id)}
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

<style>
	/* The two filters sit side by side and wrap on a narrow screen. */
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
	}
</style>
