import { describe, expect, it } from 'vitest'
import { TRACK, ballCentre, cmOf, heightOf, xOf, yOf } from './track-geometry'

describe('track geometry', () => {
	it('converts between cm, height and drawing units', () => {
		expect(cmOf(xOf(250))).toBe(250)
		expect(heightOf(yOf(7))).toBeCloseTo(7)
		expect(xOf(500)).toBe(1050)
	})

	it('rests a ball on top of a level track', () => {
		const posts = [3, 3, 3, 3, 3, 3]
		const c = ballCentre(posts, 150)
		expect(c.x).toBeCloseTo(xOf(150))
		expect(c.y).toBeCloseTo(yOf(3) - TRACK.ballRadius - TRACK.trackWidth / 2)
	})

	it('moves the ball off a sloping ramp along its normal', () => {
		const flat = ballCentre([0, 0, 0, 0, 0, 0], 50)
		const sloped = ballCentre([10, 0, 0, 0, 0, 0], 50)
		expect(sloped.y).toBeLessThan(flat.y)
		// the ramp slopes down to the right, so the ball is pushed up and to the right of the surface point
		expect(sloped.x).toBeGreaterThan(xOf(50))
	})

	it('keeps the ball in the dead zone of a concave junction at a fixed spot', () => {
		const posts = [10, 0, 10, 0, 0, 0]
		const a = ballCentre(posts, 99)
		const b = ballCentre(posts, 101)
		expect(a.x).toBeCloseTo(b.x)
		expect(a.y).toBeCloseTo(b.y)
	})
})
