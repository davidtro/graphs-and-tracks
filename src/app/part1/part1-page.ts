import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnDestroy, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { combineLatest } from 'rxjs'
import {
	INITIAL_SETUP, MODE_NORMAL, PRACTICE_SETUP, TUTORIAL_CHALLENGE, TUTORIAL_CHALLENGE_SETUP
} from '../core/challenge-setups'
import { ANIMATION_DURATION } from '../core/settings'
import { interpolate } from '../core/helpers'
import { Motion } from '../core/motion.model'
import { DataType, MotionData, MotionSetup, TrialError, UI_CONTROL } from '../core/types'
import { PART1_CHALLENGES } from '../shared/challenges'
import { ChallengeProgress } from '../shared/progress'
import { CustomChallenges, Difficulty, encodeChallenge } from './custom-challenges'
import { GraphsPanel } from './graphs-panel'
import { HINT_MESSAGES, KUDOS, Message, TUTORIAL_STEPS, TutorialStep } from './messages'
import { Scale } from './scale'
import { TrackEditor } from './track-editor'

export type Kind = 'challenge' | 'practice' | 'tutorial' | 'editor'

const SETUP_KEY = 'graphs-and-tracks.part1.setup'
const HOLD_MS = 350
const mode = MODE_NORMAL
const range = (r: { min: number, max: number, step: number }) =>
	Array.from({ length: Math.floor((r.max - r.min) / r.step) + 1 }, (_, i) => r.min + i * r.step)
const sample = <T>(items: T | T[]): T => (Array.isArray(items) ? items[Math.floor(Math.random() * items.length)] : items)

interface Current {
	id: string
	name: string
	goal: MotionSetup
	custom: boolean
	level: 'easy' | 'medium' | 'hard'
	points: number
}

@Component({
	selector: 'gt-part1-page',
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [RouterLink, GraphsPanel, Scale, TrackEditor],
	templateUrl: './part1-page.html',
	styleUrl: './part1-page.scss'
})
export class Part1Page implements OnDestroy {
	private readonly route = inject(ActivatedRoute)
	private readonly router = inject(Router)
	private readonly progress = inject(ChallengeProgress)
	private readonly customs = inject(CustomChallenges)

	protected readonly kind = signal<Kind>('challenge')
	protected readonly current = signal<Current | null>(null)

	// the student's arrangement
	protected readonly posts = signal<number[]>([...INITIAL_SETUP.posts])
	protected readonly position = signal(INITIAL_SETUP.position)
	protected readonly velocity = signal(INITIAL_SETUP.velocity)

	// what is on show
	protected readonly ballCm = signal(0)
	protected readonly rolling = signal(false)
	protected readonly trials = signal<MotionData[][]>([])
	protected readonly progressRatio = signal(1)
	protected readonly activeGraph = signal<DataType>('s')
	protected readonly fall = signal<{ ramp: number, velocity: number, run: number } | null>(null)

	// the goal
	private goalMotion: Motion | null = null
	protected readonly goalData = signal<MotionData[] | null>(null)
	protected readonly showGoal = computed(() => (this.kind() === 'challenge' || this.kind() === 'tutorial') ? this.goalData() : null)

	// messages, hints, status
	protected readonly message = signal<Message | null>(null)
	protected readonly hintsEnabled = signal(false)
	protected readonly hintDismissed = signal(true)
	protected readonly canShowSolution = signal(false)
	protected readonly attempts = signal(0)
	protected readonly complete = signal(false)
	protected readonly statusBump = signal(0)
	private hintsUsed = false
	private usedSolution = false

	// highlights
	protected readonly tabHint = signal<DataType | null>(null)
	protected readonly scaleHint = signal<'s' | 'v' | 'b' | null>(null)
	protected readonly postHint = signal<number | null>(null)
	protected readonly rampHint = signal<number | null>(null)

	// tutorial
	protected readonly stepIndex = signal(-1)
	protected readonly requires = signal<UI_CONTROL[]>([])
	private step: TutorialStep | null = null
	private waitingForAnimationEnd = false

	// editor
	protected readonly newName = signal('')
	protected readonly newDifficulty = signal<Difficulty>(1)
	protected readonly motionDone = signal(false)
	protected readonly canSave = computed(() => this.motionDone() && this.newName().trim().length > 0)

	// dialogs
	protected readonly shareLink = signal('')
	protected readonly confirmingDelete = signal(false)
	protected readonly sharing = signal(false)

	// the scales
	protected readonly positionValues = range(mode.domain.position)
	protected readonly velocityValues = range(mode.domain.velocity)
	protected readonly tutorialSteps = TUTORIAL_STEPS
	protected readonly isFinalStep = computed(() => this.stepIndex() === TUTORIAL_STEPS.length - 1)

	/** Ids of the challenges the arrows of the header move between */
	protected readonly collection = computed(() => {
		const c = this.current()
		return c?.custom ? this.customs.list().map(x => x.id) : PART1_CHALLENGES.map(x => x.id)
	})
	protected readonly index = computed(() => this.collection().indexOf(this.current()?.id ?? ''))

	// rolling
	private frame = 0
	private resetTimer: ReturnType<typeof setTimeout> | undefined
	private holdTimer: ReturnType<typeof setTimeout> | undefined
	private held = false
	private segmentIndex: number | undefined
	private lastResult: { error?: TrialError } | undefined
	private fallRun = 0
	private ballFall: { ramp: number, velocity: number } | undefined

	constructor() {
		combineLatest([this.route.data, this.route.paramMap])
			.pipe(takeUntilDestroyed(inject(DestroyRef)))
			.subscribe(([data, params]) => this.load(data['kind'] ?? 'challenge', params.get('id')))
	}

	ngOnDestroy() {
		this.stopAnimation()
		clearTimeout(this.resetTimer)
		clearTimeout(this.holdTimer)
	}

	// ---------------------------------------------------------------------------------------- loading

	private load(kind: Kind, id: string | null) {
		this.stopAnimation()
		clearTimeout(this.resetTimer)

		let current: Current | null = null
		if (kind === 'challenge') {
			const standard = PART1_CHALLENGES.find(c => c.id === id)
			const custom = standard ? undefined : this.customs.get(id ?? '')
			if (standard) {
				current = { id: standard.id, name: standard.name, goal: standard.setup, custom: false, level: standard.level, points: standard.points }
			} else if (custom) {
				current = {
					id: custom.id, name: custom.name, goal: custom.goal, custom: true,
					level: (['easy', 'medium', 'hard'] as const)[custom.difficulty], points: 0
				}
			} else {
				void this.router.navigate(['/part1/challenges'])
				return
			}
		} else if (kind === 'tutorial') {
			const g = TUTORIAL_CHALLENGE.goal
			current = { id: 'tutorial', name: 'Tutorial', goal: g, custom: false, level: 'easy', points: 0 }
		} else if (kind === 'practice') {
			current = { id: 'practice', name: 'Practice Mode', goal: PRACTICE_SETUP.goal, custom: false, level: 'easy', points: 0 }
		}

		this.kind.set(kind)
		this.current.set(current)
		this.goalMotion = kind === 'challenge' || kind === 'tutorial' ? Motion.fromSetup(current!.goal, mode) : null
		this.goalData.set(this.goalMotion ? this.goalMotion.data : null)

		const setup = kind === 'tutorial' ? TUTORIAL_CHALLENGE_SETUP : this.storedSetup()
		this.posts.set([...setup.posts])
		this.position.set(setup.position)
		this.velocity.set(setup.velocity)
		this.ballCm.set(setup.position)

		this.trials.set([])
		this.progressRatio.set(1)
		this.activeGraph.set('s')
		this.fall.set(null)
		this.segmentIndex = undefined
		this.lastResult = undefined
		this.hintsUsed = false
		this.usedSolution = false
		this.canShowSolution.set(false)
		this.clearHighlights()
		this.message.set(null)
		this.hintsEnabled.set(false)
		this.hintDismissed.set(true)
		this.attempts.set(0)
		this.complete.set(kind === 'challenge' && current !== null && (current.custom ? !!this.customs.get(current.id)?.complete : this.progress.isComplete(1, current.id)))
		this.statusBump.update(n => n + 1)
		this.motionDone.set(false)
		this.newName.set('')
		this.newDifficulty.set(1)
		this.requires.set([])

		if (kind === 'tutorial') { this.startTutorial() }
	}

	private storedSetup(): MotionSetup {
		try {
			const s = JSON.parse(localStorage.getItem(SETUP_KEY) ?? 'null')
			if (s && Array.isArray(s.posts) && s.posts.length === 6) { return s }
		} catch { /* fall through */ }
		return INITIAL_SETUP
	}

	private storeSetup() {
		if (this.kind() === 'tutorial') { return }
		const setup: MotionSetup = { position: this.position(), velocity: this.velocity(), posts: this.posts() }
		try { localStorage.setItem(SETUP_KEY, JSON.stringify(setup)) } catch { /* storage may be unavailable */ }
	}

	// ---------------------------------------------------------------------------------------- the student's changes

	protected onPostEdited(index: number) {
		this.segmentIndex = undefined
		this.motionDone.set(false)
		this.storeSetup()
		this.rampHint.set(null)
		this.ballCm.set(this.position())
		this.check(index === 0 ? UI_CONTROL.TRACK_POST_FIRST : UI_CONTROL.TRACK_POST_ANY)
	}

	/** The ball dropped out of sight: put it back at its starting place, so the track is never shown without a ball */
	protected onFallEnded() {
		this.fall.set(null)
		this.ballCm.set(this.position())
	}

	/** Pressing the position scale brings the ball back to its starting place (also after it fell off the track) */
	protected resetBall() {
		if (this.rolling()) { return }
		this.fall.set(null)
		this.ballCm.set(this.position())
		this.segmentIndex = undefined
		this.motionDone.set(false)
	}

	protected setPosition(value: number) {
		if (this.rolling()) { return }
		this.fall.set(null)
		this.position.set(value)
		this.ballCm.set(value)
		this.segmentIndex = undefined
		this.motionDone.set(false)
		this.storeSetup()
		if (this.scaleHint() === 's') { this.scaleHint.set(null) }
		this.check(UI_CONTROL.POSITION_SCALE)
	}

	protected setVelocity(value: number) {
		if (this.rolling()) { return }
		this.velocity.set(value)
		this.segmentIndex = undefined
		this.motionDone.set(false)
		this.storeSetup()
		if (this.scaleHint() === 'v') { this.scaleHint.set(null) }
		this.check(UI_CONTROL.VELOCITY_SCALE)
	}

	/** Solid lines only show what the ball did on the graph being viewed: a new graph type starts empty (the dashed goal stays). */
	private showGraph(type: DataType) {
		if (type !== this.activeGraph()) { this.trials.set([]) }
		this.activeGraph.set(type)
	}

	protected selectGraph(type: DataType) {
		this.showGraph(type)
		this.segmentIndex = undefined
		if (this.rolling()) { this.endAnimation(false, true) } else { this.ballCm.set(this.position()) }
		if (this.tabHint() === type) { this.tabHint.set(null) }
		this.check(type === 's' ? UI_CONTROL.POSITION_GRAPH : type === 'v' ? UI_CONTROL.VELOCITY_GRAPH : UI_CONTROL.ACCELERATION_GRAPH)
	}

	// ---------------------------------------------------------------------------------------- the Roll Ball button
	// A click rolls the ball. Pressing and holding rolls it one sloping section at a time.

	protected rollDown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) { return }
		this.held = false
		clearTimeout(this.holdTimer)
		this.holdTimer = setTimeout(() => { this.held = true; this.roll(true) }, HOLD_MS)
	}

	protected rollUp() {
		if (this.holdTimer === undefined) { return }
		clearTimeout(this.holdTimer)
		this.holdTimer = undefined
		if (!this.held) { this.roll(false) }
		this.held = false
	}

	protected rollCancel() { clearTimeout(this.holdTimer); this.holdTimer = undefined }

	/** Pressing Enter while the roll button is focused */
	protected rollKey(event: KeyboardEvent) {
		if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); this.roll(event.shiftKey) }
	}

	private roll(breakDown: boolean) {
		if (this.rolling()) { return }
		const needs = this.requires()
		const allowRoll = !needs.includes(UI_CONTROL.ROLL_BUTTON_HOLD)
		const allowHold = !needs.includes(UI_CONTROL.ROLL_BUTTON)
		if (breakDown && allowHold) {
			this.check(UI_CONTROL.ROLL_BUTTON_HOLD)
			this.perform(true)
		} else if (allowRoll) {
			this.check(UI_CONTROL.ROLL_BUTTON)
			this.perform(breakDown)
		} else {
			this.bumpMessage()
		}
	}

	protected abort() { if (this.rolling()) { this.rolling.set(false) } }

	private perform(breakDown: boolean) {
		const setup: MotionSetup = { position: this.position(), velocity: this.velocity(), posts: this.posts() }
		const trial = Motion.fromSetup(setup, mode)
		const fresh = this.segmentIndex === undefined

		if (fresh) {
			if (breakDown) { this.segmentIndex = 0 }
			// each roll starts from a clean graph: the goal (dashed) and only the motion being drawn now
			this.trials.set([trial.data])
			this.progressRatio.set(0)
			this.motionDone.set(false)
			this.fall.set(null)
			this.lastResult = undefined
			if (this.goalMotion) {
				// a completed challenge can still be tried again, with hints; only new attempts are counted
				this.lastResult = this.goalMotion.evaluateTrial(trial)
				if (!this.complete()) { this.attempts.update(n => n + 1) }
			}
		}

		clearTimeout(this.resetTimer)
		this.ballFall = trial.fellOffAt
		this.animate(trial.data, ANIMATION_DURATION, breakDown)
	}

	private animate(motion: MotionData[], seconds: number, breakDown: boolean) {
		this.rolling.set(true)
		const duration = seconds * 1000
		const timeRatio = (mode.simulation.duration * 1000) / duration
		let idx = this.segmentIndex ?? 0
		let startedAt = Date.now()
		if (idx !== 0) { startedAt -= (motion[idx].t * 1000) / timeRatio }
		const requiredAcceleration = breakDown ? motion[idx].a : undefined

		const step = () => {
			const elapsed = Date.now() - startedAt
			const overtime = elapsed > duration
			const aborted = !overtime && !this.rolling()
			if (aborted || overtime) {
				this.endAnimation(false, aborted)
				return
			}

			const t = elapsed * timeRatio
			let found = false
			let current = 0, next = 0
			const lastFound = idx
			while (idx < motion.length - 1) {
				if (requiredAcceleration !== undefined && motion[idx + 1].a !== requiredAcceleration) {
					// the acceleration changes: wait here until the button is pressed again
					this.segmentIndex = idx + 1
					this.endAnimation(true)
					return
				}
				current = Math.floor(motion[idx].t * 1000)
				next = Math.floor(motion[idx + 1].t * 1000)
				if (current <= t && t < next) { found = true; break }
				idx++
			}

			let position: number
			if (found) {
				position = interpolate(t, current, next, motion[idx].s, motion[idx + 1].s)
				this.frame = requestAnimationFrame(step)
			} else {
				position = (motion[lastFound + 1] ?? motion[0]).s
				this.endAnimation()
				if (this.ballFall) { this.fall.set({ ...this.ballFall, run: ++this.fallRun }) }
			}
			this.progressRatio.set(elapsed / duration)
			this.ballCm.set(position)
		}
		step()
	}

	private endAnimation(pause = false, aborted = false) {
		cancelAnimationFrame(this.frame)
		if (this.waitingForAnimationEnd) { this.waitingForAnimationEnd = false; this.nextStep() }
		this.rolling.set(false)

		if (!pause) {
			this.segmentIndex = undefined
			this.resetTimer = setTimeout(() => { if (!this.rolling()) { this.ballCm.set(this.position()) } }, 3000)
			if (!aborted) {
				this.progressRatio.set(1)
				this.motionDone.set(true)
				if (this.lastResult && this.kind() !== 'tutorial') { this.showResult(this.lastResult) }
			}
		}
	}

	private stopAnimation() {
		cancelAnimationFrame(this.frame)
		this.rolling.set(false)
	}

	// ---------------------------------------------------------------------------------------- hints and results

	protected toggleHints() {
		this.hintsEnabled.update(v => !v)
		if (this.hintsEnabled()) {
			this.hintDismissed.set(false)
			this.setMessage(HINT_MESSAGES['intro'], 'hint')
		} else {
			this.clearHints()
		}
	}

	protected clearHints() {
		this.setMessage(null)
		this.hintDismissed.set(true)
		this.clearHighlights()
	}

	private clearHighlights() {
		this.tabHint.set(null)
		this.scaleHint.set(null)
		this.postHint.set(null)
		this.rampHint.set(null)
	}

	private showResult(result: { error?: TrialError }) {
		const error = result.error
		const current = this.current()!
		if (error) {
			if (!this.hintsEnabled()) { return }
			this.hintsUsed = true
			this.canShowSolution.set(true)
			this.highlightError(error)
			const message = error.type === 's' ? HINT_MESSAGES['position'] : error.type === 'v' ? HINT_MESSAGES['velocity'] : HINT_MESSAGES['posts']
			this.setMessage(message, 'hint', true)
			return
		}

		this.hintsEnabled.set(false)
		const attempts = this.attempts()
		let intro = sample(KUDOS.intros)
		let titles: string | string[] = KUDOS.titles
		let end: string
		let icon = KUDOS.icons['normal']
		if (this.usedSolution) {
			titles = ['That’s it!']
			intro = KUDOS.ss
			end = ''
		} else if (attempts > 1) {
			end = (this.hintsUsed ? KUDOS.h1n1 : KUDOS.h0n1).replace('%N%', String(attempts))
			if (!this.hintsUsed) { icon = KUDOS.icons['good'] }
		} else {
			end = this.hintsUsed ? KUDOS.h1n0 : KUDOS.h0n0
			if (!this.hintsUsed) { icon = KUDOS.icons['awesome'] }
		}

		let content = `${intro}<br><br>${end}`
		if (!this.usedSolution) {
			this.complete.set(true)
			if (current.custom) {
				this.customs.markComplete(current.id)
			} else if (this.progress.complete(1, current.id)) {
				content += `<br><br>You have earned <b>${current.points} points</b>.`
			}
		}
		this.setMessage({ title: titles, content, icon, type: 'success' })
		this.statusBump.update(n => n + 1)
	}

	private highlightError(error: TrialError) {
		if (error.type !== this.activeGraph()) { this.tabHint.set(error.type) }
		if (error.type === 's') { this.scaleHint.set('s') }
		if (error.type === 'v') { this.scaleHint.set('v') }
		if (error.type === 'a' && error.position !== undefined) {
			this.rampHint.set(Math.min(4, Math.floor(error.position / 100)))
		}
	}

	protected showSolution() {
		const g = this.current()!.goal
		this.usedSolution = true
		this.posts.set([...g.posts])
		this.position.set(g.position)
		this.velocity.set(g.velocity)
		this.ballCm.set(g.position)
		this.clearHighlights()
		this.storeSetup()
	}

	protected retry() {
		this.usedSolution = false
		this.complete.set(false)
		this.attempts.set(0)
		this.statusBump.update(n => n + 1)
	}

	protected get status(): string {
		const n = this.attempts()
		if (this.complete()) { return n === 0 ? 'Completed' : n === 1 ? 'On first attempt' : `After ${n} attempts` }
		return n === 0 ? 'No attempts made' : n === 1 ? '1 attempt made' : `${n} attempts made`
	}

	private setMessage(message: Message | null, type?: Message['type'], bump = false) {
		if (bump) {
			this.message.set(null)
			setTimeout(() => this.setMessage(message, type), 50)
			return
		}
		if (!message) { this.message.set(null); return }
		const icons = { hint: 'lightbulb_outline', tutorial: 'school', success: 'thumb_up' }
		const t = type ?? message.type ?? 'hint'
		this.message.set({ ...message, type: t, icon: message.icon ?? icons[t], title: sample(message.title), content: sample(message.content) })
	}

	private bumpMessage() {
		const m = this.message()
		if (m) { this.setMessage(m, m.type, true) }
	}

	// ---------------------------------------------------------------------------------------- navigation among challenges

	protected go(delta: number) {
		const id = this.collection()[this.index() + delta]
		if (id) { void this.router.navigate(['/part1/challenges', id]) }
	}

	// ---------------------------------------------------------------------------------------- custom challenges

	protected openShare() {
		const c = this.current()
		const custom = c && this.customs.get(c.id)
		if (!custom) { return }
		const code = encodeChallenge(custom)
		this.shareLink.set(new URL(`part1/import?c=${encodeURIComponent(code)}`, document.baseURI).href)
		this.sharing.set(true)
	}

	protected async copyLink(input: HTMLTextAreaElement) {
		try { await navigator.clipboard.writeText(this.shareLink()) } catch { input.select(); document.execCommand('copy') }
	}

	protected async nativeShare() {
		try { await navigator.share({ title: 'Graphs and Tracks challenge', text: 'I created a challenge on Graphs and Tracks', url: this.shareLink() }) } catch { /* cancelled */ }
	}

	protected readonly canNativeShare = typeof navigator !== 'undefined' && !!navigator.share
	protected get mailto() {
		return `mailto:?subject=${encodeURIComponent('A Graphs and Tracks challenge')}&body=${encodeURIComponent(`See if you can solve my challenge:\n\n${this.shareLink()}`)}`
	}
	protected get tweet() {
		return `https://twitter.com/intent/tweet?text=${encodeURIComponent('I created a challenge on Graphs and Tracks')}&url=${encodeURIComponent(this.shareLink())}`
	}
	protected get facebook() {
		return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(this.shareLink())}`
	}

	protected remove() {
		const c = this.current()
		if (c?.custom) { this.customs.remove(c.id) }
		this.confirmingDelete.set(false)
		void this.router.navigate(['/part1/challenges'])
	}

	protected save() {
		if (!this.canSave()) { return }
		const id = this.customs.add({
			name: this.newName().trim().slice(0, 16),
			difficulty: this.newDifficulty(),
			goal: { position: this.position(), velocity: this.velocity(), posts: [...this.posts()] }
		})
		void this.router.navigate(['/part1/challenges', id])
	}

	protected setName(event: Event) { this.newName.set((event.target as HTMLInputElement).value) }

	// ---------------------------------------------------------------------------------------- tutorial

	private startTutorial() {
		this.hintsEnabled.set(true)
		this.hintDismissed.set(false)
		this.stepIndex.set(-1)
		this.nextStep()
	}

	protected endTutorial() {
		this.hintsEnabled.set(false)
		this.requires.set([])
		this.clearHighlights()
		void this.router.navigate(['/part1/challenges'])
	}

	protected hasNext() { return this.stepIndex() < TUTORIAL_STEPS.length - 1 }
	protected hasPrevious() { return this.stepIndex() > 0 }
	protected previousStep() { this.stepIndex.update(i => i - 2); this.nextStep() }

	protected nextStep() {
		this.waitingForAnimationEnd = false
		this.stepIndex.update(i => i + 1)
		const step = TUTORIAL_STEPS[this.stepIndex()]
		if (!step) { this.endTutorial(); return }
		this.step = step
		this.setMessage(step, 'tutorial', true)

		this.clearHighlights()
		const needed: UI_CONTROL[] = []
		for (const r of step.requires ?? []) {
			needed.push(r)
			switch (r) {
				case UI_CONTROL.POSITION_SCALE: this.scaleHint.set('s'); break
				case UI_CONTROL.VELOCITY_SCALE: this.scaleHint.set('v'); break
				case UI_CONTROL.ROLL_BUTTON:
				case UI_CONTROL.ROLL_BUTTON_HOLD: this.scaleHint.set('b'); break
				case UI_CONTROL.TRACK_POST_ANY: this.postHint.set(-1); break
				case UI_CONTROL.TRACK_POST_FIRST: this.postHint.set(0); break
				case UI_CONTROL.POSITION_GRAPH: this.tabHint.set('s'); break
				case UI_CONTROL.VELOCITY_GRAPH: this.tabHint.set('v'); break
				case UI_CONTROL.ACCELERATION_GRAPH: this.tabHint.set('a'); break
			}
		}
		this.requires.set(needed)
	}

	/** The student did something the tutorial may be waiting for */
	private check(control: UI_CONTROL) {
		if (this.kind() !== 'tutorial') { return }
		const needs = this.requires()
		if (control === UI_CONTROL.TRACK_POST_FIRST && needs.includes(UI_CONTROL.TRACK_POST_ANY)) { control = UI_CONTROL.TRACK_POST_ANY }
		if (!needs.length || !needs.includes(control)) { return }

		const left = needs.filter(n => n !== control)
		this.requires.set(left)
		if (left.length) { return }

		this.clearHighlights()
		for (const trigger of this.step?.triggers ?? []) {
			switch (trigger) {
				case UI_CONTROL.POSITION_GRAPH: this.showGraph('s'); break
				case UI_CONTROL.ACCELERATION_GRAPH: this.showGraph('a'); break
				case UI_CONTROL.TUTORIAL_NEXT: this.nextStep(); break
				case UI_CONTROL.TUTORIAL_NEXT_ON_ANIMATION_END: this.waitingForAnimationEnd = true; break
			}
		}
	}

	@HostListener('document:keydown', ['$event'])
	protected onKey(event: KeyboardEvent) {
		if (event.key === 'Escape') { this.sharing.set(false); this.confirmingDelete.set(false) }
	}
}
