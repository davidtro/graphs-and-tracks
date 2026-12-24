import { describe, expect, it } from 'vitest'
import { niceTicks } from './graphs-panel'

describe('niceTicks', () => {
	it('picks round values like the original charts', () => {
		expect(niceTicks(0, 500, 5)).toEqual([0, 100, 200, 300, 400, 500])
		expect(niceTicks(-150, 150, 5)).toEqual([-150, -100, -50, 0, 50, 100, 150])
		expect(niceTicks(-100, 100, 5)).toEqual([-100, -50, 0, 50, 100])
	})
})
