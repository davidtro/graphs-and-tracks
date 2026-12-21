import { Motion } from '../core/motion.model'
import { MotionSetup } from '../core/types'

/**
 * How the ball moves during one track "section": a stretch of the motion with
 * constant acceleration (ends where the slope of the track changes).
 * Mirrors the Desc() strings built by unit Animate in gt2.t.
 */
export type SectionKind = 'stopped' | 'steady' | 'speeding' | 'slowing' | 'turns'

export type InitialPlace = 'farLeft' | 'onLeft' | 'inMiddle' | 'onRight' | 'farRight'
export type InitialMove = 'atRest' | 'rightward' | 'leftward'

export interface MotionState {
	t: number
	s: number
	v: number
	a: number
}

export interface MotionSection {
	/** 1-based, matches the "segment N" wording used in the feedback */
	index: number
	kind: SectionKind
	/** State at the start of the section; `a` is the acceleration during it */
	start: MotionState
	/** State at the end of the section */
	end: MotionState
}

export interface MotionEvents {
	initialPlace: InitialPlace
	initialMove: InitialMove
	sections: MotionSection[]
}

const A_EPS = 1e-6
const V_EPS = 1e-6

export function describeInitialPlace(position: number): InitialPlace {
	if (position === 0) { return 'farLeft' }
	if (position < 200) { return 'onLeft' }
	if (position <= 300) { return 'inMiddle' }
	if (position < 500) { return 'onRight' }
	return 'farRight'
}

export function describeInitialMove(velocity: number): InitialMove {
	return velocity > 0 ? 'rightward' : (velocity < 0 ? 'leftward' : 'atRest')
}

function classify(start: MotionState, end: MotionState): SectionKind {
	const a = start.a
	if (Math.abs(a) < A_EPS) {
		return Math.abs(start.v) < V_EPS ? 'stopped' : 'steady'
	}

	// Velocity changes sign during the section: the ball turns around
	if (start.v * end.v < -V_EPS * V_EPS) {
		return 'turns'
	}

	return Math.abs(end.v) > Math.abs(start.v) ? 'speeding' : 'slowing'
}

/**
 * Splits the simulated motion of a track setup into sections of constant acceleration
 * and classifies each one, exactly as the original program did when it animated the ball.
 */
export function deriveMotionEvents(setup: MotionSetup): MotionEvents {
	const motion = Motion.fromSetup(setup)
	const data = motion.data

	const sections: MotionSection[] = []
	const toState = (d: { t: number, s: number, v: number }, a: number): MotionState =>
		({ t: d.t, s: d.s, v: d.v, a })

	let start = toState(data[0], data[0].a)
	let currentA = data[0].a

	const close = (endPoint: { t: number, s: number, v: number }) => {
		const end = toState(endPoint, currentA)
		sections.push({ index: sections.length + 1, kind: classify(start, end), start, end })
	}

	for (let i = 1; i < data.length; i++) {
		if (Math.abs(data[i].a - currentA) > A_EPS) {
			// Acceleration changes: previous point is the junction where the section ends
			close(data[i - 1])
			currentA = data[i].a
			start = toState(data[i - 1], currentA)
		}
	}

	close(data[data.length - 1])

	return {
		initialPlace: describeInitialPlace(setup.position),
		initialMove: describeInitialMove(setup.velocity),
		sections
	}
}

const PLACE_TEXT: Record<InitialPlace, string> = {
	farLeft: 'at the left',
	onLeft: 'on the left',
	inMiddle: 'near the middle',
	onRight: 'on the right',
	farRight: 'at the right'
}

const MOVE_TEXT: Record<InitialMove, string> = {
	atRest: 'at rest',
	rightward: 'moves to the right',
	leftward: 'moves to the left'
}

export const SECTION_TEXT: Record<SectionKind, string> = {
	stopped: 'remains at rest',
	steady: 'travels at a steady speed',
	speeding: 'speeds up',
	slowing: 'slows down',
	turns: 'slows down, comes to rest momentarily, and speeds up in the opposite direction'
}

/** Port of unit BuildDescription: the verbal description shown after the ball has rolled. */
export function buildDescription(events: MotionEvents): string {
	let text = `The ball starts ${PLACE_TEXT[events.initialPlace]} and ${MOVE_TEXT[events.initialMove]}.  `
	const sections = events.sections

	if (sections.length === 1) {
		text += `It ${SECTION_TEXT[sections[0].kind]}`
	} else {
		text += 'It '
		const nEvents = sections.length + 2
		sections.forEach((section, i) => {
			const sec = i + 1
			text += `(${sec}) ${SECTION_TEXT[section.kind]}`
			if (sec < nEvents - 3) {
				text += ', then, '
			} else if (sec === nEvents - 3) {
				text += nEvents <= 4 ? ', and then, ' : ', and finally, '
			}
		})
	}

	return text + '.  '
}
