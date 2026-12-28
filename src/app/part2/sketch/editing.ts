import { ABS, AXIS_LIMITS, HandleKind, Pt, Segment, T_MIN, clamp, domainOf, rangeOf } from './geometry'

/** Time/height snapping supplied by the sketch state, so these functions stay pure and testable. */
export interface Snapper {
	time(t: number): number
	point(p: Pt): Pt
	/** Earliest time a segment may reach (left of the axis, so curves can be clipped there); default T_MIN */
	tMin?: number
}

const MIN_WIDTH = 6

/** Moves a whole segment by (dt, dy), snapping one of its end times to a tick and keeping it on the graph. */
export function moveSegment(start: Segment, dt: number, dy: number, snap: Snapper): Segment {
	const [lo, hi] = domainOf(start)
	const [rlo, rhi] = rangeOf(start)

	// Snap whichever visible end lands closest to a tick
	const snappedLo = snap.time(rlo + dt)
	const snappedHi = snap.time(rhi + dt)
	let shift = Math.abs(snappedLo - (rlo + dt)) <= Math.abs(snappedHi - (rhi + dt))
		? snappedLo - rlo
		: snappedHi - rhi

	shift = clamp(shift, (snap.tMin ?? T_MIN) + 3 - lo, ABS - hi)

	const limits = AXIS_LIMITS[start.axis]
	const ys = [start.p0.y, start.p1.y]
	const lift = clamp(dy, limits.min - Math.min(...ys), limits.max - Math.max(...ys))

	return {
		...start,
		p0: { t: start.p0.t + shift, y: start.p0.y + lift },
		p1: { t: start.p1.t + shift, y: start.p1.y + lift },
		clip: start.clip ? [start.clip[0] + shift, start.clip[1] + shift] : undefined
	}
}

/** Drags one handle of a segment to the pointer position `to` (time, height). */
export function dragHandle(start: Segment, kind: HandleKind, to: Pt, snap: Snapper): Segment {
	const limits = AXIS_LIMITS[start.axis]
	const t = snap.time(to.t)
	const y = clamp(to.y, limits.min, limits.max)
	let { p0, p1 } = start

	switch (kind) {
		case 'end0': p0 = snap.point(to); break
		case 'end1': p1 = snap.point(to); break
		case 'nw': p0 = { t, y }; break
		case 'n': p0 = { ...p0, y }; break
		case 'ne': p1 = { ...p1, t }; p0 = { ...p0, y }; break
		case 'e': p1 = { ...p1, t }; break
		case 'se': p1 = { t, y }; break
		case 's': p1 = { ...p1, y }; break
		case 'sw': p0 = { ...p0, t }; p1 = { ...p1, y }; break
		case 'w': p0 = { ...p0, t }; break
		case 'move': return start
	}

	// A curve needs some width
	if (start.shape !== 'line' && Math.abs(p1.t - p0.t) < MIN_WIDTH) { return start }
	if (start.shape === 'line' && Math.abs(p1.t - p0.t) < 1) { return start }

	const next: Segment = { ...start, p0, p1 }

	// Keep an existing clip inside the reshaped curve
	if (start.clip) {
		const [lo, hi] = domainOf(next)
		const a = clamp(start.clip[0], lo, hi)
		const b = clamp(start.clip[1], lo, hi)
		next.clip = b - a < MIN_WIDTH ? undefined : [a, b]
	}

	return next
}

/**
 * The Clip/Restore tool. Dragging from beyond the visible curve to a point inside it clips the curve
 * there; dragging from inside the visible curve to a point beyond its end restores that much of it.
 */
export function clipSegment(seg: Segment, fromT: number, toT: number, snap: Snapper): Segment {
	if (seg.shape === 'line') { return seg }

	const [lo, hi] = domainOf(seg)
	const [a, b] = rangeOf(seg)
	let target = snap.time(clamp(toT, lo, hi))

	let range: [number, number] = [a, b]

	if (fromT < a || fromT > b) {
		if (toT > a && toT < b) {
			range = fromT < a ? [target, b] : [a, target]
		}
	} else if (toT < a) {
		range = [Math.min(target, a), b]
	} else if (toT > b) {
		range = [a, Math.max(target, b)]
	}

	// Snapping to another graph's time can swallow a short cut; the cut asked for still takes place
	if (range[0] === a && range[1] === b && Math.abs(toT - (fromT < a ? a : b)) >= 1) {
		target = Math.round(clamp(toT, lo, hi))
		if (fromT < a && toT > a && toT < b) { range = [target, b] }
		else if (fromT > b && toT > a && toT < b) { range = [a, target] }
	}

	if (range[1] - range[0] < MIN_WIDTH) { return seg }

	const full = range[0] <= lo && range[1] >= hi
	return { ...seg, clip: full ? undefined : range }
}

export function restoreSegment(seg: Segment): Segment {
	return { ...seg, clip: undefined }
}
