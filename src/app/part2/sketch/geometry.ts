/**
 * Geometry of the sketching editor, in the original program's reference units.
 *
 * The cT editor measured everything in screen pixels, and its tolerances (e.g. "a velocity within
 * 6 of zero counts as zero") are in those pixels. To keep the checker's verdicts identical on any
 * screen size, the web editor works in the same reference units and merely scales them for display:
 *
 *  - time runs along 0 … ABS
 *  - each ordinate is measured up from the axis' own zero line; position graphs use 0 … 2·ORD,
 *    velocity and acceleration graphs ±ORD
 *  - slopes are dimensionless (ordinate units per time unit), stored multiplied by K and rounded
 */

export const ORD = 40
export const ABS = 142
export const Y_GAP = 36
/** Scale factor for slopes in graph records (the cT constant K) */
export const K = 1000

/** Snapping distances (the cT constants SNAPxD, SNAPyD) */
export const SNAP_T = 8
export const SNAP_Y = 5

/** Minimum squared drag distance for a segment to be created */
export const MIN_DRAG2 = 16
export const MIN_FREEHAND2 = 400

export type Axis = 0 | 1 | 2
export type Shape = 'line' | 'half' | 'parab'

export interface Pt { t: number, y: number }

/**
 * A segment as the student sketched it.
 *  line:  p0, p1 are the end points.
 *  half:  p0 is the vertex (zero slope) and p1 the opposite corner of the box.
 *  parab: p0 and p1 are opposite corners of the box; the end points are at height p0.y
 *         and the vertex is at the middle time, height p1.y.
 * `clip` limits a curve to a time range (the Clip tool); lines are never clipped.
 */
export interface Segment {
	id: number
	axis: Axis
	shape: Shape
	p0: Pt
	p1: Pt
	clip?: [number, number]
}

export const AXIS_LIMITS: Record<Axis, { min: number, max: number }> = {
	0: { min: 0, max: 2 * ORD },
	1: { min: -ORD, max: ORD },
	2: { min: -ORD, max: ORD }
}

export function clamp(value: number, min: number, max: number) {
	return Math.min(Math.max(value, min), max)
}

/** Full time range of a segment before clipping */
export function domainOf(seg: Segment): [number, number] {
	return seg.p0.t <= seg.p1.t ? [seg.p0.t, seg.p1.t] : [seg.p1.t, seg.p0.t]
}

/** Time range actually drawn (after clipping) */
export function rangeOf(seg: Segment): [number, number] {
	const [lo, hi] = domainOf(seg)
	if (seg.shape === 'line' || !seg.clip) { return [lo, hi] }
	return [clamp(seg.clip[0], lo, hi), clamp(seg.clip[1], lo, hi)]
}

/** Curvature coefficient c in y = y_vertex + c·(t − t_vertex)² (0 for lines) */
function curvature(seg: Segment): number {
	const width = seg.p1.t - seg.p0.t
	if (Math.abs(width) < 1e-9) { return 0 }
	if (seg.shape === 'half') { return (seg.p1.y - seg.p0.y) / (width * width) }
	if (seg.shape === 'parab') { return 4 * (seg.p0.y - seg.p1.y) / (width * width) }
	return 0
}

function vertexTime(seg: Segment) {
	return seg.shape === 'half' ? seg.p0.t : (seg.p0.t + seg.p1.t) / 2
}

function vertexHeight(seg: Segment) {
	return seg.shape === 'half' ? seg.p0.y : seg.p1.y
}

function lineSlope(seg: Segment) {
	const width = seg.p1.t - seg.p0.t
	return Math.abs(width) < 1e-9 ? 0 : (seg.p1.y - seg.p0.y) / width
}

export function valueAt(seg: Segment, t: number): number {
	if (seg.shape === 'line') {
		return seg.p0.y + lineSlope(seg) * (t - seg.p0.t)
	}
	const dt = t - vertexTime(seg)
	return vertexHeight(seg) + curvature(seg) * dt * dt
}

export function slopeAt(seg: Segment, t: number): number {
	if (seg.shape === 'line') { return lineSlope(seg) }
	return 2 * curvature(seg) * (t - vertexTime(seg))
}

/** Points along the visible part of the segment, for drawing */
export function samplePoints(seg: Segment, steps = 28): Pt[] {
	const [a, b] = rangeOf(seg)
	if (seg.shape === 'line') {
		return [{ t: a, y: valueAt(seg, a) }, { t: b, y: valueAt(seg, b) }]
	}
	const points: Pt[] = []
	for (let i = 0; i <= steps; i++) {
		const t = a + (b - a) * i / steps
		points.push({ t, y: valueAt(seg, t) })
	}
	return points
}

/** Distance from (t, y) to the visible part of the segment, in reference units */
export function distanceTo(seg: Segment, p: Pt): number {
	const pts = samplePoints(seg, 40)
	let best = Infinity
	for (let i = 1; i < pts.length; i++) {
		best = Math.min(best, distanceToSpan(p, pts[i - 1], pts[i]))
	}
	return best
}

function distanceToSpan(p: Pt, a: Pt, b: Pt) {
	const dx = b.t - a.t
	const dy = b.y - a.y
	const len2 = dx * dx + dy * dy
	const u = len2 === 0 ? 0 : clamp(((p.t - a.t) * dx + (p.y - a.y) * dy) / len2, 0, 1)
	return Math.hypot(p.t - (a.t + u * dx), p.y - (a.y + u * dy))
}

// ---------------------------------------------------------------------------------------------
// Graph records: what the checker sees (slots of the cT array Graphs(object, axis, slot))
// ---------------------------------------------------------------------------------------------

export type RecordShape = 'line' | 'halfparab' | 'parabola'

export interface GraphRecord {
	/** id of the sketched segment, to highlight it when it is the problem */
	id: number
	axis: Axis
	shape: RecordShape
	ti: number
	yi: number
	tf: number
	yf: number
	/** slope (×K): the line's slope, or the slope at ti for curves */
	slopeI: number
	/** slope (×K) at tf; equals slopeI for lines */
	slopeF: number
	/** second derivative (sign is what matters; positive = concave upward) */
	curvature: number
}

const RECORD_SHAPE: Record<Shape, RecordShape> = { line: 'line', half: 'halfparab', parab: 'parabola' }

export function toRecord(seg: Segment): GraphRecord {
	const [ti, tf] = rangeOf(seg)
	// `|| 0` avoids -0, which would print oddly and trip strict equality checks
	const round = (x: number) => Math.round(x) || 0
	const slopeI = round(slopeAt(seg, ti) * K)
	const slopeF = seg.shape === 'line' ? slopeI : round(slopeAt(seg, tf) * K)

	return {
		id: seg.id,
		axis: seg.axis,
		shape: RECORD_SHAPE[seg.shape],
		ti: round(ti),
		yi: round(valueAt(seg, ti)),
		tf: round(tf),
		yf: round(valueAt(seg, tf)),
		slopeI,
		slopeF,
		curvature: 2 * curvature(seg)
	}
}

/** Records of one graph, in time order (the cT unit SortGraphs) */
export function recordsFor(segments: Segment[], axis: Axis): GraphRecord[] {
	return segments
		.filter(s => s.axis === axis)
		.map(toRecord)
		.sort((a, b) => a.ti - b.ti || a.tf - b.tf)
}

// ---------------------------------------------------------------------------------------------
// Freehand curves
// ---------------------------------------------------------------------------------------------

/**
 * Turns a freehand stroke into a clipped full parabola, as the original program did: the stroke's
 * end points and its initial slope determine the parabola. Returns null for a stroke that is too short.
 */
export function fitFreehand(points: Pt[], axis: Axis, id: number): Segment | null {
	if (points.length < 2) { return null }

	const a = points[0]
	const b = points[points.length - 1]
	if ((b.t - a.t) ** 2 + (b.y - a.y) ** 2 < MIN_FREEHAND2) { return null }
	if (Math.abs(b.t - a.t) < 1) { return null }

	// Initial slope from the first point that is far enough away horizontally (DX = 10)
	const DX = 10
	const farther = points.find(p => Math.abs(p.t - a.t) > DX) ?? b
	const s0 = (farther.y - a.y) / (farther.t - a.t)

	// Parabola y = a.y + s0·(t − a.t) + c·(t − a.t)² through b
	const width = b.t - a.t
	const c = ((b.y - a.y) - s0 * width) / (width * width)

	// Nearly straight strokes become lines
	if (Math.abs(c) * Math.abs(width) < 0.02) {
		return { id, axis, shape: 'line', p0: { t: a.t, y: a.y }, p1: { t: b.t, y: b.y } }
	}

	// Full parabola: vertex at tv, endpoints of the unclipped curve at the same height
	const tv = a.t - s0 / (2 * c)
	const yv = a.y + s0 * (tv - a.t) + c * (tv - a.t) ** 2
	const halfWidth = Math.max(Math.abs(a.t - tv), Math.abs(b.t - tv))
	const yEnds = yv + c * halfWidth * halfWidth

	// p0 is a corner at endpoint height, p1 the opposite corner at vertex height
	return {
		id, axis, shape: 'parab',
		p0: { t: tv - halfWidth, y: yEnds },
		p1: { t: tv + halfWidth, y: yv },
		clip: [Math.min(a.t, b.t), Math.max(a.t, b.t)]
	}
}

// ---------------------------------------------------------------------------------------------
// Handles of the box that surrounds a curve (and of a line's end points)
// ---------------------------------------------------------------------------------------------

export type HandleKind = 'move' | 'end0' | 'end1' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export interface Handle { kind: HandleKind, t: number, y: number, big: boolean }

export function handlesOf(seg: Segment): Handle[] {
	if (seg.shape === 'line') {
		return [
			{ kind: 'move', t: (seg.p0.t + seg.p1.t) / 2, y: (seg.p0.y + seg.p1.y) / 2, big: true },
			{ kind: 'end0', t: seg.p0.t, y: seg.p0.y, big: false },
			{ kind: 'end1', t: seg.p1.t, y: seg.p1.y, big: false }
		]
	}

	const tm = (seg.p0.t + seg.p1.t) / 2
	const ym = (seg.p0.y + seg.p1.y) / 2
	return [
		{ kind: 'move', t: tm, y: ym, big: true },
		{ kind: 'nw', t: seg.p0.t, y: seg.p0.y, big: false },
		{ kind: 'n', t: tm, y: seg.p0.y, big: false },
		{ kind: 'ne', t: seg.p1.t, y: seg.p0.y, big: false },
		{ kind: 'e', t: seg.p1.t, y: ym, big: false },
		{ kind: 'se', t: seg.p1.t, y: seg.p1.y, big: false },
		{ kind: 's', t: tm, y: seg.p1.y, big: false },
		{ kind: 'sw', t: seg.p0.t, y: seg.p1.y, big: false },
		{ kind: 'w', t: seg.p0.t, y: ym, big: false }
	]
}
