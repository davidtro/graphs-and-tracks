import { TestBed } from '@angular/core/testing'
import { beforeEach, describe, expect, it } from 'vitest'
import { CustomChallenges, decodeChallenge, encodeChallenge } from './custom-challenges'

describe('custom challenges', () => {
	beforeEach(() => { localStorage.clear(); TestBed.resetTestingModule() })

	const mine = { name: 'My ramp', difficulty: 1 as const, goal: { position: 150, velocity: -20, posts: [4, 2, 0, 0, 3, 5] } }

	it('round-trips through a share code, and reads codes made by the original program', () => {
		expect(decodeChallenge(encodeChallenge(mine))).toEqual(mine)
		// "1,150,-20,4,2,0,0,3,5|My ramp" encoded as the original program did
		expect(decodeChallenge(btoa('1,150,-20,4,2,0,0,3,5|My ramp'))).toEqual(mine)
	})

	it('rejects damaged codes', () => {
		expect(decodeChallenge('not base64 !')).toBeNull()
		expect(decodeChallenge(btoa('1,150,-20,4,2|x'))).toBeNull()
		expect(decodeChallenge(btoa('1,150,-200,4,2,0,0,3,5|x'))).toBeNull()
	})

	it('stores, imports (once) and removes challenges', () => {
		const store = TestBed.inject(CustomChallenges)
		const id = store.add(mine)
		expect(store.get(id)?.name).toBe('My ramp')
		expect(store.import(encodeChallenge(mine))).toBe(id)
		expect(store.list().length).toBe(1)
		store.markComplete(id)
		TestBed.resetTestingModule()
		expect(TestBed.inject(CustomChallenges).get(id)?.complete).toBe(true)
		TestBed.inject(CustomChallenges).remove(id)
		expect(TestBed.inject(CustomChallenges).list()).toEqual([])
	})
})
