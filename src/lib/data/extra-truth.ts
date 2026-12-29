// The extra metrics of the six multi-metric experiments and their true effects. Only extra.ts
// reads this file. The effects were fixed before any of these metrics was generated.

// A unit's value is the base plus four draws from 0 to range - 1, plus the effect when treated.
export const EXTRA_METRICS: readonly { name: string; base: number; range: number }[] = [
	{ name: 'Time to first action (milliseconds)', base: 400, range: 301 },
	{ name: 'Scroll depth (pixels)', base: 800, range: 501 },
	{ name: 'Revenue per session (cents)', base: 0, range: 251 }
];

// effects[i] belongs to EXTRA_METRICS[i].
export const EXTRA_TRUTH: readonly { id: string; effects: readonly number[] }[] = [
	{ id: 'ab-05', effects: [0, 21, 0] },
	{ id: 'ab-08', effects: [9, 0, 7] },
	{ id: 'ab-12', effects: [-13, 0, 20] },
	{ id: 'ab-19', effects: [0, 30, 15] },
	{ id: 'ab-21', effects: [-11, 17, 0] },
	{ id: 'ab-24', effects: [0, 0, 8] }
];
