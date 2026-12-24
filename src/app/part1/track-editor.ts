import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, model, output, signal, untracked, viewChild } from '@angular/core'
import { Point } from '../core/types'
import { TRACK, ballCentre, cmOf, heightOf, travelled, xOf, yOf } from './track-geometry'

type Drag =
	| { kind: 'post', index: number, startY: number, moved: boolean, height: number }
	| { kind: 'ball' }

const MAX_HEIGHT = TRACK.maxHeight
const BASE_Y = yOf(-1)

@Component({
	selector: 'gt-track-editor',
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './track-editor.html',
	styleUrl: './track-editor.scss'
})
export class TrackEditor {
	/** Heights of the six posts */
	posts = model.required<number[]>()
	/** Where the ball is drawn now, in cm along the track */
	ballCm = input.required<number>()
	locked = input(false)
	/** Posts to highlight: -1 for all, an index, or null */
	postHint = input<number | null>(null)
	/** Index of the ramp to outline as wrong, or null */
	rampHint = input<number | null>(null)
	/** Set to start the ball falling off the track */
	fall = input<{ ramp: number, velocity: number, run: number } | null>(null)
	/** Fires when the falling ball has dropped out of sight */
	fallEnded = output<void>()

	/** The user changed post `index` */
	postEdited = output<number>()
	/** The user dragged the ball to a new starting position (cm) */
	ballMoved = output<number>()

	protected readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg')
	protected readonly T = TRACK
	protected readonly baseY = BASE_Y
	protected readonly xOf = xOf
	protected readonly yOf = yOf

	private readonly drag = signal<Drag | null>(null)
	protected readonly rotation = signal(0)
	private readonly falling = signal<Point | null>(null)
	private last: Point | null = null
	private fallFrame = 0

	protected readonly columns = computed(() => this.posts().map((h, i) => ({ i, h, x: xOf(i * TRACK.rampCm), y: yOf(h) })))

	protected readonly trackPath = computed(() => this.pathFor(this.posts()))

	/** The track as it would be if the post being dragged were dropped where it is now */
	protected readonly preview = computed(() => {
		const d = this.drag()
		if (!d || d.kind !== 'post' || !d.moved) { return '' }
		const posts = this.posts().slice()
		posts[d.index] = d.height
		return this.pathFor(posts)
	})

	protected readonly centre = computed(() => this.falling() ?? ballCentre(this.posts(), this.ballCm()))

	protected readonly postOutlines = computed(() => {
		const hint = this.postHint()
		if (hint === null) { return [] }
		return this.columns().filter(c => hint === -1 || c.i === hint).map(c =>
			`M${c.x - 5},${c.y} H${c.x + 5} V${BASE_Y} H${c.x - 5} Z`)
	})

	protected readonly rampOutline = computed(() => {
		const r = this.rampHint()
		const cols = this.columns()
		if (r === null || !cols[r] || !cols[r + 1]) { return '' }
		const a = cols[r], b = cols[r + 1], w = TRACK.trackWidth / 2
		return `M${a.x},${a.y - w} L${b.x},${b.y - w} L${b.x},${b.y + w} L${a.x},${a.y + w} Z`
	})

	constructor() {
		effect(() => {
			const c = this.centre()
			untracked(() => {
				if (this.last) { this.rotation.update(r => (r + travelled(this.last!, c) / (Math.PI * 2 * TRACK.ballRadius) * 360) % 360) }
				this.last = c
			})
		})

		effect(() => {
			const f = this.fall()
			untracked(() => { if (f) { this.startFall(f) } else { this.stopFall() } })
		})
	}

	private pathFor(posts: number[]): string {
		const pts = posts.map((h, i) => `L${xOf(i * TRACK.rampCm)},${yOf(h)}`).join(' ')
		const last = posts.length - 1
		return `M${xOf(0)},${BASE_Y} ${pts} L${xOf(last * TRACK.rampCm)},${BASE_Y}`
	}

	private toSvg(event: PointerEvent): Point {
		const el = this.svg().nativeElement
		const rect = el.getBoundingClientRect()
		return {
			x: ((event.clientX - rect.left) / rect.width) * TRACK.width,
			y: ((event.clientY - rect.top) / rect.height) * TRACK.height
		}
	}

	// ----- posts: tap above the top to raise, below it to lower, or drag; tap the base to lower it to the floor

	protected postDown(event: PointerEvent, index: number) {
		if (this.locked() || (event.pointerType === 'mouse' && event.button !== 0)) { return }
		;(event.currentTarget as Element).setPointerCapture(event.pointerId)
		const y = this.toSvg(event).y
		this.drag.set({ kind: 'post', index, startY: y, moved: false, height: this.posts()[index] })
	}

	protected postMove(event: PointerEvent) {
		const d = this.drag()
		if (!d || d.kind !== 'post') { return }
		const y = this.toSvg(event).y
		const moved = d.moved || Math.abs(y - d.startY) > 6
		if (!moved) { return }
		const height = Math.min(MAX_HEIGHT, Math.max(0, Math.round(heightOf(y))))
		this.drag.set({ ...d, moved: true, height })
	}

	protected postUp(event: PointerEvent) {
		const d = this.drag()
		const el = event.currentTarget as Element
		if (el.hasPointerCapture(event.pointerId)) { el.releasePointerCapture(event.pointerId) }
		if (!d || d.kind !== 'post') { return }
		this.drag.set(null)

		const current = this.posts()[d.index]
		let next = current
		if (d.moved) {
			next = d.height
		} else {
			next = d.startY < yOf(current) ? current + 1 : current - 1
		}
		this.setPost(d.index, Math.min(MAX_HEIGHT, Math.max(0, next)))
	}

	protected baseDown(event: PointerEvent, index: number) {
		if (this.locked() || (event.pointerType === 'mouse' && event.button !== 0)) { return }
		event.stopPropagation()
		this.setPost(index, 0)
	}

	private setPost(index: number, height: number) {
		if (this.posts()[index] === height) { return }
		this.posts.update(p => p.map((h, i) => (i === index ? height : h)))
		this.postEdited.emit(index)
	}

	// ----- the ball can be dragged to a starting position

	protected ballDown(event: PointerEvent) {
		if (this.locked() || (event.pointerType === 'mouse' && event.button !== 0)) { return }
		;(event.currentTarget as Element).setPointerCapture(event.pointerId)
		this.drag.set({ kind: 'ball' })
	}

	protected ballMove(event: PointerEvent) {
		if (this.drag()?.kind !== 'ball') { return }
		const cm = Math.min(500, Math.max(0, Math.round(cmOf(this.toSvg(event).x) / 50) * 50))
		if (cm !== this.ballCm()) { this.ballMoved.emit(cm) }
	}

	protected ballUp(event: PointerEvent) {
		const el = event.currentTarget as Element
		if (el.hasPointerCapture(event.pointerId)) { el.releasePointerCapture(event.pointerId) }
		this.drag.set(null)
	}

	// ----- the ball falling off the end of the track

	private startFall(f: { ramp: number, velocity: number }) {
		this.stopFall()
		const posts = this.posts()
		const ramp = Math.max(0, Math.min(f.ramp - 1, posts.length - 2))
		const slope = Math.atan2(yOf(posts[ramp + 1]) - yOf(posts[ramp]), TRACK.rampCm * TRACK.perCm)
		const down = slope < 0
		let vx = (f.velocity * Math.cos(Math.abs(slope))) / 10 * 2
		let vy = (f.velocity * Math.sin(Math.abs(slope))) / (5 * (down ? -1 : 1))
		let { x, y } = this.centre()
		let before = Date.now() - 100
		const step = () => {
			vy += 0.2 * ((Date.now() - before) / 10)
			x += vx
			y += vy
			before = Date.now()
			this.falling.set({ x, y })
			if (y < TRACK.height + 200) { this.fallFrame = requestAnimationFrame(step) } else { this.fallFrame = 0; this.fallEnded.emit() }
		}
		step()
	}

	private stopFall() {
		if (this.fallFrame) { cancelAnimationFrame(this.fallFrame); this.fallFrame = 0 }
		if (this.falling()) { this.falling.set(null) }
	}
}
