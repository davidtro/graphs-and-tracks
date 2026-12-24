import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, model, signal } from '@angular/core'
import { DataType, MotionData } from '../core/types'
import { MODE_NORMAL } from '../core/challenge-setups'

let nextId = 0

/** "Nice" tick values for an axis, in the manner of the d3 library used by the original program. */
export function niceTicks(min: number, max: number, count: number): number[] {
	const span = max - min
	const raw = span / count
	const power = Math.floor(Math.log10(raw))
	const error = raw / 10 ** power
	const step = (error >= Math.sqrt(50) ? 10 : error >= Math.sqrt(10) ? 5 : error >= Math.sqrt(2) ? 2 : 1) * 10 ** power
	const ticks: number[] = []
	for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
		ticks.push(Math.round(v / step) * step)
	}
	return ticks
}

interface GraphKind { type: DataType, name: string, title: string }

const KINDS: GraphKind[] = [
	{ type: 's', name: 'POSITION', title: '(cm)' },
	{ type: 'v', name: 'VELOCITY', title: '(cm/s)' },
	{ type: 'a', name: 'ACCELERATION', title: '(cm/s²)' }
]

const MARGIN = { top: 20, right: 12, bottom: 30, left: 42 }

/** Goal graph (dashed) and the student's trial graphs (solid) for position, velocity or acceleration. */
@Component({
	selector: 'gt-graphs-panel',
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './graphs-panel.html',
	styleUrl: './graphs-panel.scss'
})
export class GraphsPanel {
	/** The motion to match, or null when none is to be shown (Practice and the challenge editor) */
	goal = input<MotionData[] | null>(null)
	/** The latest trials (at most two); the last one is drawn up to `progress` */
	trials = input<MotionData[][]>([])
	/** How much of the latest trial to show, from 0 to 1 */
	progress = input(1)
	active = model<DataType>('s')
	/** Tabs that should pulse to ask the student to select them */
	hint = input<DataType | null>(null)
	mode = input(MODE_NORMAL)

	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
	protected readonly size = signal({ w: 600, h: 300 })
	protected readonly kinds = KINDS
	protected readonly margin = MARGIN
	protected readonly clipId = `gt-trial-clip-${nextId++}`

	protected readonly plot = computed(() => ({
		w: Math.max(50, this.size().w - MARGIN.left - MARGIN.right),
		h: Math.max(50, this.size().h - MARGIN.top - MARGIN.bottom)
	}))

	protected readonly kind = computed(() => KINDS.find(k => k.type === this.active())!)

	private readonly domain = computed<[number, number]>(() => {
		const m = this.mode()
		switch (this.active()) {
			case 's': return [m.domain.position.min, m.domain.position.max]
			case 'v': return [-150, 150]
			default: {
				const max = (m.domain.posts.max - m.domain.posts.min) * 10
				return [-max, max]
			}
		}
	})

	private x = (t: number) => (t / this.mode().simulation.duration) * this.plot().w
	private y = (value: number) => {
		const [lo, hi] = this.domain()
		return this.plot().h * (1 - (value - lo) / (hi - lo))
	}

	protected readonly xTicks = computed(() => [0, 5, 10, 15, 20, 25].map(t => ({ t, x: this.x(t) })))
	protected readonly yTicks = computed(() => {
		const [lo, hi] = this.domain()
		const count = this.active() === 'v' && this.plot().h > 300 ? 15 : this.active() === 's' ? 5 : 5
		return niceTicks(lo, hi, count).map(v => ({ v, y: this.y(v) }))
	})
	protected readonly axisY = computed(() => this.y(0))

	protected readonly goalPath = computed(() => {
		const g = this.goal()
		return g ? this.pathOf(g) : ''
	})

	protected readonly trialPaths = computed(() => this.trials().map(t => this.pathOf(t)))
	protected readonly clipWidth = computed(() => Math.max(0, Math.min(1, this.progress())) * this.plot().w)

	constructor() {
		const destroyRef = inject(DestroyRef)
		afterNextRender(() => {
			const el = this.host.nativeElement.querySelector('.chart') as HTMLElement
			const measure = () => this.size.set({ w: el.clientWidth || 600, h: el.clientHeight || 300 })
			measure()
			const observer = new ResizeObserver(measure)
			observer.observe(el)
			destroyRef.onDestroy(() => observer.disconnect())
		})
	}

	protected select(type: DataType) { this.active.set(type) }

	private pathOf(data: MotionData[]): string {
		const type = this.active() as 's' | 'v' | 'a'
		if (!data.length) { return '' }
		if (type === 'a') {
			// stepBefore: each acceleration value holds over the interval that ends at its sample
			let d = `M${this.x(data[0].t)},${this.y(data[0].a)}`
			for (let i = 1; i < data.length; i++) {
				d += ` V${this.y(data[i].a)} H${this.x(data[i].t)}`
			}
			return d
		}
		return data.map((p, i) => `${i ? 'L' : 'M'}${this.x(p.t).toFixed(1)},${this.y(p[type]).toFixed(1)}`).join(' ')
	}
}
