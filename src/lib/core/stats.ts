// Hand-written statistics: add, subtract, multiply, divide and Math.sqrt only, with critical
// values from the constants below, so every machine gets the same numbers. A value that
// cannot be computed is null, never 0.

// Two-sided 95% critical value of the normal distribution.
export const Z_95 = 1.96;
// Chi-square critical value, 1 degree of freedom, significance level 0.001.
export const CHI2_1DF_001 = 10.828;
// Student t, 0.975 quantile, by degrees of freedom.
export const T_975: Record<number, number> = {
	1: 12.706,
	2: 4.303,
	3: 3.182,
	4: 2.776,
	5: 2.571,
	6: 2.447,
	7: 2.365,
	8: 2.306,
	9: 2.262,
	10: 2.228
};

export type Interval = { estimate: number | null; lower: number | null; upper: number | null };

// The + 0 turns negative zero into zero.
export function round2(x: number): number {
	return Math.round(x * 100) / 100 + 0;
}

export function fmt(x: number | null): string {
	return x === null ? 'not defined' : x.toFixed(2);
}

export function mean(v: number[]): number | null {
	if (v.length === 0) return null;
	let sum = 0;
	for (const value of v) sum += value;
	return sum / v.length;
}

// Sample variance (divisor n - 1).
export function variance(v: number[]): number | null {
	const m = mean(v);
	if (m === null || v.length < 2) return null;
	let sum = 0;
	for (const value of v) sum += (value - m) * (value - m);
	return sum / (v.length - 1);
}

// Rounds the estimate and both bounds; no bounds without a positive half-width.
function around(estimate: number, half: number | null): Interval {
	if (half === null || half === 0) return { estimate: round2(estimate), lower: null, upper: null };
	return {
		estimate: round2(estimate),
		lower: round2(estimate - half),
		upper: round2(estimate + half)
	};
}

// Difference in means, treatment minus control, with a 95% interval by normal approximation.
export function diffInterval(control: number[], treatment: number[]): Interval {
	const meanC = mean(control);
	const meanT = mean(treatment);
	if (meanC === null || meanT === null) return { estimate: null, lower: null, upper: null };
	const varC = variance(control);
	const varT = variance(treatment);
	const half =
		varC === null || varT === null
			? null
			: Z_95 * Math.sqrt(varC / control.length + varT / treatment.length);
	return around(meanT - meanC, half);
}

// Mean with a 95% interval from Student t at n - 1 degrees of freedom.
export function meanInterval(v: number[]): Interval {
	const m = mean(v);
	if (m === null) return { estimate: null, lower: null, upper: null };
	const s2 = variance(v);
	const t: number | undefined = T_975[v.length - 1];
	return around(m, s2 === null || t === undefined ? null : t * Math.sqrt(s2 / v.length));
}

// Sample-ratio check against an intended 50% / 50% split.
export function srm(
	nControl: number,
	nTreatment: number
): { controlPct: number | null; treatmentPct: number | null; chi2: number | null; pass: boolean | null } {
	const total = nControl + nTreatment;
	if (total === 0) return { controlPct: null, treatmentPct: null, chi2: null, pass: null };
	const gap = (nControl - nTreatment) * (nControl - nTreatment);
	return {
		controlPct: round2((100 * nControl) / total),
		treatmentPct: round2((100 * nTreatment) / total),
		chi2: round2(gap / total),
		// CHI2_1DF_001 times 1000, so the comparison is between integers.
		pass: !(gap * 1000 > 10828 * total)
	};
}
