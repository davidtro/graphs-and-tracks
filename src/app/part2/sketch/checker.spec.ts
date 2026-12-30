import { describe, it, expect } from 'vitest'
import { PART2_CHALLENGES } from '../../shared/challenges'
import { PART2_EXAMPLES } from '../examples'
import { MotionEvents, deriveMotionEvents } from '../motion-events'
import { judge } from './checker'
import { GraphRecord, K } from './geometry'

type Graphs = [GraphRecord[], GraphRecord[], GraphRecord[]]

/**
 * Builds the sketch a perfect student would draw for a motion: one segment per section,
 * scaled into the editor's reference units.
 */
function idealGraphs(events: MotionEvents): Graphs {
	const tEnd = events.sections[events.sections.length - 1].end.t
	const ts = 120 / tEnd // reference time units per second
	const T = (t: number) => Math.round(10 + t * ts)

	const POS = 0.16
	const VEL = 40 / 60
	const ACC = 1

	const xs: GraphRecord[] = []
	const vs: GraphRecord[] = []
	const as: GraphRecord[] = []

	events.sections.forEach((sec, i) => {
		const id = i + 1
		const ti = T(sec.start.t)
		const tf = T(sec.end.t)
		const a = sec.start.a

		const base = { ti, tf, id }

		xs.push({
			...base, axis: 0,
			shape: a === 0 ? 'line' : 'parabola',
			yi: Math.round(sec.start.s * POS),
			yf: Math.round(sec.end.s * POS),
			slopeI: Math.round(sec.start.v * POS / ts * K),
			slopeF: Math.round(sec.end.v * POS / ts * K),
			curvature: a * POS / (ts * ts) // second derivative, as in a real record
		})
		vs.push({
			...base, axis: 1, shape: 'line',
			yi: Math.round(sec.start.v * VEL),
			yf: Math.round(sec.end.v * VEL),
			slopeI: Math.round(a * VEL / ts * K),
			slopeF: Math.round(a * VEL / ts * K),
			curvature: 0
		})
		as.push({
			...base, axis: 2, shape: 'line',
			yi: Math.round(a * ACC), yf: Math.round(a * ACC),
			slopeI: 0, slopeF: 0, curvature: 0
		})
	})

	return [xs, vs, as]
}

const run = (graphs: Graphs, events: MotionEvents, modified: [boolean, boolean, boolean] = [true, true, true]) =>
	judge({ events, graphs, modified: [...modified] as [boolean, boolean, boolean], random: () => 0 })

const text = (f: ReturnType<typeof run>) => f.messages.map(m => m.text).join(' | ')

describe('checker: perfect sketches for the challenges', () => {
	PART2_CHALLENGES.forEach(c => {
		it(`${c.name} is judged correct`, () => {
			const events = deriveMotionEvents(c.setup)
			const feedback = run(idealGraphs(events), events)
			expect(feedback.correct, text(feedback)).toEqual([true, true, true])
			expect(feedback.complete).toBe(true)
		})
	})
})

describe('checker: perfect sketches', () => {
	PART2_EXAMPLES.forEach((setup, n) => {
		it(`example ${n + 1} is judged correct`, () => {
			const events = deriveMotionEvents(setup)
			const feedback = run(idealGraphs(events), events)
			expect(text(feedback)).toContain('Congratulations')
			expect(feedback.correct).toEqual([true, true, true])
			expect(feedback.complete).toBe(true)
		})
	})
})

describe('checker: feedback for mistakes', () => {
	const events1 = deriveMotionEvents(PART2_EXAMPLES[0]) // ball rolls left at steady speed
	const events4 = deriveMotionEvents(PART2_EXAMPLES[3]) // steady, turns around, steady

	it('suggests sketching when nothing has been drawn', () => {
		const f = run([[], [], []], events1)
		expect(text(f)).toBe('Try sketching a graph of the motion.')
	})

	it('flags a position line sloping the wrong way', () => {
		const g = idealGraphs(events1)
		g[0][0] = { ...g[0][0], slopeI: -g[0][0].slopeI, slopeF: -g[0][0].slopeF }
		const f = run(g, events1)
		expect(f.correct[0]).toBe(false)
		expect(text(f)).toContain('You show the ball moving toward the right.')
		expect(f.highlightId).toBe(1)
	})

	it('wants one more segment when one is missing', () => {
		const g = idealGraphs(events4)
		g[0].pop()
		const f = run(g, events4)
		expect(text(f)).toContain('You need to add one segment to your s vs. t graph.')
	})

	it('reports too many segments', () => {
		const g = idealGraphs(events1)
		const last = g[0][g[0].length - 1]
		g[0].push({ ...last, id: 99, ti: last.tf, tf: last.tf + 10, yi: last.yf, yf: last.yf, slopeI: last.slopeF, shape: 'line' })
		const f = run(g, events1)
		expect(text(f)).toContain('You need to remove one segment from your s vs. t graph.')
	})

	it('praises a correct position graph and asks for the velocity graph', () => {
		const g = idealGraphs(events1)
		const f = run([g[0], [], []], events1)
		expect(text(f)).toContain('Your position vs. time graph is correct.')
		expect(text(f)).toContain('Try sketching the velocity vs. time graph.')
		expect(f.correct).toEqual([true, false, false])
	})

	it('only praises graphs that changed since the last check', () => {
		const g = idealGraphs(events1)
		const f = run([g[0], [], []], events1, [false, false, false])
		expect(text(f)).not.toContain('is correct')
	})

	it('detects times that do not line up between graphs', () => {
		const g = idealGraphs(events4)
		g[1][1] = { ...g[1][1], ti: g[1][1].ti + 9 }
		g[1][0] = { ...g[1][0], tf: g[1][0].tf + 9 }
		const f = run(g, events4)
		expect(text(f)).toContain('tick marks line up')
		expect(f.correct).toEqual([true, false, false])
	})

	it('detects an abrupt jump in the velocity graph', () => {
		const g = idealGraphs(events4)
		g[1][1] = { ...g[1][1], yi: g[1][1].yi + 25 }
		const f = run(g, events4)
		expect(text(f)).toContain('abrupt change in v between the first and second segments')
	})

	it('detects a kink in the position graph', () => {
		const g = idealGraphs(events4)
		g[0][1] = { ...g[0][1], slopeI: g[0][1].slopeI + 6000 }
		const f = run(g, events4)
		expect(text(f)).toContain('kink between the first and second segments')
	})

	it('says a changing acceleration is not what the track gives', () => {
		const g = idealGraphs(events1)
		g[2][0] = { ...g[2][0], slopeI: 400, yf: g[2][0].yi + 20 }
		const f = run(g, events1)
		expect(text(f)).toContain('changing acceleration')
	})

	it('accepts a full parabola cut at, or very near, its vertex as starting from rest', () => {
		const ev = deriveMotionEvents(PART2_EXAMPLES[1]) // starts at rest, speeds up
		for (const offset of [0, 2, -2]) {
			const g = idealGraphs(ev)
			const x = g[0][0]
			// the cut falls `offset` time units from the vertex: a small slope at the start
			const slope = Math.round(x.curvature * offset * K)
			g[0][0] = { ...x, slopeI: slope, slopeF: x.slopeF + slope }
			expect(text(run(g, ev))).not.toContain('non-zero velocity')
		}
		// far from the vertex it still counts as moving at the start
		const g = idealGraphs(ev)
		const x = g[0][0]
		g[0][0] = { ...x, slopeI: Math.round(x.curvature * 30 * K), slopeF: x.slopeF + Math.round(x.curvature * 30 * K) }
		expect(text(run(g, ev))).toContain('non-zero velocity')
	})

	it('accepts a nearly horizontal velocity line for steady motion', () => {
		const g = idealGraphs(events1)
		const v = g[1][0]
		g[1][0] = { ...v, yf: v.yi + 3, slopeI: 100, slopeF: 100 }
		const f = run(g, events1)
		expect(f.correct[1]).toBe(true)
	})

	it('does not call a later segment the first one when the first segment is missing', () => {
		const g = idealGraphs(events4)
		g[1] = g[1].slice(1) // student left out the first section of the v graph
		const f = run(g, events4)
		expect(f.correct[1]).toBe(false)
		expect(text(f)).not.toContain('first segment')
		expect(text(f)).toContain('add one segment')
	})

	it('numbers a wrong segment by the time interval it occupies', () => {
		const g = idealGraphs(events4)
		g[1] = g[1].slice(1)
		g[1][0] = { ...g[1][0], yi: 20, yf: 20, slopeI: 0, slopeF: 0 } // flat where the ball turns around
		const f = run(g, events4)
		expect(text(f)).toContain('second')
	})
})
