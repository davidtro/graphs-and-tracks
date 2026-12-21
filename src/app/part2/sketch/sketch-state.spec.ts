import { describe, it, expect } from 'vitest'
import { SketchState } from './sketch-state'

const line = (axis: 0 | 1 | 2, t0: number, y0: number, t1: number, y1: number) =>
	({ axis, shape: 'line' as const, p0: { t: t0, y: y0 }, p1: { t: t1, y: y1 } })

describe('SketchState', () => {
	it('adds, selects, removes and tracks modification', () => {
		const state = new SketchState()
		const seg = state.add(line(1, 10, 5, 60, 5))
		expect(state.segments()).toHaveLength(1)
		expect(state.modified).toEqual([false, true, false])
		expect(state.attempted()).toEqual([false, true, false])

		state.select(seg.id)
		expect(state.selected()?.id).toBe(seg.id)
		state.removeSelected()
		expect(state.segments()).toHaveLength(0)
		expect(state.selectedId()).toBeNull()
	})

	it('shows one tick per distinct end time across all graphs', () => {
		const state = new SketchState()
		state.add(line(0, 10, 0, 60, 30))
		state.add(line(1, 10, 5, 60, 5))
		state.add(line(1, 60, 5, 120, 5))
		expect(state.ticks()).toEqual([10, 60, 120])
	})

	it('snaps times to existing ticks on other graphs, so the tick marks line up', () => {
		const state = new SketchState()
		state.add(line(0, 10, 0, 60, 30))
		expect(state.snapTime(64)).toBe(60)
		expect(state.snapTime(4)).toBe(10)
		expect(state.snapTime(80)).toBe(80)
		expect(state.snapTime(82.6)).toBe(83)
	})

	it('does not snap a segment to itself', () => {
		const state = new SketchState()
		const seg = state.add(line(0, 10, 0, 60, 30))
		expect(state.snapTime(62, seg.id)).toBe(62)
	})

	it('snaps heights to a neighbouring end point in the same graph only', () => {
		const state = new SketchState()
		state.add(line(1, 10, 20, 60, 20))
		expect(state.snapPoint({ t: 62, y: 22 }, 1)).toEqual({ t: 60, y: 20 })
		expect(state.snapPoint({ t: 62, y: 22 }, 2)).toEqual({ t: 60, y: 22 })
		expect(state.snapPoint({ t: 62, y: 29 }, 1)).toEqual({ t: 60, y: 29 })
	})

	it('keeps points inside the axis limits', () => {
		const state = new SketchState()
		expect(state.snapPoint({ t: 20, y: -10 }, 0).y).toBe(0)
		expect(state.snapPoint({ t: 20, y: 90 }, 1).y).toBe(40)
	})

	it('clear() forgets everything', () => {
		const state = new SketchState()
		state.add(line(0, 10, 0, 60, 30))
		state.clear()
		expect(state.segments()).toEqual([])
		expect(state.modified).toEqual([false, false, false])
	})
})
