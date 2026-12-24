import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model, output } from '@angular/core'

/**
 * A row of values (for example the starting positions 0, 50 … 500) from which one is chosen by tapping
 * a value or by dragging along the strip.
 */
@Component({
	selector: 'gt-scale',
	changeDetection: ChangeDetectionStrategy.OnPush,
	template: `
		<div class="strip" role="slider" tabindex="0"
			[style.--n]="values().length" [style.--color]="color()"
			[attr.aria-label]="label()" [attr.aria-valuenow]="value()"
			[attr.aria-valuemin]="values()[0]" [attr.aria-valuemax]="values()[values().length - 1]"
			(pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)" (pointercancel)="up($event)"
			(keydown)="key($event)">
			@for (v of values(); track v) {
				<span class="tick" [class.selected]="v === value()">{{ v }}</span>
			}
		</div>
	`,
	styleUrl: './scale.scss'
})
export class Scale {
	values = input.required<number[]>()
	value = model.required<number>()
	color = input('#333')
	label = input('')
	disabled = input(false)
	/** Fires whenever the strip is pressed, even when the value does not change */
	touched = output<void>()

	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
	private dragging = false

	protected readonly index = computed(() => this.values().indexOf(this.value()))

	protected down(event: PointerEvent) {
		if (this.disabled() || (event.pointerType === 'mouse' && event.button !== 0)) { return }
		this.dragging = true
		this.touched.emit()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		this.pick(event)
	}

	protected move(event: PointerEvent) {
		if (this.dragging) { this.pick(event) }
	}

	protected up(event: PointerEvent) {
		this.dragging = false
		const el = event.currentTarget as HTMLElement
		if (el.hasPointerCapture(event.pointerId)) { el.releasePointerCapture(event.pointerId) }
	}

	protected key(event: KeyboardEvent) {
		if (this.disabled()) { return }
		const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0
		if (!step) { return }
		event.preventDefault()
		const next = this.values()[Math.min(Math.max(this.index() + step, 0), this.values().length - 1)]
		this.value.set(next)
	}

	private pick(event: PointerEvent) {
		const rect = this.host.nativeElement.querySelector('.strip')!.getBoundingClientRect()
		const n = this.values().length
		const i = Math.min(n - 1, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * n)))
		const next = this.values()[i]
		if (next !== this.value()) { this.value.set(next) }
	}
}
