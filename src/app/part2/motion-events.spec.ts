import { describe, it, expect } from 'vitest'
import { PART2_EXAMPLES } from './examples'
import { buildDescription, deriveMotionEvents } from './motion-events'

const kinds = (n: number) => deriveMotionEvents(PART2_EXAMPLES[n - 1]).sections.map(s => s.kind)

describe('Part II motion events', () => {
	it('example 1: ball rolls left at a steady speed', () => {
		expect(kinds(1)).toEqual(['steady'])
	})

	it('example 4: steady, turns around on the incline, steady the other way', () => {
		expect(kinds(4)).toEqual(['steady', 'turns', 'steady'])
		const text = buildDescription(deriveMotionEvents(PART2_EXAMPLES[3]))
		expect(text).toContain('(1) travels at a steady speed, then, (2) slows down')
		expect(text).toContain('and finally, (3) travels at a steady speed')
	})

	it('example 5: turns around on the incline, then rolls steadily to the right', () => {
		expect(kinds(5)).toEqual(['turns', 'steady'])
	})

	it('describes the starting condition like the original program', () => {
		expect(buildDescription(deriveMotionEvents(PART2_EXAMPLES[4])))
			.toMatch(/^The ball starts on the left and moves to the left\.  It \(1\)/)
	})

	it('every example yields consecutive sections with matching boundaries', () => {
		for (const setup of PART2_EXAMPLES) {
			const { sections } = deriveMotionEvents(setup)
			expect(sections.length).toBeGreaterThan(0)
			for (let i = 1; i < sections.length; i++) {
				expect(sections[i].start.t).toBeCloseTo(sections[i - 1].end.t, 9)
				expect(sections[i].start.s).toBeCloseTo(sections[i - 1].end.s, 9)
			}
		}
	})
})
