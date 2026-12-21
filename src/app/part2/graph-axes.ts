import { ChangeDetectionStrategy, Component } from '@angular/core'

interface Panel {
	label: string
	color: string
	top: number
	bottom: number
	/** y of the zero line (the t axis) */
	zero: number
}

/**
 * Three stacked, empty graphs (s, v, a versus t), laid out like the original program.
 * This is the surface the sketching editor will draw on.
 */
@Component({
	selector: 'gt-graph-axes',
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './graph-axes.html',
	styleUrl: './graph-axes.scss'
})
export class GraphAxes {
	protected readonly width = 600
	protected readonly height = 330
	protected readonly left = 44
	protected readonly right = 566

	protected readonly panels: Panel[] = [
		{ label: 's', color: 'var(--position)', top: 6, bottom: 104, zero: 96 },
		{ label: 'v', color: 'var(--velocity)', top: 114, bottom: 214, zero: 164 },
		{ label: 'a', color: 'var(--acceleration)', top: 224, bottom: 324, zero: 274 }
	]
}
