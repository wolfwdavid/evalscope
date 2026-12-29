// The seeded integer stream. This is a copy of the generator's own stream: the generator is
// frozen with the experiment set, so it cannot be changed to export it.

// mulberry32 on 32-bit integers; pick(n) is the next draw modulo n.
export function stream(seed: number): (n: number) => number {
	let a = seed;
	return (n) => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) % n;
	};
}
