import { describe, it, expect } from 'vitest'
import { ABS, K, Segment, fitFreehand, handlesOf, recordsFor, rangeOf, slopeAt, toRecord, valueAt } from './geometry'

const seg = (over: Partial<Segment>): Segment => ({
	id: 1, axis: 1, shape: 'line', p0: { t: 10, y: 0 }, p1: { t: 60, y: 20 }, ...over
})

describe('sketch geometry', () => {
	it('computes a line record with its slope', () => {
		const r = toRecord(seg({}))
		expect(r).toMatchObject({ shape: 'line', ti: 10, yi: 0, tf: 60, yf: 20, slopeI: 0.4 * K })
	})

	it('normalizes a line drawn right to left into time order', () => {
		const r = toRecord(seg({ p0: { t: 60, y: 20 }, p1: { t: 10, y: 0 } }))
		expect(r).toMatchObject({ ti: 10, yi: 0, tf: 60, yf: 20 })
	})

	it('half parabola has zero slope at its vertex corner and passes through the other corner', () => {
		const half = seg({ shape: 'half', p0: { t: 10, y: 0 }, p1: { t: 60, y: 25 } })
		expect(slopeAt(half, 10)).toBeCloseTo(0)
		expect(valueAt(half, 60)).toBeCloseTo(25)
		const r = toRecord(half)
		expect(r).toMatchObject({ shape: 'halfparab', slopeI: 0 })
		expect(r.slopeF).toBe(Math.round(2 * 25 / 50 * K))
		expect(r.curvature).toBeGreaterThan(0)
	})

	it('half parabola with vertex on the right has zero final slope', () => {
		const half = seg({ shape: 'half', p0: { t: 60, y: 0 }, p1: { t: 10, y: 25 } })
		const r = toRecord(half)
		expect(r.ti).toBe(10)
		expect(r.slopeF).toBe(0)
		expect(r.slopeI).toBeLessThan(0)
	})

	it('full parabola has its vertex in the middle and end points at the first corner height', () => {
		const p = seg({ shape: 'parab', p0: { t: 20, y: 10 }, p1: { t: 100, y: 40 } })
		expect(valueAt(p, 60)).toBeCloseTo(40)
		expect(valueAt(p, 20)).toBeCloseTo(10)
		expect(valueAt(p, 100)).toBeCloseTo(10)
		const r = toRecord(p)
		expect(r.slopeI).toBeGreaterThan(0)
		expect(r.slopeF).toBe(-r.slopeI)
		expect(r.curvature).toBeLessThan(0) // opens downward
	})

	it('clipping limits the record to the kept range', () => {
		const p = seg({ shape: 'parab', p0: { t: 20, y: 10 }, p1: { t: 100, y: 40 }, clip: [60, 100] })
		expect(rangeOf(p)).toEqual([60, 100])
		const r = toRecord(p)
		expect(r.ti).toBe(60)
		expect(r.slopeI).toBe(0)
	})

	it('records are sorted in time order per axis', () => {
		const list = [
			seg({ id: 1, p0: { t: 70, y: 0 }, p1: { t: 120, y: 0 } }),
			seg({ id: 2, p0: { t: 10, y: 0 }, p1: { t: 70, y: 0 } }),
			seg({ id: 3, axis: 2 })
		]
		expect(recordsFor(list, 1).map(r => r.id)).toEqual([2, 1])
		expect(recordsFor(list, 2).map(r => r.id)).toEqual([3])
	})

	it('a freehand parabola-like stroke becomes a parabola through its end points', () => {
		const pts = []
		for (let t = 20; t <= 100; t += 2) { pts.push({ t, y: 14 + 0.01 * (t - 60) ** 2 }) }
		const fit = fitFreehand(pts, 0, 7)!
		expect(fit.shape).toBe('parab')
		const [a, b] = rangeOf(fit)
		expect(a).toBeCloseTo(20)
		expect(b).toBeCloseTo(100)
		// the initial slope comes from a secant over the first 10+ units, as in the original program
		expect(Math.abs(valueAt(fit, 60) - 14)).toBeLessThan(3)
		expect(valueAt(fit, 20)).toBeCloseTo(pts[0].y, 0)
	})

	it('a nearly straight freehand stroke becomes a line; a tiny one is ignored', () => {
		const straight = Array.from({ length: 30 }, (_, i) => ({ t: 10 + i * 3, y: 5 + i }))
		expect(fitFreehand(straight, 1, 1)?.shape).toBe('line')
		expect(fitFreehand([{ t: 5, y: 5 }, { t: 7, y: 6 }], 1, 2)).toBeNull()
	})

	it('offers nine handles on a curve (one big) and three on a line', () => {
		expect(handlesOf(seg({ shape: 'half' }))).toHaveLength(9)
		expect(handlesOf(seg({ shape: 'half' })).filter(h => h.big)).toHaveLength(1)
		expect(handlesOf(seg({}))).toHaveLength(3)
	})

	it('keeps the reference time axis at 142 units', () => {
		expect(ABS).toBe(142)
	})
})
