import { describe, expect, it } from 'vitest';
import { EXPERIMENTS, SEED } from './generator.ts';
import { stream } from './random.ts';

describe('stream', () => {
	it('gives the same 1,000 draws from the same seed', () => {
		const one = stream(7);
		const two = stream(7);
		for (let i = 0; i < 1000; i += 1) expect(one(1000)).toBe(two(1000));
	});

	it('gives different draws from different seeds', () => {
		const one = stream(7);
		const two = stream(8);
		const first = Array.from({ length: 10 }, () => one(1000000));
		const second = Array.from({ length: 10 }, () => two(1000000));
		expect(first).not.toEqual(second);
	});

	it('draws integers from 0 to n - 1', () => {
		const pick = stream(11);
		for (const n of [2, 51, 100]) {
			for (let i = 0; i < 1000; i += 1) {
				const draw = pick(n);
				expect(Number.isInteger(draw)).toBe(true);
				expect(draw).toBeGreaterThanOrEqual(0);
				expect(draw).toBeLessThan(n);
			}
		}
	});

	// One A/B unit is 9 draws: the assignment, four for the covariate, four for the noise.
	it('is the stream the generator uses', () => {
		const pick = stream(SEED);
		const covariates: number[] = [];
		for (let unit = 0; unit < 600; unit += 1) {
			pick(100);
			covariates.push(pick(51) + pick(51) + pick(51) + pick(51));
			for (let i = 0; i < 4; i += 1) pick(41);
		}
		const first = EXPERIMENTS[0];
		if (first.kind !== 'ab') throw new Error('the first experiment is an A/B test');
		const bundled = [...first.control.x, ...first.treatment.x];
		expect(bundled).toHaveLength(600);
		const ascending = (p: number, q: number) => p - q;
		expect(covariates.sort(ascending)).toEqual(bundled.sort(ascending));
	});
});
