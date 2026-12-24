import { Injectable, computed, signal } from '@angular/core'
import { Part, challengesOf } from './challenges'

const keyOf = (part: Part) => `graphs-and-tracks.part${part}.completed`

/** Which challenges the student has solved in each part, remembered in this browser. */
@Injectable({ providedIn: 'root' })
export class ChallengeProgress {
	private readonly done = signal<Record<Part, ReadonlySet<string>>>({ 1: this.load(1), 2: this.load(2) })

	private readonly points = {
		1: computed(() => this.sum(1)),
		2: computed(() => this.sum(2))
	}

	totalPoints(part: Part) { return this.points[part]() }

	isComplete(part: Part, id: string) { return this.done()[part].has(id) }

	/** Returns true when this is the first time the challenge was solved. */
	complete(part: Part, id: string): boolean {
		if (this.isComplete(part, id)) { return false }
		const next = new Set(this.done()[part])
		next.add(id)
		this.done.update(all => ({ ...all, [part]: next }))
		try { localStorage.setItem(keyOf(part), JSON.stringify([...next])) } catch { /* storage may be unavailable */ }
		return true
	}

	/** Takes back the points of one challenge (used when the student asks for Help). Returns true if there were points to take back. */
	reset(part: Part, id: string): boolean {
		if (!this.isComplete(part, id)) { return false }
		const next = new Set(this.done()[part])
		next.delete(id)
		this.done.update(all => ({ ...all, [part]: next }))
		try { localStorage.setItem(keyOf(part), JSON.stringify([...next])) } catch { /* storage may be unavailable */ }
		return true
	}

	private sum(part: Part) {
		const done = this.done()[part]
		return challengesOf(part).filter(c => done.has(c.id)).reduce((total, c) => total + c.points, 0)
	}

	private load(part: Part): ReadonlySet<string> {
		try {
			const stored = JSON.parse(localStorage.getItem(keyOf(part)) ?? '[]')
			return new Set(Array.isArray(stored) ? stored.map(String) : [])
		} catch {
			return new Set()
		}
	}
}
