import { computed, signal } from '@angular/core'
import { ABS, AXIS_LIMITS, Axis, GraphRecord, Pt, SNAP_T, SNAP_Y, Segment, clamp, rangeOf, recordsFor, valueAt, T_MIN } from './geometry'

/**
 * Everything the student has sketched, plus selection and "modified" bookkeeping.
 * (The cT program kept this in the global arrays draw() and gtype().)
 */
export class SketchState {
	readonly segments = signal<Segment[]>([])
	readonly selectedId = signal<number | null>(null)
	/** Segment flagged by the last feedback */
	readonly highlightId = signal<number | null>(null)

	/** Graphs changed since feedback was last given (s, v, a) */
	readonly modified: [boolean, boolean, boolean] = [false, false, false]

	private nextId = 1

	readonly selected = computed(() => this.segments().find(s => s.id === this.selectedId()) ?? null)

	/** Distinct times at which segments begin or end; shown as tick marks on all three time axes */
	readonly ticks = computed(() => {
		const times = new Set<number>()
		for (const seg of this.segments()) {
			const [a, b] = rangeOf(seg)
			times.add(Math.round(a))
			times.add(Math.round(b))
		}
		return [...times].sort((a, b) => a - b)
	})

	readonly attempted = computed<[boolean, boolean, boolean]>(() => {
		const segs = this.segments()
		return [0, 1, 2].map(axis => segs.some(s => s.axis === axis)) as [boolean, boolean, boolean]
	})

	records(axis: Axis): GraphRecord[] {
		return recordsFor(this.segments(), axis)
	}

	newId(): number {
		return this.nextId++
	}

	add(seg: Omit<Segment, 'id'> & { id?: number }): Segment {
		const created: Segment = { ...seg, id: seg.id ?? this.nextId++ }
		this.segments.update(list => [...list, created])
		this.modified[created.axis] = true
		this.highlightId.set(null)
		return created
	}

	update(id: number, change: (seg: Segment) => Segment) {
		this.segments.update(list => list.map(s => {
			if (s.id !== id) { return s }
			const next = change(s)
			this.modified[next.axis] = true
			return next
		}))
		this.highlightId.set(null)
	}

	remove(id: number) {
		const seg = this.segments().find(s => s.id === id)
		if (!seg) { return }
		this.segments.update(list => list.filter(s => s.id !== id))
		this.modified[seg.axis] = true
		if (this.selectedId() === id) { this.selectedId.set(null) }
		this.highlightId.set(null)
	}

	removeSelected() {
		const id = this.selectedId()
		if (id !== null) { this.remove(id) }
	}

	clear() {
		this.segments.set([])
		this.selectedId.set(null)
		this.highlightId.set(null)
		this.modified[0] = this.modified[1] = this.modified[2] = false
	}

	select(id: number | null) {
		this.selectedId.set(id)
	}

	/**
	 * Snaps a time to the nearest existing tick mark (of any graph) within reach, so that segments
	 * on different graphs line up exactly; otherwise rounds to a whole reference unit.
	 */
	snapTime(t: number, excludeId?: number): number {
		let best: number | null = null
		let bestDistance = SNAP_T

		for (const seg of this.segments()) {
			if (seg.id === excludeId) { continue }
			for (const tick of rangeOf(seg)) {
				const d = Math.abs(t - tick)
				if (d < bestDistance) {
					bestDistance = d
					best = Math.round(tick)
				}
			}
		}

		return best ?? clamp(Math.round(t), T_MIN, ABS)
	}

	/** Snaps a point: time to ticks, and height to the end point of another segment in the same graph */
	snapPoint(p: Pt, axis: Axis, excludeId?: number): Pt {
		const t = this.snapTime(p.t, excludeId)
		const limits = AXIS_LIMITS[axis]
		let y = clamp(p.y, limits.min, limits.max)

		for (const seg of this.segments()) {
			if (seg.axis !== axis || seg.id === excludeId) { continue }
			for (const tick of rangeOf(seg)) {
				if (Math.round(tick) !== t) { continue }
				const v = valueAt(seg, tick)
				if (Math.abs(y - v) < SNAP_Y) { y = v }
			}
		}

		return { t, y }
	}
}
