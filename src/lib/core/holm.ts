import { diffInterval, mean, variance, type Interval } from './stats.ts';

// The Holm step-down correction for several metrics read on one experiment, from table
// critical values. Verdicts are read from rounded bounds, as everywhere else.

// Two-sided normal critical value for significance level 0.05 divided by the key.
export const Z_HOLM: Record<number, number> = { 1: 1.96, 2: 2.241, 3: 2.394, 4: 2.498, 5: 2.576 };

const NOT_DEFINED = 'Not defined: too little data or no variation';
const NONE = 'Not distinguishable from noise';

// The same texts as the A/B verdict of the experiment pages.
function verdict({ lower, upper }: Interval): string {
	if (lower === null || upper === null) return NOT_DEFINED;
	if (lower > 0) return 'Distinguishable from noise: treatment is higher';
	if (upper < 0) return 'Distinguishable from noise: treatment is lower';
	return NONE;
}

// The absolute difference in means over its standard error, not rounded; null when not defined.
function strength(control: number[], treatment: number[]): number | null {
	const meanC = mean(control);
	const meanT = mean(treatment);
	const varC = variance(control);
	const varT = variance(treatment);
	if (meanC === null || meanT === null || varC === null || varT === null) return null;
	const error = Math.sqrt(varC / control.length + varT / treatment.length);
	if (error === 0) return null;
	const gap = meanT - meanC;
	return (gap < 0 ? -gap : gap) / error;
}

export function holm(
	metrics: { name: string; control: number[]; treatment: number[] }[]
): { name: string; diff: Interval; unadjusted: string; adjusted: string; differs: boolean }[] {
	const adjusted = metrics.map(() => NOT_DEFINED);
	// The family: the metrics with a defined strength, strongest first (ties in the order given).
	const family = metrics
		.map(({ control, treatment }, index) => ({ index, strength: strength(control, treatment) }))
		.filter((entry): entry is { index: number; strength: number } => entry.strength !== null)
		.sort((p, q) => q.strength - p.strength);
	const m = family.length;
	if (m <= 5) {
		let stopped = false;
		family.forEach(({ index }, step) => {
			if (!stopped) {
				const { control, treatment } = metrics[index];
				adjusted[index] = verdict(diffInterval(control, treatment, Z_HOLM[m - step]));
				// The first metric that fails ends the procedure for every weaker one.
				stopped = adjusted[index] === NONE || adjusted[index] === NOT_DEFINED;
			} else adjusted[index] = NONE;
		});
	}
	return metrics.map(({ name, control, treatment }, index) => {
		const diff = diffInterval(control, treatment);
		const unadjusted = verdict(diff);
		return { name, diff, unadjusted, adjusted: adjusted[index], differs: unadjusted !== adjusted[index] };
	});
}
