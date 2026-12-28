import { describe, it, expect } from 'vitest'
import { clipSegment, dragHandle, moveSegment, restoreSegment } from './editing'
import { Segment, T_MIN, rangeOf } from './geometry'

const snap = { time: (t: number) => Math.round(t), point: (p: { t: number, y: number }) => ({ t: Math.round(p.t), y: p.y }) }

const parab: Segment = { id: 1, axis: 1, shape: 'parab', p0: { t: 20, y: 10 }, p1: { t: 100, y: 30 } }
const line: Segment = { id: 2, axis: 1, shape: 'line', p0: { t: 20, y: 0 }, p1: { t: 60, y: 10 } }

describe('segment editing', () => {
	it('lets a curve slide left of the axis, but only so far', () => {
		const moved = moveSegment(parab, -30, 0, snap)
		expect(moved.p0.t).toBe(-10)
		expect(moveSegment(parab, -500, 0, snap).p0.t).toBe(T_MIN + 3)
	})

	it('cuts a curve at the axis that starts left of it', () => {
		const half: Segment = { id: 3, axis: 0, shape: 'half', p0: { t: -15, y: 60 }, p1: { t: 60, y: 10 } }
		const cut = clipSegment(half, -18, 0, snap)
		expect(rangeOf(cut)).toEqual([0, 60])
	})

	it('a cut near the end still takes place when snapping would hide it', () => {
		const half: Segment = { id: 3, axis: 0, shape: 'half', p0: { t: 0, y: 60 }, p1: { t: 60, y: 10 } }
		const stuck = { ...snap, time: (t: number) => (t > 50 ? 60 : Math.round(t)) }   // another graph has a tick at 60
		expect(rangeOf(clipSegment(half, 70, 54, stuck))).toEqual([0, 54])
	})

	it('moves a segment but keeps it on the graph', () => {
		const moved = moveSegment(line, 30, 5, snap)
		expect(moved.p0).toEqual({ t: 50, y: 5 })
		expect(moved.p1).toEqual({ t: 90, y: 15 })

		const pushedOut = moveSegment(line, 500, 500, snap)
		expect(pushedOut.p1.t).toBe(142)
		expect(pushedOut.p1.y).toBe(40)
	})

	it('drags a line end point', () => {
		const next = dragHandle(line, 'end1', { t: 80, y: -12 }, snap)
		expect(next.p1).toEqual({ t: 80, y: -12 })
		expect(next.p0).toEqual(line.p0)
	})

	it('drags box handles of a curve and can invert it', () => {
		const taller = dragHandle(parab, 's', { t: 0, y: -25 }, snap)
		expect(taller.p1.y).toBe(-25)
		expect(taller.p1.t).toBe(100)
		expect(dragHandle(parab, 'e', { t: 21, y: 0 }, snap)).toBe(parab)
	})

	it('clips a curve by dragging from beyond it to a point inside', () => {
		const clipped = clipSegment(parab, 5, 50, snap)
		expect(rangeOf(clipped)).toEqual([50, 100])
		expect(rangeOf(clipSegment(clipped, 120, 80, snap))).toEqual([50, 80])
	})

	it('restores a clipped piece by dragging from inside to beyond the end', () => {
		const clipped = { ...parab, clip: [50, 80] as [number, number] }
		const restored = clipSegment(clipped, 60, 30, snap)
		expect(rangeOf(restored)).toEqual([30, 80])
		const leftDone = clipSegment(restored, 40, 10, snap)
		expect(rangeOf(leftDone)).toEqual([20, 80])
		expect(clipSegment(leftDone, 40, 130, snap).clip).toBeUndefined() // fully restored
		expect(restoreSegment(clipped).clip).toBeUndefined()
	})

	it('does not clip lines', () => {
		expect(clipSegment(line, 5, 40, snap)).toBe(line)
	})
})
