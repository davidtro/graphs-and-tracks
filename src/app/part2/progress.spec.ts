import { TestBed } from '@angular/core/testing'
import { beforeEach, describe, expect, it } from 'vitest'
import { PART2_CHALLENGES } from './challenges'
import { Part2Progress } from './progress'

describe('Part2Progress', () => {
	beforeEach(() => { localStorage.clear(); TestBed.resetTestingModule() })

	it('awards points once per challenge', () => {
		const progress = TestBed.inject(Part2Progress)
		expect(progress.totalPoints()).toBe(0)
		expect(progress.complete('1')).toBe(true)
		expect(progress.complete('1')).toBe(false)
		expect(progress.complete('6')).toBe(true)
		expect(progress.complete('11')).toBe(true)
		expect(progress.totalPoints()).toBe(10 + 20 + 50)
	})

	it('remembers progress between visits', () => {
		TestBed.inject(Part2Progress).complete('2')
		TestBed.resetTestingModule()
		expect(TestBed.inject(Part2Progress).isComplete('2')).toBe(true)
	})

	it('has 15 challenges in three levels of five', () => {
		expect(PART2_CHALLENGES.length).toBe(15)
		for (const level of ['easy', 'medium', 'hard']) {
			expect(PART2_CHALLENGES.filter(c => c.level === level).length).toBe(5)
		}
	})
})
