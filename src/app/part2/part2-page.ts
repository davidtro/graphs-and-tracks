import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnDestroy, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router } from '@angular/router'
import { combineLatest } from 'rxjs'
import { Motion } from '../core/motion.model'
import { MotionData, MotionSetup } from '../core/types'
import { PART2_CHALLENGES } from '../shared/challenges'
import { PART2_EXAMPLES } from './examples'
import { buildDescription, deriveMotionEvents } from './motion-events'
import { Feedback, FeedbackMessage, judge } from './sketch/checker'
import { SketchEditor } from './sketch/sketch-editor'
import { SketchState } from './sketch/sketch-state'
import { ChallengeProgress } from '../shared/progress'
import { TrackView } from './track-view'

/** Seconds of real time the animation takes for the full 25 s of simulated motion */
const ANIMATION_SECONDS = 10
const SIMULATED_SECONDS = 25
const PAUSE_AT_END_MS = 900
const HOLD_MS = 350

/** Position at simulated time t, by linear interpolation of the simulation steps. */
export function positionAt(data: MotionData[], t: number): number {
	if (t <= data[0].t) { return data[0].s }
	const last = data[data.length - 1]
	if (t >= last.t) { return last.s }

	let lo = 0
	let hi = data.length - 1
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1
		if (data[mid].t <= t) { lo = mid } else { hi = mid }
	}

	const span = data[hi].t - data[lo].t
	return span === 0 ? data[hi].s : data[lo].s + (data[hi].s - data[lo].s) * (t - data[lo].t) / span
}

type Mode = 'tutorial' | 'practice' | 'challenge'

@Component({
	selector: 'gt-part2-page',
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [TrackView, SketchEditor],
	templateUrl: './part2-page.html',
	styleUrl: './part2-page.scss'
})
export class Part2Page implements OnDestroy {
	private readonly route = inject(ActivatedRoute)
	private readonly router = inject(Router)
	private readonly progress = inject(ChallengeProgress)

	/** tutorial: full guidance; practice: no verbal description or detailed feedback; challenge: practice plus points */
	protected readonly modeSignal = signal<Mode>(this.route.snapshot.data['mode'] ?? 'tutorial')
	protected get mode(): Mode { return this.modeSignal() }

	protected readonly setupsSignal = computed<MotionSetup[]>(() =>
		this.modeSignal() === 'challenge' ? PART2_CHALLENGES.map(c => c.setup) : PART2_EXAMPLES)
	protected get setups(): MotionSetup[] { return this.setupsSignal() }
	protected readonly exampleIndex = signal(0)
	protected readonly rolling = signal(false)
	protected readonly hasRolled = signal(false)
	private readonly rolledPosition = signal<number | null>(null)

	protected readonly setup = computed(() => this.setups[this.exampleIndex()])
	protected readonly ballX = computed(() => this.rolledPosition() ?? this.setup().position)
	protected readonly description = computed(() =>
		buildDescription(deriveMotionEvents(this.setup())))

	protected readonly challenge = computed(() =>
		this.mode === 'challenge' ? PART2_CHALLENGES[this.exampleIndex()] : null)

	protected readonly title = computed(() => {
		switch (this.mode) {
			case 'tutorial': return 'Welcome to Part II -- From Motion to Graphs'
			case 'practice': return 'Practice'
			default: {
				const c = this.challenge()!
				return `${c.name} (${c.points} points)`
			}
		}
	})

	protected readonly counter = computed(() => {
		const n = this.exampleIndex() + 1
		switch (this.mode) {
			case 'tutorial': return `Tutorial Example ${n} of ${this.setups.length}`
			case 'practice': return `Practice Example ${n} of ${this.setups.length}`
			default: return `${this.challenge()!.name} of ${this.setups.length}`
		}
	})

	constructor() {
		combineLatest([this.route.data, this.route.paramMap])
			.pipe(takeUntilDestroyed(inject(DestroyRef)))
			.subscribe(([data, params]) => {
				const mode: Mode = data['mode'] ?? 'tutorial'
				this.modeSignal.set(mode)
				if (mode === 'challenge') {
					const index = PART2_CHALLENGES.findIndex(c => c.id === params.get('id'))
					if (index < 0) {
						void this.router.navigate(['/part2/challenges'])
						return
					}
					this.apply(index)
				} else {
					this.apply(0)
				}
			})
	}

	private frame = 0
	private resetTimer: ReturnType<typeof setTimeout> | undefined

	protected previous() { this.select(this.exampleIndex() - 1) }
	protected next() { this.select(this.exampleIndex() + 1) }

	protected get detailed() { return this.mode === 'tutorial' }

	protected readonly sketch = new SketchState()
	protected readonly feedback = signal<FeedbackMessage[]>([])

	private holdTimer: ReturnType<typeof setTimeout> | undefined
	private held = false
	private sectionMode = false
	/** Simulated time at which the ball currently stands */
	private simTime = 0

	/** Enter does the same as the "?" tool (but leaves buttons and fields to behave as usual). */
	@HostListener('document:keydown', ['$event'])
	protected onKey(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.repeat) { return }
		const target = event.target as HTMLElement | null
		if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.closest('footer'))) { return }
		event.preventDefault()
		this.check()
	}

	/** The "?" tool */
	protected check() {
		if (!this.hasRolled()) {
			this.feedback.set([{ kind: 'info', text: 'Be sure to roll the ball and watch it carefully before you sketch.' }])
			return
		}
		if (this.mode === 'practice') {
			// Practice: no match feedback. (Feedback about use of the drawing tools is still to come.)
			this.sketch.modified.fill(false)
			this.sketch.highlightId.set(null)
			this.feedback.set([])
			return
		}

		const sketch = this.sketch
		const result: Feedback = judge({
			events: deriveMotionEvents(this.setup()),
			graphs: [sketch.records(0), sketch.records(1), sketch.records(2)],
			modified: [...sketch.modified] as [boolean, boolean, boolean]
		})
		sketch.modified.fill(false)

		if (this.mode === 'tutorial') {
			// Tutorial: all match feedback, with the problem section highlighted
			sketch.highlightId.set(result.highlightId)
			this.feedback.set(result.messages)
			return
		}

		// Challenges: only say which graphs are right and whether all of them are
		sketch.highlightId.set(null)
		const messages: FeedbackMessage[] = result.messages.filter(m => m.kind === 'kudos')
		if (result.complete) {
			const c = this.challenge()!
			const first = this.progress.complete(2, c.id)
			messages.push({
				kind: 'congrats',
				text: 'Congratulations!  Your graphs are qualitatively correct and consistent with each other.'
					+ (first ? `  You have earned another ${c.points} points.` : '')
			})
			messages.push({
				kind: 'info',
				text: 'Select another Challenge with the Back and Next buttons, or go to the list by clicking on Challenges above.'
			})
		}
		this.feedback.set(messages)
	}

	/**
	 * Quick press: roll the whole motion (or, in one-section mode, the rest of it).
	 * Press and hold: roll one section at a time; the ball stays where the section ends.
	 */
	protected pressStart(event: PointerEvent) {
		event.preventDefault()
		if (this.rolling()) { return }
		this.held = false
		clearTimeout(this.holdTimer)
		this.holdTimer = setTimeout(() => {
			this.held = true
			this.sectionMode = true
			const data = Motion.fromSetup(this.setup()).data
			const endOfRun = data[data.length - 1].t
			const sections = deriveMotionEvents(this.setup()).sections

			// after the last section, start over from the beginning
			if (this.simTime >= endOfRun - 1e-6) { this.simTime = 0 }
			const section = sections.find(s => s.end.t > this.simTime + 1e-6)
			this.animate(this.simTime, section ? section.end.t : endOfRun, false)
		}, HOLD_MS)
	}

	protected pressEnd() {
		clearTimeout(this.holdTimer)
		if (this.held) {
			// leave the ball wherever it is
			this.held = false
			cancelAnimationFrame(this.frame)
			this.rolling.set(false)
			this.hasRolled.set(true)
		} else if (!this.rolling()) {
			// a plain click ends one-section mode and carries on to the end of the run
			const from = this.sectionMode ? this.simTime : 0
			this.sectionMode = false
			this.animate(from, Number.POSITIVE_INFINITY, true)
		}
	}

	private animate(from: number, to: number, reset: boolean) {
		this.stopAnimation()
		const data = Motion.fromSetup(this.setup()).data
		const endTime = Math.min(to, data[data.length - 1].t)
		const speed = SIMULATED_SECONDS / ANIMATION_SECONDS // simulated seconds per real second

		this.rolling.set(true)
		const started = performance.now()

		const step = (now: number) => {
			const t = Math.min(from + ((now - started) / 1000) * speed, endTime)
			this.simTime = t
			this.rolledPosition.set(positionAt(data, t))

			if (t < endTime) {
				this.frame = requestAnimationFrame(step)
			} else if (reset) {
				this.hasRolled.set(true)
				this.resetTimer = setTimeout(() => {
					this.simTime = 0
					this.rolledPosition.set(null)
					this.rolling.set(false)
				}, PAUSE_AT_END_MS)
			} else {
				// a section finished: the ball stays at its end
				this.rolling.set(false)
				this.hasRolled.set(true)
			}
		}

		this.frame = requestAnimationFrame(step)
	}

	ngOnDestroy() { this.stopAnimation(); clearTimeout(this.holdTimer) }

	private select(index: number) {
		const clamped = Math.min(Math.max(index, 0), this.setups.length - 1)
		if (clamped === this.exampleIndex()) { return }

		if (this.mode === 'challenge') {
			// the route's id parameter drives the change (see the constructor)
			void this.router.navigate(['/part2/challenges', PART2_CHALLENGES[clamped].id])
		} else {
			this.apply(clamped)
		}
	}

	/** Moves to another example or challenge with a clean slate. */
	private apply(index: number) {
		this.stopAnimation()
		this.rolledPosition.set(null)
		this.rolling.set(false)
		this.hasRolled.set(false)
		this.sketch.clear()
		this.sketch.modified.fill(false)
		this.feedback.set([])
		this.sectionMode = false
		this.simTime = 0
		this.exampleIndex.set(index)
	}

	private stopAnimation() {
		cancelAnimationFrame(this.frame)
		clearTimeout(this.resetTimer)
	}
}
