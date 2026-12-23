import { Injectable, computed, signal } from '@angular/core'
import { PART2_CHALLENGES } from './challenges'

const KEY = 'graphs-and-tracks.part2.completed'

/** Which Part II challenges the student has solved, remembered in this browser. */
@Injectable({ providedIn: 'root' })
export class Part2Progress {
	private readonly done = signal<ReadonlySet<string>>(this.load())

	readonly totalPoints = computed(() =>
		PART2_CHALLENGES.filter(c => this.done().has(c.id)).reduce((sum, c) => sum + c.points, 0))

	isComplete(id: string) { return this.done().has(id) }

	/** Returns true when this is the first time the challenge was solved. */
	complete(id: string): boolean {
		if (this.done().has(id)) { return false }
		const next = new Set(this.done())
		next.add(id)
		this.done.set(next)
		try { localStorage.setItem(KEY, JSON.stringify([...next])) } catch { /* storage may be unavailable */ }
		return true
	}

	private load(): ReadonlySet<string> {
		try {
			const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]')
			return new Set(Array.isArray(stored) ? stored.map(String) : [])
		} catch {
			return new Set()
		}
	}
}
