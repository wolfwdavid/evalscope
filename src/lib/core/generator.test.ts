import { describe, expect, it } from 'vitest';
import { AB_TRUTH, MODEL_RUN_TRUTH } from '../data/truth.ts';
import {
	EXPERIMENTS,
	generate,
	type AbExperiment,
	type ModelRunExperiment
} from './generator.ts';

const all = generate();
const abs = all.filter((e): e is AbExperiment => e.kind === 'ab');
const runs = all.filter((e): e is ModelRunExperiment => e.kind === 'model-run');
const sum = (v: number[]) => v.reduce((total, value) => total + value, 0);
const HIDDEN = ['effect', 'diff', 'share', 'base', 'units'];

describe('the truth tables', () => {
	it('have the fixed shape', () => {
		expect(AB_TRUTH).toHaveLength(24);
		expect(MODEL_RUN_TRUTH).toHaveLength(12);
		expect(AB_TRUTH.filter((row) => row.effect === 0)).toHaveLength(9);
		expect(AB_TRUTH.filter((row) => row.share === 56)).toHaveLength(3);
		expect(AB_TRUTH.filter((row) => row.share === 50)).toHaveLength(21);
		expect(MODEL_RUN_TRUTH.filter((row) => row.diff === 0)).toHaveLength(4);
	});
});

describe('generate', () => {
	it('returns the 36 experiments in order with the names of the truth tables', () => {
		const pad = (n: number) => String(n).padStart(2, '0');
		expect(all.map((e) => e.id)).toEqual([
			...Array.from({ length: 24 }, (_, i) => `ab-${pad(i + 1)}`),
			...Array.from({ length: 12 }, (_, i) => `mr-${pad(i + 1)}`)
		]);
		expect(all.map((e) => e.name)).toEqual([...AB_TRUTH, ...MODEL_RUN_TRUTH].map((row) => row.name));
		expect(abs).toHaveLength(24);
		expect(runs).toHaveLength(12);
	});

	it('gives the same set on every call', () => {
		expect(generate()).toEqual(all);
		expect(EXPERIMENTS).toEqual(all);
	});

	it('fills each A/B arm within the fixed sizes and ranges', () => {
		const isInt = (value: number) => Number.isInteger(value);
		let total = 0;
		abs.forEach((e, i) => {
			const { units, effect } = AB_TRUTH[i];
			expect(e.control.y.length + e.treatment.y.length, e.id).toBe(units);
			total += units;
			for (const arm of [e.control, e.treatment]) {
				expect(arm.x.length, e.id).toBe(arm.y.length);
				expect(arm.y.length, e.id).toBeGreaterThanOrEqual(200);
				expect(arm.y.length, e.id).toBeLessThanOrEqual(5000);
				expect(
					arm.x.every((x) => isInt(x) && x >= 0 && x <= 200),
					e.id
				).toBe(true);
				expect(
					arm.y.every(
						(y) => isInt(y) && y >= 60 + Math.min(0, effect) && y <= 420 + Math.max(0, effect)
					),
					e.id
				).toBe(true);
			}
		});
		expect(total).toBe(95500);
	});

	it('makes the covariate move with the metric in every A/B arm', () => {
		for (const e of abs) {
			for (const arm of [e.control, e.treatment]) {
				const meanX = sum(arm.x) / arm.x.length;
				const meanY = sum(arm.y) / arm.y.length;
				expect(sum(arm.x.map((x, i) => (x - meanX) * (arm.y[i] - meanY))), e.id).toBeGreaterThan(0);
			}
		}
	});

	it('gives each model-run configuration 5 integers within the fixed range', () => {
		runs.forEach((e, i) => {
			const { base, diff } = MODEL_RUN_TRUTH[i];
			for (const values of [e.a, e.b]) {
				expect(values, e.id).toHaveLength(5);
				expect(
					values.every(
						(value) =>
							Number.isInteger(value) &&
							value >= base + Math.min(0, diff) - 160 &&
							value <= base + Math.max(0, diff) + 160
					),
					e.id
				).toBe(true);
			}
		});
	});

	it('lets no true effect out', () => {
		for (const e of abs) {
			for (const object of [e, e.control, e.treatment]) {
				for (const key of HIDDEN) expect(Object.hasOwn(object, key), `${e.id} ${key}`).toBe(false);
			}
		}
		for (const e of runs) {
			for (const key of HIDDEN) expect(Object.hasOwn(e, key), `${e.id} ${key}`).toBe(false);
		}
	});

	// These literals pin the generator. They were recorded once from its first run and are
	// never edited to make a later change pass.
	it('is pinned', () => {
		const first = abs[0];
		expect(first.id).toBe('ab-01');
		expect([first.control.y.length, first.treatment.y.length]).toEqual(PIN.sizes);
		expect(first.control.y.slice(0, 5)).toEqual(PIN.controlY);
		expect(first.control.x.slice(0, 5)).toEqual(PIN.controlX);
		expect(first.treatment.y.slice(0, 5)).toEqual(PIN.treatmentY);
		expect(first.treatment.x.slice(0, 5)).toEqual(PIN.treatmentX);
		const last = runs[11];
		expect(last.id).toBe('mr-12');
		expect(last.a).toEqual(PIN.a);
		expect(last.b).toEqual(PIN.b);
		expect(sum(abs.map((e) => sum(e.control.y) + sum(e.treatment.y)))).toBe(PIN.sumY);
	});
});

const PIN = {
	sizes: [310, 290],
	controlY: [235, 307, 246, 277, 165],
	controlX: [127, 134, 125, 136, 56],
	treatmentY: [276, 215, 211, 258, 209],
	treatmentX: [106, 72, 101, 117, 66],
	a: [8945, 8940, 8990, 8955, 8946],
	b: [9017, 9006, 9049, 9037, 9061],
	sumY: 23030012
};
