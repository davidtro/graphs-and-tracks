import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core'
import { clipSegment, dragHandle, moveSegment, restoreSegment, Snapper } from './editing'
import {
	ABS, AXIS_LIMITS, Axis, HandleKind, MIN_DRAG2, Pt, Segment, Shape, clamp, fitFreehand,
	handlesOf, rangeOf, samplePoints
} from './geometry'
import { SketchState } from './sketch-state'

export type Tool = 'pointer' | 'line' | 'half' | 'parab' | 'free' | 'clip'

/** Display layout: reference units (see geometry.ts) → SVG units. The width is fixed; the height follows the space available. */
const VIEW_W = 600
const X0 = 44
const RIGHT_MARGIN = 34
const SX = (VIEW_W - X0 - RIGHT_MARGIN) / ABS
const PANEL_GAP = 8
const MIN_VIEW_H = 300
const MAX_VIEW_H = 1400

interface Layout {
	sy: number
	top: number[]
	bottom: number[]
	zero: number[]
}

/** The blank canvas of the instructions is one big graph whose limits are the edges of the canvas */
function blankLayout(viewH: number): Layout {
	const { min, max } = AXIS_LIMITS[0]
	const sy = viewH / (max - min)
	return { sy, top: [0, 0, 0], bottom: [viewH, viewH, viewH], zero: [max * sy, max * sy, max * sy] }
}

function layoutFor(viewH: number): Layout {
	const panelH = (viewH - 2 * PANEL_GAP) / 3
	const sy = (panelH - 16) / 90
	const top = [0, 1, 2].map(i => i * (panelH + PANEL_GAP))
	const bottom = top.map(t => t + panelH)
	// position is drawn from the bottom of its panel; velocity and acceleration are centred
	const zero = [bottom[0] - 10, top[1] + panelH / 2, top[2] + panelH / 2]
	return { sy, top, bottom, zero }
}

const HANDLE_HIT_PX = 20
const SEGMENT_HIT_PX = 14
const MIN_DRAG_PX = 7
const MIN_CURVE_WIDTH = 6

type Drag =
	| { mode: 'create', tool: Shape, axis: Axis, start: Pt, current: Pt }
	| { mode: 'free', axis: Axis, points: Pt[] }
	| { mode: 'move', id: number, start: Pt, original: Segment }
	| { mode: 'handle', id: number, kind: HandleKind, original: Segment }
	| { mode: 'clip', id: number, axis: Axis, from: number, to: number }

const COLORS: Record<Axis, string> = {
	0: 'var(--position)',
	1: 'var(--velocity)',
	2: 'var(--acceleration)'
}

interface DrawnSegment {
	id: number
	axis: Axis
	path: string
	color: string
	selected: boolean
	problem: boolean
}

@Component({
	selector: 'gt-sketch-editor',
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './sketch-editor.html',
	styleUrl: './sketch-editor.scss'
})
export class SketchEditor {
	state = input.required<SketchState>()
	/** Emitted when the student asks for feedback (the "?" tool) */
	check = output<void>()
	/** A blank canvas: no axes, tick marks or labels (used for the drawing instructions) */
	blank = input(false)

	protected readonly tool = signal<Tool>('line')
	protected readonly drag = signal<Drag | null>(null)
	/** Pointer position (SVG units) while the cutting tool is hovering over the s vs. t graph */
	protected readonly hover = signal<{ x: number, y: number } | null>(null)

	private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg')

	constructor() {
		const destroyRef = inject(DestroyRef)
		afterNextRender(() => {
			const el = this.svg().nativeElement
			const update = () => {
				const { width, height } = el.getBoundingClientRect()
				if (width > 0 && height > 0) {
					this.viewH.set(Math.round(Math.min(MAX_VIEW_H, Math.max(MIN_VIEW_H, VIEW_W * height / width))))
				}
			}
			update()
			const observer = new ResizeObserver(update)
			observer.observe(el)
			destroyRef.onDestroy(() => observer.disconnect())
		})
	}

	protected readonly viewH = signal(440)
	protected readonly lay = computed(() => this.blank() ? blankLayout(this.viewH()) : layoutFor(this.viewH()))
	/** Left edge and horizontal scale of the graphs (the blank canvas uses its whole width) */
	private readonly ox = computed(() => this.blank() ? 0 : X0)
	private readonly sx = computed(() => this.blank() ? VIEW_W / ABS : SX)
	/** Everything is drawn in black on the blank canvas */
	private colorOf(axis: Axis) { return this.blank() ? '#111' : COLORS[axis] }
	protected readonly viewBox = computed(() => `0 0 ${VIEW_W} ${this.viewH()}`)
	protected readonly axes: Axis[] = [0, 1, 2]
	protected readonly labels = ['s', 'v', 'a']
	protected readonly colors = COLORS
	protected readonly x0 = X0
	protected readonly xEnd = X0 + ABS * SX

	protected readonly toolList: { id: Tool, label: string }[] = [
		{ id: 'pointer', label: 'Select and edit' },
		{ id: 'line', label: 'Line' },
		{ id: 'half', label: 'Half parabola' },
		{ id: 'parab', label: 'Full parabola' },
		{ id: 'clip', label: 'Clip or restore a curve' },
		{ id: 'free', label: 'Freehand curve' }
	]

	protected readonly canDelete = computed(() => this.state().selected() !== null)
	protected readonly canRestore = computed(() => {
		const sel = this.state().selected()
		return sel !== null && sel.shape !== 'line' && sel.clip !== undefined
	})

	protected readonly ticks = computed(() => this.state().ticks().map(t => X0 + t * SX))

	protected readonly drawn = computed<DrawnSegment[]>(() => {
		const state = this.state()
		const selected = state.selectedId()
		const problem = state.highlightId()
		return state.segments().map(seg => ({
			id: seg.id,
			axis: seg.axis,
			path: this.pathOf(seg),
			color: this.colorOf(seg.axis),
			selected: seg.id === selected,
			problem: seg.id === problem
		}))
	})

	protected readonly handles = computed(() => {
		const sel = this.state().selected()
		if (!sel) { return [] }
		return handlesOf(sel).map(h => ({
			kind: h.kind,
			big: h.big,
			x: this.ox() + h.t * this.sx(),
			y: this.lay().zero[sel.axis] - h.y * this.lay().sy,
			color: this.colorOf(sel.axis)
		}))
	})

	/** Segment or stroke being drawn right now */
	protected readonly draft = computed(() => {
		const drag = this.drag()
		if (!drag) { return null }

		if (drag.mode === 'create') {
			const seg = this.createSegment(drag, 0)
			return seg ? { path: this.pathOf(seg), color: this.colorOf(drag.axis) } : null
		}
		if (drag.mode === 'free') {
			return { path: this.polyline(drag.axis, drag.points), color: this.colorOf(drag.axis) }
		}
		return null
	})

	protected readonly clipHint = computed(() => {
		const drag = this.drag()
		if (!drag || drag.mode !== 'clip') { return null }
		const y = this.blank() ? (this.hover()?.y ?? this.viewH() / 2) : this.lay().zero[drag.axis] - (drag.axis === 0 ? 30 : 0) * this.lay().sy
		return { x1: this.ox() + drag.from * this.sx(), x2: this.ox() + drag.to * this.sx(), y, color: this.colorOf(drag.axis) }
	})

	// ------------------------------------------------------------------------------------------
	// Toolbar
	// ------------------------------------------------------------------------------------------

	protected choose(tool: Tool) {
		this.tool.set(tool)
		this.hover.set(null)
		if (tool !== 'pointer' && tool !== 'clip') { this.state().select(null) }
	}

	protected deleteSelected() { this.state().removeSelected() }

	protected clearAll() {
		this.state().clear()
	}

	protected restoreSelected() {
		const sel = this.state().selected()
		if (sel) { this.state().update(sel.id, restoreSegment) }
	}

	@HostListener('document:keydown', ['$event'])
	protected onKey(event: KeyboardEvent) {
		if (event.key !== 'Backspace' && event.key !== 'Delete') { return }
		const target = event.target as HTMLElement | null
		if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) { return }
		if (this.state().selectedId() !== null) {
			event.preventDefault()
			this.state().removeSelected()
		}
	}

	// ------------------------------------------------------------------------------------------
	// Pointer handling (mouse, pen and touch behave identically)
	// ------------------------------------------------------------------------------------------

	protected onDown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) { return }

		const px = this.toSvg(event)
		const axis = this.axisAt(px.y)
		const pt = this.fromSvg(px, axis)
		const state = this.state()
		const tool = this.tool()

		this.svg().nativeElement.setPointerCapture(event.pointerId)
		event.preventDefault()

		// The handles of a selected segment can always be grabbed
		const selected = state.selected()
		if (selected && (tool === 'pointer')) {
			const handle = this.handleAt(selected, px)
			if (handle) {
				this.drag.set(handle === 'move'
					? { mode: 'move', id: selected.id, start: this.fromSvg(px, selected.axis, true), original: selected }
					: { mode: 'handle', id: selected.id, kind: handle, original: selected })
				return
			}
		}

		if (tool === 'pointer' || tool === 'clip') {
			const hit = this.segmentAt(px)
			if (tool === 'pointer') {
				state.select(hit?.id ?? null)
				return
			}
			// Clip tool (s vs. t graph only): a first click picks a curve; then a press beyond one of
			// its end handles starts the cut, which is dragged back toward the curve.
			this.hover.set(this.inClipArea(px) ? px : null)
			if (hit && hit.axis === 0 && hit.shape !== 'line' && hit.id !== state.selectedId()) {
				state.select(hit.id)
				return
			}
			if (selected && selected.axis === 0 && selected.shape !== 'line' && this.inClipArea(px)) {
				const t = this.fromSvg(px, 0, true).t
				const [a, b] = rangeOf(selected)
				if (t < a || t > b) {
					this.drag.set({ mode: 'clip', id: selected.id, axis: 0, from: t, to: t })
				}
			}
			return
		}

		// Drawing tools
		state.select(null)
		if (tool === 'free') {
			this.drag.set({ mode: 'free', axis, points: [pt] })
			return
		}

		const start = this.snapP(pt, axis)
		this.drag.set({ mode: 'create', tool, axis, start, current: start })
	}

	protected onMove(event: PointerEvent) {
		const drag = this.drag()
		const px = this.toSvg(event)
		if (this.tool() === 'clip') { this.hover.set(this.inClipArea(px) ? px : null) }
		if (!drag) { return }

		const state = this.state()

		switch (drag.mode) {
			case 'create': {
				const pt = this.fromSvg(px, drag.axis, true)
				const t = this.snapT(pt.t)
				const limits = AXIS_LIMITS[drag.axis]
				this.drag.set({ ...drag, current: { t, y: clamp(pt.y, limits.min, limits.max) } })
				break
			}
			case 'free': {
				const pt = this.fromSvg(px, drag.axis, true)
				this.drag.set({ ...drag, points: [...drag.points, pt] })
				break
			}
			case 'move': {
				const pt = this.fromSvg(px, drag.original.axis, true)
				const snapper = this.snapper(drag.original)
				state.update(drag.id, () => moveSegment(drag.original, pt.t - drag.start.t, pt.y - drag.start.y, snapper))
				break
			}
			case 'handle': {
				const pt = this.fromSvg(px, drag.original.axis, true)
				const snapper = this.snapper(drag.original)
				state.update(drag.id, () => dragHandle(drag.original, drag.kind, pt, snapper))
				break
			}
			case 'clip': {
				const pt = this.fromSvg(px, drag.axis, true)
				this.drag.set({ ...drag, to: clamp(pt.t, 0, ABS) })
				break
			}
		}
	}

	protected onUp(event: PointerEvent) {
		const drag = this.drag()
		if (!drag) { return }
		this.drag.set(null)

		const state = this.state()

		switch (drag.mode) {
			case 'create': {
				const seg = this.createSegment(drag, state.newId())
				if (seg && this.farEnough(drag.start, drag.current, seg.shape)) {
					state.add(seg)
					state.select(seg.id)
					this.tool.set('pointer')
				}
				break
			}
			case 'free': {
				const seg = fitFreehand(this.snapStroke(drag.points, drag.axis), drag.axis, state.newId())
				if (seg) {
					state.add(seg)
					state.select(seg.id)
					this.tool.set('pointer')
				}
				break
			}
			case 'clip': {
				const seg = state.segments().find(s => s.id === drag.id)
				if (seg) {
					const snapper = this.snapper(seg)
					state.update(seg.id, s => clipSegment(s, drag.from, drag.to, snapper))
				}
				break
			}
		}

		if (this.svg().nativeElement.hasPointerCapture(event.pointerId)) {
			this.svg().nativeElement.releasePointerCapture(event.pointerId)
		}
	}

	protected onCancel() { this.drag.set(null); this.hover.set(null) }

	protected onLeave() { this.hover.set(null) }

	/** The cutting tool works on the s vs. t graph only */
	private inClipArea(px: { x: number, y: number }): boolean {
		const lay = this.lay()
		return px.y >= lay.top[0] && px.y <= lay.bottom[0] && px.x >= this.ox() && px.x <= this.ox() + ABS * this.sx()
	}

	// ------------------------------------------------------------------------------------------
	// Helpers
	// ------------------------------------------------------------------------------------------

	/** Snapping to tick marks and to other segments (not on the blank canvas, where end points are free) */
	private snapT(t: number, excludeId?: number): number {
		return this.blank() ? t : this.state().snapTime(t, excludeId)
	}

	private snapP(p: Pt, axis: Axis, excludeId?: number): Pt {
		return this.blank() ? p : this.state().snapPoint(p, axis, excludeId)
	}

	private snapper(seg: Segment): Snapper {
		return {
			time: t => this.snapT(t, seg.id),
			point: p => this.snapP(p, seg.axis, seg.id)
		}
	}

	private createSegment(drag: Extract<Drag, { mode: 'create' }>, id: number): Segment | null {
		const { start, current } = drag
		if (drag.tool === 'line') {
			return { id, axis: drag.axis, shape: 'line', p0: start, p1: current }
		}
		if (Math.abs(current.t - start.t) < 1) { return null }

		return {
			id, axis: drag.axis, shape: drag.tool,
			p0: start,
			// a full parabola's end points share the first height; the second corner sets the vertex
			p1: current
		}
	}

	private farEnough(a: Pt, b: Pt, shape: Shape) {
		const dx = (b.t - a.t) * this.sx()
		const dy = (b.y - a.y) * this.lay().sy
		if (Math.hypot(dx, dy) < MIN_DRAG_PX || (b.t - a.t) ** 2 + (b.y - a.y) ** 2 < MIN_DRAG2) { return false }
		return shape === 'line' ? Math.abs(b.t - a.t) >= 1 : Math.abs(b.t - a.t) >= MIN_CURVE_WIDTH
	}

	/** Snaps the first and last point of a freehand stroke like any other end points */
	private snapStroke(points: Pt[], axis: Axis): Pt[] {
		if (points.length < 2) { return points }
		const out = points.slice()
		out[0] = this.snapP(out[0], axis)
		out[out.length - 1] = this.snapP(out[out.length - 1], axis)
		return out
	}

	private pathOf(seg: Segment): string {
		return this.polyline(seg.axis, samplePoints(seg))
	}

	private polyline(axis: Axis, points: Pt[]): string {
		return points
			.map((p, i) => `${i ? 'L' : 'M'}${(this.ox() + p.t * this.sx()).toFixed(1)},${(this.lay().zero[axis] - p.y * this.lay().sy).toFixed(1)}`)
			.join(' ')
	}

	private toSvg(event: PointerEvent): { x: number, y: number } {
		const el = this.svg().nativeElement
		const ctm = el.getScreenCTM()
		if (!ctm) { return { x: 0, y: 0 } }
		const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse())
		return { x: p.x, y: p.y }
	}

	private axisAt(y: number): Axis {
		if (this.blank()) { return 0 }
		const { top, bottom } = this.lay()
		return y < (bottom[0] + top[1]) / 2 ? 0 : (y < (bottom[1] + top[2]) / 2 ? 1 : 2)
	}

	/** SVG point → reference units of a graph; with `free` the point may lie beyond the graph's limits */
	private fromSvg(px: { x: number, y: number }, axis: Axis, free = false): Pt {
		const t = (px.x - this.ox()) / this.sx()
		const y = (this.lay().zero[axis] - px.y) / this.lay().sy
		if (free) { return { t: clamp(t, 0, ABS), y } }
		const limits = AXIS_LIMITS[axis]
		return { t: clamp(t, 0, ABS), y: clamp(y, limits.min, limits.max) }
	}

	private handleAt(seg: Segment, px: { x: number, y: number }): HandleKind | null {
		let best: { kind: HandleKind, d: number } | null = null
		for (const h of handlesOf(seg)) {
			const d = Math.hypot(this.ox() + h.t * this.sx() - px.x, this.lay().zero[seg.axis] - h.y * this.lay().sy - px.y)
			// the big (move) handle wins ties because it sits among the small ones
			if (d <= HANDLE_HIT_PX && (!best || d < best.d - (h.big ? 6 : 0))) { best = { kind: h.kind, d } }
		}
		return best?.kind ?? null
	}

	private segmentAt(px: { x: number, y: number }): Segment | null {
		const axis = this.axisAt(px.y)
		const pt = this.fromSvg(px, axis, true)
		let best: { seg: Segment, d: number } | null = null

		for (const seg of this.state().segments()) {
			if (seg.axis !== axis) { continue }
			const [lo, hi] = rangeOf(seg)
			if (pt.t < lo - 6 || pt.t > hi + 6) { continue }
			// measure in screen units so that the tolerance feels the same horizontally and vertically
			const d = this.pixelDistance(seg, pt)
			if (d <= SEGMENT_HIT_PX && (!best || d < best.d)) { best = { seg, d } }
		}
		return best?.seg ?? null
	}

	private pixelDistance(seg: Segment, p: Pt): number {
		const scaled = (q: Pt): Pt => ({ t: q.t * this.sx(), y: q.y * this.lay().sy })
		const points = samplePoints(seg, 40).map(scaled)
		const target = scaled(p)
		let best = Infinity
		for (let i = 1; i < points.length; i++) {
			best = Math.min(best, spanDistance(target, points[i - 1], points[i]))
		}
		return best
	}

}

function spanDistance(p: Pt, a: Pt, b: Pt) {
	const dx = b.t - a.t
	const dy = b.y - a.y
	const len2 = dx * dx + dy * dy
	const u = len2 === 0 ? 0 : clamp(((p.t - a.t) * dx + (p.y - a.y) * dy) / len2, 0, 1)
	return Math.hypot(p.t - (a.t + u * dx), p.y - (a.y + u * dy))
}
