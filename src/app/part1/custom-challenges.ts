import { Injectable, signal } from '@angular/core'
import { MotionSetup } from '../core/types'

const KEY = 'graphs-and-tracks.part1.custom-challenges'

export type Difficulty = 0 | 1 | 2

export interface CustomChallenge {
	id: string
	name: string
	difficulty: Difficulty
	goal: MotionSetup
	complete?: boolean
}

/** Utility for the share links: base64 of "difficulty,position,velocity,posts…|name", as in the original program */
export function encodeChallenge(c: Pick<CustomChallenge, 'name' | 'difficulty' | 'goal'>): string {
	const numbers = [c.difficulty, c.goal.position, c.goal.velocity, ...c.goal.posts].join(',')
	return btoa(unescape(encodeURIComponent(`${numbers}|${c.name}`)))
}

export function decodeChallenge(encoded: string): Pick<CustomChallenge, 'name' | 'difficulty' | 'goal'> | null {
	try {
		const text = decodeURIComponent(escape(atob(encoded.trim())))
		const cut = text.indexOf('|')
		const numbers = text.slice(0, cut).split(',').map(n => parseInt(n, 10))
		const name = text.slice(cut + 1).slice(0, 16)
		const [difficulty, position, velocity, ...posts] = numbers
		const ok = numbers.every(Number.isFinite) && posts.length === 6 && [0, 1, 2].includes(difficulty)
			&& position >= 0 && position <= 500 && velocity >= -60 && velocity <= 60 && posts.every(p => p >= 0 && p <= 10)
		return ok && name ? { name, difficulty: difficulty as Difficulty, goal: { position, velocity, posts } } : null
	} catch {
		return null
	}
}

/** Challenges made by the student or received through a link, kept in this browser. */
@Injectable({ providedIn: 'root' })
export class CustomChallenges {
	private readonly items = signal<CustomChallenge[]>(this.load())
	readonly list = this.items.asReadonly()

	get(id: string) { return this.items().find(c => c.id === id) }

	add(c: Pick<CustomChallenge, 'name' | 'difficulty' | 'goal'>): string {
		const id = `c${Date.now()}`
		this.items.update(list => [...list, { id, name: c.name, difficulty: c.difficulty, goal: { ...c.goal, posts: [...c.goal.posts] } }])
		this.save()
		return id
	}

	remove(id: string) {
		this.items.update(list => list.filter(c => c.id !== id))
		this.save()
	}

	markComplete(id: string) {
		this.items.update(list => list.map(c => (c.id === id ? { ...c, complete: true } : c)))
		this.save()
	}

	/** Adds a challenge received through a link; returns its id, or null when the code is not valid. */
	import(encoded: string): string | null {
		const decoded = decodeChallenge(encoded)
		if (!decoded) { return null }
		const same = this.items().find(c => c.name === decoded.name)
		return same ? same.id : this.add(decoded)
	}

	private load(): CustomChallenge[] {
		try {
			const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]')
			return Array.isArray(stored) ? stored : []
		} catch {
			return []
		}
	}

	private save() {
		try { localStorage.setItem(KEY, JSON.stringify(this.items())) } catch { /* storage may be unavailable */ }
	}
}
