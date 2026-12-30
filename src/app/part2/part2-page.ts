import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnDestroy, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { combineLatest } from 'rxjs'
import { Motion } from '../core/motion.model'
import { MotionData, MotionSetup } from '../core/types'
import { Challenge, PART2_CHALLENGES } from '../shared/challenges'
import { CustomChallenges } from '../part1/custom-challenges'
import { PART2_EXAMPLES } from './examples'
import { DRAWING_INSTRUCTIONS } from './instructions'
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

type Mode = 'instructions' | 'tutorial' | 'challenge'

@Component({
	selector: 'gt-part2-page',
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [TrackView, SketchEditor, RouterLink],
	templateUrl: './part2-page.html',
	styleUrl: './part2-page.scss'
})
export class Part2Page implements OnDestroy {
	private readonly route = inject(ActivatedRoute)
	private readonly router = inject(Router)
	private readonly progress = inject(ChallengeProgress)
	private readonly customs = inject(CustomChallenges)

	/** The 15 standard challenges, followed by the student's own (made in Part I) */
	protected readonly challenges = computed<Challenge[]>(() => [
		...PART2_CHALLENGES,
		...this.customs.list().map(c => ({
			id: c.id, name: c.name, points: 0, setup: c.goal, level: (['easy', 'medium', 'hard'] as const)[c.difficulty]
		}))
	])

	/**
	 * instructions: how to use the drawing editor, on a blank canvas;
	 * tutorial: full guidance; challenge: no description and little feedback, plus points (Help turns feedback on)
	 */
	protected readonly modeSignal = signal<Mode>(this.route.snapshot.data['mode'] ?? 'instructions')
	protected get mode(): Mode { return this.modeSignal() }

	protected readonly setupsSignal = computed<MotionSetup[]>(() =>
		this.modeSignal() === 'challenge' ? this.challenges().map(c => c.setup) : PART2_EXAMPLES)
	protected get setups(): MotionSetup[] { return this.setupsSignal() }
	protected readonly exampleIndex = signal(0)
	protected readonly rolling = signal(false)
	protected readonly hasRolled = signal(false)
	/** How many times the ball has been rolled, and how many times feedback has been asked for (across examples) */
	private readonly rolls = signal(0)
	protected readonly feedbackAsked = signal(0)
	/** Once the student has used feedback, or rolled a couple of times, the how-to reminders go away to leave room */
	protected readonly coached = computed(() => this.feedbackAsked() > 0 || this.rolls() >= 2)

	private markRolled() {
		this.hasRolled.set(true)
		this.rolls.update(n => n + 1)
	}
	private readonly rolledPosition = signal<number | null>(null)

	protected readonly steps = DRAWING_INSTRUCTIONS
	/** How many things Back and Next step through */
	protected readonly count = computed(() => this.modeSignal() === 'instructions' ? this.steps.length : this.setups.length)
	protected readonly step = computed(() => this.steps[this.exampleIndex()] ?? this.steps[0])

	/** The student asked for Help on this challenge: full feedback, but no points */
	protected readonly helped = signal(false)

	protected readonly setup = computed(() => this.setups[this.exampleIndex()] ?? this.setups[0])
	protected readonly ballX = computed(() => this.rolledPosition() ?? this.setup().position)
	protected readonly description = computed(() =>
		buildDescription(deriveMotionEvents(this.setup())))

	protected readonly challenge = computed(() =>
		this.mode === 'challenge' ? this.challenges()[this.exampleIndex()] : null)

	protected readonly title = computed(() => {
		switch (this.mode) {
			case 'instructions': return this.step().title
			case 'tutorial': return 'Welcome to Part II -- From Motion to Graphs'
			default: {
				const c = this.challenge()!
				return c.points ? `${c.name} (${c.points} points)` : c.name
			}
		}
	})

	protected readonly counter = computed(() => {
		const n = this.exampleIndex() + 1
		switch (this.mode) {
			case 'instructions': return `Drawing Instructions ${n} of ${this.steps.length}`
			case 'tutorial': return `Tutorial Example ${n} of ${this.setups.length}`
			default: {
				const c = this.challenge()!
				return c.points ? `${c.name} of ${PART2_CHALLENGES.length}` : `Your own challenge: ${c.name}`
			}
		}
	})

	constructor() {
		combineLatest([this.route.data, this.route.paramMap])
			.pipe(takeUntilDestroyed(inject(DestroyRef)))
			.subscribe(([data, params]) => {
				const mode: Mode = data['mode'] ?? 'instructions'
				this.modeSignal.set(mode)
				if (mode === 'challenge') {
					const index = this.challenges().findIndex(c => c.id === params.get('id'))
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
	protected readonly lastIndex = computed(() => this.count() - 1)
	protected next() { this.select(this.exampleIndex() + 1) }

	protected get detailed() { return this.mode === 'tutorial' }

	/** Splits text on ** markers into plain and bold pieces (the instructions are written with **bold** words) */
	protected pieces(text: string): { text: string, bold: boolean }[] {
		return text.split('**').map((t, i) => ({ text: t, bold: i % 2 === 1 })).filter(p => p.text)
	}

	/** Help: feedback for this challenge from now on, and its points are taken back. */
	protected askHelp() {
		const c = this.challenge()
		if (!c || this.helped()) { return }
		const ok = confirm('Help turns on feedback for this challenge. You will not earn points for it while you use Help, and any points you already earned for it are taken back.\n\nTurn on Help?')
		if (!ok) { return }
		this.progress.reset(2, c.id)
		this.helped.set(true)
		this.feedback.set([{ kind: 'info', text: 'Help is on for this challenge. Sketch your graphs and click ? (or press Enter) for feedback.' }])
	}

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
		if (this.mode === 'instructions') {
			this.feedback.set([{ kind: 'info', text: 'Normally, after viewing a motion of the ball and sketching graphs, you would get feedback with this icon. You will see an example of motion when you go on to the Tutorial.' }])
			return
		}
		if (!this.hasRolled()) {
			this.feedback.set([{ kind: 'info', text: 'Be sure to roll the ball and watch it carefully before you sketch.' }])
			return
		}
		this.feedbackAsked.update(n => n + 1)
		const sketch = this.sketch
		const result: Feedback = judge({
			events: deriveMotionEvents(this.setup()),
			graphs: [sketch.records(0), sketch.records(1), sketch.records(2)],
			modified: [...sketch.modified] as [boolean, boolean, boolean]
		})
		sketch.modified.fill(false)

		if (this.mode === 'tutorial' || this.helped()) {
			// Tutorial (and a challenge with Help on): all match feedback, with the problem section highlighted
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
					+ (first && c.points ? `  You have earned another ${c.points} points.` : '')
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
			this.markRolled()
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
				this.markRolled()
				this.resetTimer = setTimeout(() => {
					this.simTime = 0
					this.rolledPosition.set(null)
					this.rolling.set(false)
				}, PAUSE_AT_END_MS)
			} else {
				// a section finished: the ball stays at its end
				this.rolling.set(false)
				this.markRolled()
			}
		}

		this.frame = requestAnimationFrame(step)
	}

	ngOnDestroy() { this.stopAnimation(); clearTimeout(this.holdTimer) }

	private select(index: number) {
		const clamped = Math.min(Math.max(index, 0), this.count() - 1)
		if (clamped === this.exampleIndex()) { return }

		if (this.mode === 'challenge') {
			// the route's id parameter drives the change (see the constructor)
			void this.router.navigate(['/part2/challenges', this.challenges()[clamped].id])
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
		if (this.mode !== 'instructions') {
			// the instructions keep whatever the student has drawn while trying out the tools
			this.sketch.clear()
			this.sketch.modified.fill(false)
		}
		this.helped.set(false)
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
