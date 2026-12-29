import { TestBed } from '@angular/core/testing'
import { beforeEach, describe, expect, it } from 'vitest'
import { PART1_CHALLENGES, PART2_CHALLENGES } from './challenges'
import { ChallengeProgress } from './progress'

describe('ChallengeProgress', () => {
	beforeEach(() => { localStorage.clear(); TestBed.resetTestingModule() })

	it('awards points once per challenge', () => {
		const progress = TestBed.inject(ChallengeProgress)
		expect(progress.totalPoints(2)).toBe(0)
		expect(progress.complete(2, 'p2-1')).toBe(true)
		expect(progress.complete(2, 'p2-1')).toBe(false)
		expect(progress.complete(2, 'p2-6')).toBe(true)
		expect(progress.complete(2, 'p2-11')).toBe(true)
		expect(progress.totalPoints(2)).toBe(10 + 20 + 50)
	})

	it('takes back the points of a single challenge', () => {
		const progress = TestBed.inject(ChallengeProgress)
		progress.complete(2, 'p2-1')
		progress.complete(2, 'p2-6')
		expect(progress.reset(2, 'p2-1')).toBe(true)
		expect(progress.reset(2, 'p2-1')).toBe(false)
		expect(progress.totalPoints(2)).toBe(20)
		expect(progress.complete(2, 'p2-1')).toBe(true)
	})

	it('remembers progress between visits', () => {
		TestBed.inject(ChallengeProgress).complete(2, 'p2-2')
		TestBed.resetTestingModule()
		expect(TestBed.inject(ChallengeProgress).isComplete(2, 'p2-2')).toBe(true)
	})

	it('keeps the two parts apart', () => {
		const progress = TestBed.inject(ChallengeProgress)
		progress.complete(1, '1')
		expect(progress.totalPoints(1)).toBe(10)
		expect(progress.totalPoints(2)).toBe(0)
	})

	it('has 15 challenges in three levels of five', () => {
		expect(PART1_CHALLENGES.length).toBe(15)
		expect(PART2_CHALLENGES.length).toBe(15)
		for (const level of ['easy', 'medium', 'hard']) {
			expect(PART2_CHALLENGES.filter(c => c.level === level).length).toBe(5)
		}
	})
})
