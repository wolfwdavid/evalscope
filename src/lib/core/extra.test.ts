import { describe, expect, it } from 'vitest';
import { EXTRA_METRICS, EXTRA_TRUTH } from '../data/extra-truth.ts';
import { EXTRA, EXTRA_SEED, generateExtra } from './extra.ts';
import { EXPERIMENTS, generate } from './generator.ts';

const IDS = ['ab-05', 'ab-08', 'ab-12', 'ab-19', 'ab-21', 'ab-24'];

describe('the extra metrics', () => {
	it('are fixed: the seed, three definitions and six rows of effects', () => {
		expect(EXTRA_SEED).toBe(20270101);
		expect(EXTRA_METRICS).toEqual([
			{ name: 'Time to first action (milliseconds)', base: 400, range: 301 },
			{ name: 'Scroll depth (pixels)', base: 800, range: 501 },
			{ name: 'Revenue per session (cents)', base: 0, range: 251 }
		]);
		expect(EXTRA_TRUTH).toEqual([
			{ id: 'ab-05', effects: [0, 21, 0] },
			{ id: 'ab-08', effects: [9, 0, 7] },
			{ id: 'ab-12', effects: [-13, 0, 20] },
			{ id: 'ab-19', effects: [0, 30, 15] },
			{ id: 'ab-21', effects: [-11, 17, 0] },
			{ id: 'ab-24', effects: [0, 0, 8] }
		]);
	});

	it('cover exactly the six experiments, three metrics each, in order', () => {
		expect(Object.keys(EXTRA)).toEqual(IDS);
		for (const id of IDS) {
			expect(EXTRA[id].map((metric) => metric.name), id).toEqual(
				EXTRA_METRICS.map((metric) => metric.name)
			);
		}
	});

	it('have the arm sizes of the bundled experiment and integer values in range', () => {
		for (const { id, effects } of EXTRA_TRUTH) {
			const e = EXPERIMENTS.find((experiment) => experiment.id === id);
			if (e?.kind !== 'ab') throw new Error(`${id} is not an A/B experiment`);
			EXTRA[id].forEach((metric, i) => {
				const { base, range } = EXTRA_METRICS[i];
				const top = base + 4 * (range - 1);
				expect(metric.control.length, id).toBe(e.control.y.length);
				expect(metric.treatment.length, id).toBe(e.treatment.y.length);
				expect(
					metric.control.every((v) => Number.isInteger(v) && v >= base && v <= top),
					`${id} ${metric.name} control`
				).toBe(true);
				expect(
					metric.treatment.every(
						(v) => Number.isInteger(v) && v >= base + effects[i] && v <= top + effects[i]
					),
					`${id} ${metric.name} treatment`
				).toBe(true);
			});
		}
	});

	it('are the same on every generation and carry no effect', () => {
		expect(generateExtra()).toEqual(EXTRA);
		expect(JSON.stringify(EXTRA)).not.toContain('effect');
	});

	it('leave the bundled experiments untouched', () => {
		expect(EXPERIMENTS).toEqual(generate());
	});

	// Recorded from the first generation.
	it('are pinned by the sum of every value', () => {
		let sum = 0;
		for (const id of IDS) {
			for (const metric of EXTRA[id]) {
				for (const value of [...metric.control, ...metric.treatment]) sum += value;
			}
		}
		expect(sum).toBe(109107329);
	});
});
