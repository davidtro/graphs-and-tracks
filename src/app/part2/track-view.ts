import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core'

/** Drawing constants, in SVG units (1 unit = 1 cm along the track). */
const MARGIN_X = 50
const TRACK_LENGTH = 500
const RAMP_LENGTH = 100
const BASE_Y = 256
const HEIGHT_PER_POST_UNIT = 20  // posts up to 10 units tall must fit, and the ball above the tallest one
const MIN_POST_HEIGHT = 15      // a post of height 0 is only a stub
const BALL_RADIUS = 10
const BALL_STROKE = 2
const TRACK_HALF_WIDTH = 5

/** Height of the track surface (in post units) at position x (cm), by linear interpolation between posts. */
export function trackHeightAt(posts: number[], x: number): number {
	const clamped = Math.min(Math.max(x, 0), TRACK_LENGTH)
	const i = Math.min(Math.floor(clamped / RAMP_LENGTH), posts.length - 2)
	const fraction = (clamped - i * RAMP_LENGTH) / RAMP_LENGTH
	return posts[i] + (posts[i + 1] - posts[i]) * fraction
}

@Component({
	selector: 'gt-track-view',
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './track-view.html',
	styleUrl: './track-view.scss'
})
export class TrackView {
	posts = input.required<number[]>()
	/** Initial position (cm) and velocity (cm/s) of the ball, shown as the v₀ arrow */
	initialPosition = input.required<number>()
	initialVelocity = input.required<number>()
	/** Current ball position in cm */
	ballX = input.required<number>()

	protected readonly marginX = MARGIN_X
	protected readonly baseY = BASE_Y
	protected readonly viewHeight = BASE_Y + 48
	protected readonly trackLength = TRACK_LENGTH
	protected readonly radius = BALL_RADIUS - BALL_STROKE / 2
	/** Dashes around the rim, as in Part I; they turn as the ball moves, so that it appears to roll */
	protected readonly dash = '7.35 1.35'  // 6½ dashes around the rim, like Part I
	protected readonly rotation = signal(0)
	private last: { x: number, y: number } | null = null

	constructor() {
		effect(() => {
			const c = this.ball()
			untracked(() => {
				if (this.last) {
					// distance rolled along the track turns the ball by that much of its circumference
					const dx = c.x - this.last.x
					const along = Math.sign(dx || 1) * Math.hypot(dx, c.y - this.last.y)
					this.rotation.update(r => (r + along / (2 * Math.PI * BALL_RADIUS) * 360) % 360)
				}
				this.last = c
			})
		})
	}

	protected readonly points = computed(() =>
		this.posts().map((h, i) => ({
			x: MARGIN_X + i * RAMP_LENGTH,
			y: this.surfaceY(h),
			height: h
		})))

	protected readonly trackPath = computed(() =>
		this.points().map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' '))

	protected readonly ball = computed(() => {
		const x = this.ballX()
		return {
			x: MARGIN_X + x,
			y: this.surfaceY(trackHeightAt(this.posts(), x)) - TRACK_HALF_WIDTH - BALL_RADIUS
		}
	})

	protected readonly arrow = computed(() => {
		const x0 = MARGIN_X + this.initialPosition()
		const v = this.initialVelocity()
		return { x0, x1: x0 + v, visible: v !== 0, direction: Math.sign(v) }
	})

	private surfaceY(height: number) {
		return BASE_Y - 8 - MIN_POST_HEIGHT - height * HEIGHT_PER_POST_UNIT
	}
}
