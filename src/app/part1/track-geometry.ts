import { Angle, getDistance, translate } from '../core/helpers'
import { Point } from '../core/types'

/**
 * Geometry of the Part I track drawing, in SVG units. Positions along the track are in cm (0 to 500),
 * post heights in whole units (0 to 10).
 */
export const TRACK = {
	width: 1100,
	height: 330,
	/** x of position 0 and horizontal units per cm: ticks of the 11-step position scale line up with this */
	x0: 50,
	perCm: 2,
	trackWidth: 10,
	ballRadius: 15,
	ballStroke: 3,
	top: 35,
	unit: 25,
	maxHeight: 10,
	rampCm: 100
}

export const xOf = (cm: number) => TRACK.x0 + cm * TRACK.perCm
/** y of the top of a post of the given height (height -1 is the base line) */
export const yOf = (height: number) => TRACK.top + (TRACK.maxHeight - height) * TRACK.unit
export const cmOf = (x: number) => (x - TRACK.x0) / TRACK.perCm
export const heightOf = (y: number) => TRACK.maxHeight - (y - TRACK.top) / TRACK.unit

interface DeadZone { position: Point, start: number, end: number }

function head(posts: number[], index: number): Point {
	return { x: xOf(index * TRACK.rampCm), y: yOf(posts[index]) }
}

function inclination(posts: number[], ramp: number, normal = false): Angle {
	const result = Angle.fromVector(head(posts, ramp), head(posts, ramp + 1))
	return normal ? Angle.fromRad(result.rad - Angle.fromDeg(90).rad) : result
}

/** A ball resting in a V-shaped junction touches both ramps; it cannot reach the very bottom of the V. */
function deadZone(posts: number[], index: number): DeadZone | null {
	const vertex = head(posts, index)
	const inner = Angle.betweenVectors(vertex, head(posts, index - 1), head(posts, index + 1))
	if (inner.rad <= 0) { return null }

	const rightRamp = inclination(posts, index)
	const normal = Angle.fromRad(rightRamp.rad - inner.rad / 2)

	const radius = TRACK.ballRadius + TRACK.trackWidth / 2
	const offset = radius / Math.sin(inner.rad / 2)
	const ball = translate(vertex, normal.rad, offset)

	const left = translate(ball, inclination(posts, index - 1, true).rad, -radius)
	const right = translate(ball, inclination(posts, index, true).rad, -radius)
	return { position: ball, start: cmOf(left.x), end: cmOf(right.x) }
}

/** Where the centre of the ball is drawn when it is at `cm` along the track. */
export function ballCentre(posts: number[], cm: number): Point {
	const rampCm = TRACK.rampCm
	const last = posts.length - 1
	const ratio = cm / rampCm
	let post = Math.floor(ratio)
	let ramp = post
	const overPost = cm % rampCm === 0
	let overEdge = post === 0
	if (post >= last) { overEdge = true; ramp = last - 1; post = Math.min(post, last) }

	const left = posts[ramp]
	const right = posts[ramp + 1]
	let height: number
	let angle: Angle | undefined
	if (overPost) {
		height = posts[post]
		if (overEdge) { angle = inclination(posts, ramp, true) }
	} else {
		height = left + (right - left) * (ratio - ramp)
		angle = inclination(posts, ramp, true)
	}

	const offset = TRACK.ballRadius + TRACK.trackWidth / 2
	const surface = { x: xOf(cm), y: yOf(height) }
	let centre = angle ? translate(surface, angle.rad, offset) : { x: surface.x, y: surface.y - offset }

	// inside a concave junction the ball sits where it touches both ramps
	for (let i = 1; i < last; i++) {
		const zone = deadZone(posts, i)
		if (!zone) { continue }
		if ((ramp === i - 1 || ramp === i) && cm >= zone.start && cm <= zone.end) { centre = zone.position }
	}
	return centre
}

/** Distance the ball moved, used to turn it as it rolls */
export const travelled = (a: Point, b: Point) => getDistance(a, b) * (b.x >= a.x ? 1 : -1)
