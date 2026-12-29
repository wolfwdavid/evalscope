<script lang="ts">
	import { fmt } from '#lib/core/stats.ts';

	type Row = { label: string; estimate: number | null; lower: number | null; upper: number | null };

	let { title, rows, zero = false }: { title: string; rows: Row[]; zero?: boolean } = $props();

	const bottom = $derived(8 + 40 * rows.length);

	// The scale runs from the smallest to the largest number drawn, and holds 0 when asked to.
	const domain = $derived.by(() => {
		const values = rows
			.flatMap((row) => [row.lower, row.upper, row.estimate])
			.filter((value) => value !== null);
		if (zero) values.push(0);
		let lo = values.length ? Math.min(...values) : 0;
		let hi = values.length ? Math.max(...values) : 0;
		if (lo === hi) {
			lo -= 1;
			hi += 1;
		}
		return { lo, hi };
	});

	const top = (i: number) => 8 + 40 * i;
	const x = (value: number) => 16 + ((value - domain.lo) * 288) / (domain.hi - domain.lo);
</script>

<!-- Every mark has its number in the text line above it, so nothing is told by shape or colour alone. -->
<svg role="img" aria-label={title} viewBox="0 0 320 {bottom + 8 + (zero ? 14 : 0)}">
	{#if zero}
		<text x={x(0)} y={bottom + 12} text-anchor="middle">0</text>
	{/if}
	{#each rows as row, i (row.label)}
		<text x="16" y={top(i) + 11}>
			{row.label}: {fmt(row.estimate)}
			{#if row.lower !== null && row.upper !== null}
				({fmt(row.lower)} to {fmt(row.upper)})
			{:else}
				(interval not defined)
			{/if}
		</text>
		{#if zero}
			<!-- Zero is marked beside each row's interval, below its text line, so it crosses no label. -->
			<line class="zero" x1={x(0)} y1={top(i) + 18} x2={x(0)} y2={top(i) + 34} />
		{/if}
		{#if row.estimate !== null && row.lower !== null && row.upper !== null}
			<line x1={x(row.lower)} y1={top(i) + 26} x2={x(row.upper)} y2={top(i) + 26} />
			<line x1={x(row.lower)} y1={top(i) + 21} x2={x(row.lower)} y2={top(i) + 31} />
			<line x1={x(row.upper)} y1={top(i) + 21} x2={x(row.upper)} y2={top(i) + 31} />
			<circle cx={x(row.estimate)} cy={top(i) + 26} r="4" />
		{/if}
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		max-width: 40rem;
	}

	text {
		font-size: 11px;
		fill: var(--text);
	}

	line {
		stroke: var(--text);
		stroke-width: 1.5;
	}

	.zero {
		stroke: var(--border);
		stroke-dasharray: 3 3;
	}

	circle {
		fill: var(--text);
	}
</style>
