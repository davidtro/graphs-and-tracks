import { MotionEvents, MotionSection } from '../motion-events'
import { Axis, GraphRecord, K } from './geometry'

/**
 * Port of the feedback logic of gt2.t (units Judge, Evaluate, XTCheckMatch, VTCheckMatch,
 * ATCheckMatch, CheckTimes, CheckXTNoKinks and the message units).
 *
 * Each sketched graph is compared with the *qualitative* description of the ball's motion
 * (one "section" per stretch of constant acceleration). Tolerances are in the editor's
 * reference units, as in the original.
 */

// Tolerances (cT constants)
const T_EPS = 4
const Y_EPS = 6
const DXDT_EPS = 15
const VZERO_EPS = 6
const DVDT_EPS = 15
const AZERO_EPS = 5
const DADT_EPS = 15
const THETA = 24

export type ErrorCode =
	| 'unknown' | 'moving' | 'notmoving' | 'movingleft' | 'movingright'
	| 'speedchanging' | 'toleftatend' | 'torightatend' | 'speedingup' | 'slowingdown'
	| 'speednotchanging' | 'turnsaround' | 'noturnaround' | 'turnrighttoleft' | 'turnlefttoright'
	| 'steadyspeed' | 'changingaccel' | 'negtopos' | 'postoneg'
	| 'positiveaccel' | 'negativeaccel' | 'zeroaccel'
	| 'positivev0' | 'negativev0' | 'zerov0' | 'nonzeroinitvel' | 'zeroinitvel'
	| 'positivevfinal' | 'negativevfinal' | 'zerovfinal'

export type MessageKind = 'kudos' | 'problem' | 'suggest' | 'congrats' | 'info'

export interface FeedbackMessage { kind: MessageKind, text: string }

export interface Feedback {
	messages: FeedbackMessage[]
	/** Which graphs (s, v, a) were judged correct */
	correct: [boolean, boolean, boolean]
	/** Segment to highlight as the problem, if any */
	highlightId: number | null
	/** Whether all three graphs are right */
	complete: boolean
}

export interface JudgeInput {
	events: MotionEvents
	/** Records of each graph, sorted in time order */
	graphs: [GraphRecord[], GraphRecord[], GraphRecord[]]
	/** Graphs changed since the last judgment (controls the "your graph is correct" notes) */
	modified: [boolean, boolean, boolean]
	/** Source of randomness for the varied wording; defaults to Math.random */
	random?: () => number
}

const EPS = 1e-6
const sign = (v: number) => (v > EPS ? 1 : (v < -EPS ? -1 : 0))
const isCurve = (r: GraphRecord) => r.shape !== 'line'
/**
 * A line counts as flat if its slope is tiny, or if it rises/falls by no more than the vertical tolerance
 * over its whole length. (The original's slope tolerance alone was designed for pixel-precise mouse drawing
 * and is too strict for a quickly dragged line.)
 */
const isFlat = (r: GraphRecord, eps: number) =>
	Math.abs(r.slopeI) <= eps || (r.shape === 'line' && Math.abs(r.yf - r.yi) <= Y_EPS)

/**
 * A curve's slope at one end counts as zero if the end lies within the time tolerance of the vertex, i.e. the
 * slope is no bigger than the curvature times T_EPS. (A full parabola cut at, or very near, its vertex must be
 * accepted as a half parabola that starts or ends at rest.)
 */
const nearZeroSlope = (r: GraphRecord, slope: number) =>
	Math.abs(slope) <= Math.abs(r.curvature) * T_EPS * K ? 0 : slope

interface SectionInfo {
	kind: MotionSection['kind']
	/** velocity at the start and end of the section, and the acceleration throughout */
	v0: number
	v1: number
	a: number
}

function info(section: MotionSection): SectionInfo {
	return { kind: section.kind, v0: section.start.v, v1: section.end.v, a: section.start.a }
}

// ---------------------------------------------------------------------------------------------
// Matching one segment against one section
// ---------------------------------------------------------------------------------------------

export function matchPosition(r: GraphRecord, s: SectionInfo): ErrorCode | null {
	const curve = isCurve(r)
	const v0 = sign(s.v0)

	switch (s.kind) {
		case 'stopped':
			if (r.shape === 'line') { return isFlat(r, DXDT_EPS) ? null : 'moving' }
			return curve ? 'moving' : 'unknown'

		case 'steady':
			if (r.shape === 'line') {
				if (v0 > 0) {
					if (r.slopeI > DXDT_EPS) { return null }
					if (r.slopeI < -DXDT_EPS) { return 'movingleft' }
					return Math.abs(r.slopeI) <= DXDT_EPS ? 'notmoving' : 'unknown'
				}
				if (v0 < 0) {
					if (r.slopeI < -DXDT_EPS) { return null }
					if (r.slopeI > DXDT_EPS) { return 'movingright' }
					return Math.abs(r.slopeI) < DXDT_EPS ? 'notmoving' : 'unknown'
				}
				return 'unknown'
			}
			return curve ? 'speedchanging' : 'unknown'

		case 'speeding':
			if (curve) {
				const si = v0 === 0 ? nearZeroSlope(r, r.slopeI) : r.slopeI // starts at rest: allow a cut near the vertex
				const sf = r.slopeF
				if (sf * si >= 0) {
					if (Math.abs(sf) > Math.abs(si)) {
						if (sf * sign(s.v1) >= 0) {
							if (v0 === 0) { return si === 0 ? null : 'nonzeroinitvel' }
							if (v0 > 0) {
								if (si > 0) { return null }
								return si === 0 ? 'zeroinitvel' : 'unknown'
							}
							if (si < 0) { return null }
							return si === 0 ? 'zeroinitvel' : 'unknown'
						}
						if (sf < 0) { return 'toleftatend' }
						return sf > 0 ? 'torightatend' : 'unknown'
					}
					return Math.abs(sf) < Math.abs(si) ? 'slowingdown' : 'speednotchanging'
				}
				return 'turnsaround'
			}
			return r.shape === 'line' ? 'speednotchanging' : 'unknown'

		case 'slowing':
			if (curve) {
				const si = r.slopeI
				const sf = s.v1 === 0 ? nearZeroSlope(r, r.slopeF) : r.slopeF // ends at rest: allow a cut near the vertex
				if (sf * si >= 0) {
					if (Math.abs(sf) < Math.abs(si)) {
						if (sf * sign(s.v1) >= 0) { return null }
						if (sf < 0) { return 'toleftatend' }
						return sf > 0 ? 'torightatend' : 'unknown'
					}
					return Math.abs(sf) > Math.abs(si) ? 'speedingup' : 'speednotchanging'
				}
				return 'turnsaround'
			}
			return r.shape === 'line' ? 'speednotchanging' : 'unknown'

		case 'turns': {
			if (r.shape === 'parabola') {
				const a = sign(s.a)
				if (a < 0) {
					if (r.slopeF * r.slopeI < 0) { return r.curvature < 0 ? null : 'turnlefttoright' }
					return 'noturnaround'
				}
				if (a > 0) {
					if (r.slopeF * r.slopeI < 0) { return r.curvature > 0 ? null : 'turnrighttoleft' }
					return 'noturnaround'
				}
				return null
			}
			if (r.shape === 'line') { return 'speednotchanging' }
			return r.shape === 'halfparab' ? 'noturnaround' : 'unknown'
		}
	}
}

export function matchVelocity(r: GraphRecord, s: SectionInfo): ErrorCode | null {
	const curve = isCurve(r)
	const vi = r.yi
	const vf = r.yf
	const slope = r.slopeI
	const v0 = sign(s.v0)

	switch (s.kind) {
		case 'stopped':
			if (r.shape === 'line') {
				if (isFlat(r, DVDT_EPS)) {
					if (Math.abs(vi) <= VZERO_EPS) { return null }
					if (vi > VZERO_EPS) { return 'movingright' }
					return vi < -VZERO_EPS ? 'movingleft' : 'unknown'
				}
				if (slope > 0) { return vi >= 0 ? 'speedingup' : 'slowingdown' }
				if (slope < 0) { return vi <= 0 ? 'speedingup' : 'slowingdown' }
				return 'unknown'
			}
			return curve ? 'speedchanging' : 'unknown'

		case 'steady':
			if (r.shape === 'line') {
				if (isFlat(r, DVDT_EPS)) {
					if (v0 > 0) {
						if (vi > VZERO_EPS) { return null }
						if (vi < -VZERO_EPS) { return 'movingleft' }
						return Math.abs(vi) <= VZERO_EPS ? 'notmoving' : 'unknown'
					}
					if (v0 < 0) {
						if (vi < -VZERO_EPS) { return null }
						if (vi > VZERO_EPS) { return 'movingright' }
						return Math.abs(vi) <= VZERO_EPS ? 'notmoving' : 'unknown'
					}
					return 'unknown'
				}
				if (slope > 0) {
					if (vi >= 0) { return 'speedingup' }
					return vf <= 0 ? 'slowingdown' : 'turnsaround'
				}
				if (slope < 0) {
					if (vi <= 0) { return 'speedingup' }
					return vf >= 0 ? 'slowingdown' : 'turnsaround'
				}
				return 'unknown'
			}
			return curve ? 'speedchanging' : 'unknown'

		case 'speeding':
			if (r.shape === 'line') {
				const viTmp = Math.abs(vi) <= VZERO_EPS ? 0 : vi
				if (viTmp * vf >= 0) {
					if (Math.abs(vf) > Math.abs(vi)) {
						if (v0 === 0) {
							if (Math.abs(vi) <= VZERO_EPS) {
								const a = sign(s.a)
								if (a > 0) {
									if (vf > 0) { return null }
									return vf < 0 ? 'negativevfinal' : 'zerovfinal'
								}
								if (a < 0) {
									if (vf < 0) { return null }
									return vf > 0 ? 'positivevfinal' : 'zerovfinal'
								}
								return 'unknown'
							}
							if (vi > VZERO_EPS) { return 'positivev0' }
							return vi < -VZERO_EPS ? 'negativev0' : 'unknown'
						}
						if (v0 > 0) {
							if (vi > VZERO_EPS) { return null }
							if (vi < -VZERO_EPS) { return 'negativev0' }
							return Math.abs(vi) <= VZERO_EPS ? 'zerov0' : 'unknown'
						}
						if (vi < -VZERO_EPS) { return null }
						if (vi > VZERO_EPS) { return 'positivev0' }
						return Math.abs(vi) <= VZERO_EPS ? 'zerov0' : 'unknown'
					}
					return Math.abs(vf) < Math.abs(vi) ? 'slowingdown' : 'steadyspeed'
				}
				return 'turnsaround'
			}
			return curve ? 'changingaccel' : 'unknown'

		case 'slowing':
			if (r.shape === 'line') {
				const vfTmp = Math.abs(vf) <= VZERO_EPS ? 0 : vf
				if (vi * vfTmp > 0) {
					if (Math.abs(vf) < Math.abs(vi)) { return null }
					return Math.abs(vf) > Math.abs(vi) ? 'speedingup' : 'steadyspeed'
				}
				return 'turnsaround'
			}
			return curve ? 'changingaccel' : 'unknown'

		case 'turns':
			if (r.shape === 'line') {
				if (vi * vf < 0) {
					if (v0 > 0) { return vi > 0 ? null : 'negtopos' }
					if (v0 < 0) { return vi < 0 ? null : 'postoneg' }
					return null
				}
				return 'noturnaround'
			}
			return curve ? 'changingaccel' : 'unknown'
	}
}

export function matchAcceleration(r: GraphRecord, s: SectionInfo): ErrorCode | null {
	const ai = r.yi

	if (r.shape !== 'line') { return 'changingaccel' }

	switch (s.kind) {
		case 'stopped':
		case 'steady':
			if (isFlat(r, DADT_EPS)) {
				if (Math.abs(ai) <= AZERO_EPS) { return null }
				if (ai > AZERO_EPS) { return 'positiveaccel' }
				return ai < -AZERO_EPS ? 'negativeaccel' : 'unknown'
			}
			return 'changingaccel'

		default: {
			if (!isFlat(r, DADT_EPS)) { return 'changingaccel' }
			const a = sign(s.a)
			if (a > 0) {
				if (ai > AZERO_EPS) { return null }
				if (ai < -AZERO_EPS) { return 'negativeaccel' }
				return Math.abs(ai) <= AZERO_EPS ? 'zeroaccel' : 'unknown'
			}
			if (a < 0) {
				if (ai < -AZERO_EPS) { return null }
				if (ai > AZERO_EPS) { return 'positiveaccel' }
				return Math.abs(ai) <= AZERO_EPS ? 'zeroaccel' : 'unknown'
			}
			return null
		}
	}
}

// ---------------------------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------------------------

const SYMBOL = ['s', 'v', 'a'] as const
const WORD = ['position', 'velocity', 'acceleration'] as const
const NUM_WORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']

const numWord = (i: number) => NUM_WORD[i] ?? String(i)
const graphName = (axis: Axis) => `${SYMBOL[axis]} vs. t graph`

const POSITION_MESSAGES: Partial<Record<ErrorCode, string>> = {
	unknown: 'We aren\'t sure exactly what is wrong with your position graph.',
	moving: 'Your graph shows the ball moving.',
	zeroinitvel: 'Your graph shows the ball at rest at the beginning of this interval (slope of the curve is zero). Select the curve and use the Clip tool to remove part of it.',
	nonzeroinitvel: 'Your graph shows a non-zero velocity at the beginning of this interval.',
	notmoving: 'Your graph suggests that the ball was not moving during this time interval.',
	movingleft: 'You show the ball moving toward the left.',
	movingright: 'You show the ball moving toward the right.',
	speedchanging: 'Your graph shows the speed of the ball changing.',
	toleftatend: 'You have the ball travelling from right to left at the end of this time interval.',
	torightatend: 'You have the ball travelling from left to right at the end of this time interval.',
	slowingdown: 'Your curve shows the ball slowing down.',
	speedingup: 'Your curve shows the ball speeding up.',
	speednotchanging: 'Your line shows the ball maintaining a constant speed. You need a curve with a changing slope.',
	turnsaround: 'You show the ball turning around.',
	noturnaround: 'Your curve doesn\'t show the ball turning around.',
	turnrighttoleft: 'Your curve indicates an object changing direction from right to left.',
	turnlefttoright: 'Your curve indicates an object changing direction from left to right.'
}

const VELOCITY_MESSAGES: Partial<Record<ErrorCode, string>> = {
	unknown: 'We aren\'t sure exactly what is wrong with your velocity graph.',
	notmoving: 'Your graph shows the ball at rest for an extended period of time.',
	movingright: 'Your graph shows the ball moving from left to right.',
	movingleft: 'Your graph shows the ball moving from right to left.',
	speedchanging: 'You show the speed of the ball changing.',
	steadyspeed: 'You indicate that the velocity is constant.',
	speedingup: 'You show the ball speeding up.',
	slowingdown: 'You show the ball slowing down.',
	turnsaround: 'Your graph shows the ball changing direction.',
	changingaccel: 'You imply that the acceleration of the ball is changing.',
	negtopos: 'You show the velocity changing from negative to positive.',
	postoneg: 'You show the velocity changing from positive to negative.',
	noturnaround: 'On your graph all values of velocity have the same sign; you don\'t show that the ball changes direction.',
	positivev0: 'Your graph shows a positive initial velocity.',
	negativev0: 'Your graph shows a negative initial velocity.',
	zerov0: 'Your graph shows an initial velocity of zero.',
	positivevfinal: 'You show a positive final velocity.',
	negativevfinal: 'You show a negative final velocity.',
	zerovfinal: 'You show a final velocity of zero.'
}

const ACCELERATION_MESSAGES: Partial<Record<ErrorCode, string>> = {
	unknown: 'We aren\'t sure exactly what is wrong with your acceleration graph.',
	positiveaccel: 'You show a positive acceleration.',
	negativeaccel: 'You show a negative acceleration.',
	zeroaccel: 'You indicate an acceleration of zero.',
	changingaccel: 'Your graph indicates a changing acceleration. Balls rolling on straight tracks have nearly constant accelerations.'
}

const ERROR_MESSAGES = [POSITION_MESSAGES, VELOCITY_MESSAGES, ACCELERATION_MESSAGES]

// ---------------------------------------------------------------------------------------------
// The judge
// ---------------------------------------------------------------------------------------------

interface EvaluateResult { correct: boolean, problem?: FeedbackMessage, highlightId?: number }

class Judge {
	readonly messages: FeedbackMessage[] = []
	readonly correct: [boolean, boolean, boolean] = [false, false, false]
	highlightId: number | null = null
	complete = false

	private readonly sections: SectionInfo[]
	private readonly random: () => number

	constructor(private readonly input: JudgeInput) {
		this.sections = input.events.sections.map(info)
		this.random = input.random ?? Math.random
	}

	run(): Feedback {
		const [x, v, a] = [0, 1, 2].map(i => this.input.graphs[i].length > 0)

		if (x) {
			if (this.evaluate(0)) {
				this.kudos(0)
				if (v) {
					if (this.evaluate(1)) {
						this.kudos(1)
						if (a) {
							if (this.evaluate(2)) {
								this.kudos(2)
								this.congratulate()
							}
						} else {
							this.suggest(2)
						}
					}
				} else if (a) {
					if (this.evaluate(2)) {
						this.kudos(2)
						this.suggest(1)
					}
				} else {
					this.suggest(1)
				}
			}
		} else if (v) {
			if (this.evaluate(1)) {
				this.kudos(1)
				if (a) {
					if (this.evaluate(2)) {
						this.kudos(2)
						this.suggest(0)
					}
				} else {
					this.suggest(2)
				}
			}
		} else if (a) {
			if (this.evaluate(2)) {
				this.kudos(2)
				this.suggest(1)
			}
		} else {
			this.messages.push({ kind: 'suggest', text: 'Try sketching a graph of the motion.' })
		}

		return {
			messages: this.messages,
			correct: this.correct,
			highlightId: this.highlightId,
			complete: this.complete
		}
	}

	// ---- individual graph evaluation (unit Evaluate) ----------------------------------------

	private evaluate(axis: Axis): boolean {
		const result = this.evaluateGraph(axis)
		if (result.problem) { this.messages.push(result.problem) }
		if (result.highlightId !== undefined) { this.highlightId = result.highlightId }
		this.correct[axis] = result.correct
		return result.correct
	}

	private evaluateGraph(axis: Axis): EvaluateResult {
		const records = this.input.graphs[axis]
		const problem = (text: string, record?: GraphRecord): EvaluateResult =>
			({ correct: false, problem: { kind: 'problem', text }, highlightId: record?.id })

		// Which section of the motion does each segment stand for? Usually the n-th segment is the n-th section,
		// but when the student left out a segment the later ones belong to later sections. The shared tick marks
		// tell us: a segment starting at the k-th tick covers the (k+1)-th interval of time.
		const slots = this.slotsFor(records)

		// Position and velocity graphs must be continuous
		if (axis !== 2) {
			for (let i = 1; i < records.length; i++) {
				if (Math.abs(records[i].yi - records[i - 1].yf) > Y_EPS) {
					return problem(
						`Your graph shows an abrupt change in ${SYMBOL[axis]} between the ${numWord(i)} and ${numWord(i + 1)} segments.  Connect them together.  `,
						records[i])
				}
			}
		}

		// Shapes
		for (let i = 0; i < records.length; i++) {
			const section = this.sections[slots[i] - 1]
			const error = section ? this.match(axis, records[i], section) : null
			if (error) {
				return problem(this.considerMessage(slots[i], axis, records.length) + ' ' + ERROR_MESSAGES[axis][error], records[i])
			}
		}

		// Number of segments
		const difference = this.sections.length - records.length
		if (difference !== 0) {
			return problem(this.segmentCountMessage(axis, difference))
		}

		// No gaps or overlaps
		for (let i = 1; i < records.length; i++) {
			if (Math.abs(records[i].ti - records[i - 1].tf) > T_EPS) {
				return problem(
					`Your ${WORD[axis]} graph has a problem between segments ${i} and ${i + 1}.  ` +
					'Make sure your graph covers the range of t values on the horizontal axis, without gaps and without overlapping.  ',
					records[i])
			}
		}

		// Times must agree with graphs already found correct
		for (let i = 0; i < records.length; i++) {
			for (const other of [0, 1, 2] as Axis[]) {
				if (other === axis || !this.correct[other]) { continue }
				const mine = records[i]
				const theirs = this.input.graphs[other][i]
				if (theirs && (mine.ti !== theirs.ti || mine.tf !== theirs.tf)) {
					return problem(
						`The initial or final times on the ${numWord(i + 1)} segment of your ${WORD[axis]} graph ` +
						`don't match the corresponding times on your ${WORD[other]} graph. ` +
						'Make sure the tick marks line up on both ends. ',
						mine)
				}
			}
		}

		// Position graphs must not have kinks
		if (axis === 0) {
			for (let i = 1; i < records.length; i++) {
				const left = records[i - 1]
				const right = records[i]
				const leftSlope = left.shape === 'line' ? left.slopeI : left.slopeF
				const angle = (slope: number) => Math.atan(slope / K) * 180 / Math.PI
				if (Math.abs(angle(leftSlope) - angle(right.slopeI)) > THETA) {
					return problem(
						`Your s vs. t graph has a kink between the ${numWord(i)} and ${numWord(i + 1)} segments. ` +
						'The actual motion of the ball would change only gradually and be represented by a smooth curve. ',
						right)
				}
			}
		}

		return { correct: true }
	}

	private slotsFor(records: GraphRecord[]): number[] {
		const times: number[] = []
		for (const graph of this.input.graphs) {
			for (const r of graph) { times.push(r.ti, r.tf) }
		}
		times.sort((x, y) => x - y)
		const ticks: number[] = []
		for (const t of times) {
			if (ticks.length === 0 || t - ticks[ticks.length - 1] > T_EPS) { ticks.push(t) }
		}

		// ticks before the segment's start, not counting its own start
		const slots = records.map(r => 1 + ticks.filter(t => t < r.ti - T_EPS).length)
		const sensible = slots.every((slot, i) => slot <= this.sections.length && (i === 0 || slot > slots[i - 1]))
		return sensible ? slots : records.map((_, i) => i + 1)
	}

	private match(axis: Axis, record: GraphRecord, section: SectionInfo): ErrorCode | null {
		return axis === 0 ? matchPosition(record, section)
			: axis === 1 ? matchVelocity(record, section)
				: matchAcceleration(record, section)
	}

	// ---- wording helpers ---------------------------------------------------------------------

	private pick<T>(options: T[]): T {
		return options[Math.min(options.length - 1, Math.floor(this.random() * options.length))]
	}

	private considerMessage(i: number, axis: Axis, count: number): string {
		const name = graphName(axis)
		switch (i) {
			case 1: {
				let text = `${this.pick(['Take a look at your', 'Think about your', 'Check your'])} ${name}. `
				if (count > 1) {
					text += `The ${numWord(i)} segment ${this.pick(['has problems.', 'looks suspicious.', 'doesn\'t look right.'])} `
				}
				return text
			}
			case 2:
				return `${this.pick(['Check carefully the', 'Take a look at the', 'Check the'])} ${numWord(i)} segment of your ${name}. `
			case 3: case 4: case 5: case 6: case 7: case 8: case 9:
				return `Check the ${numWord(i)} section of your ${name}. `
			default:
				return `Section ${i} of your ${name} needs attention. `
		}
	}

	private segmentCountMessage(axis: Axis, difference: number): string {
		const name = graphName(axis)
		if (difference === 1) { return `You need to add one segment to your ${name}.  ` }
		if (difference > 1) { return `You need to add ${difference} segments to your ${name}.  ` }
		if (difference === -1) { return `You need to remove one segment from your ${name}.  ` }
		return `You have ${-difference} too many segments in your ${name}.  Delete any unnecessary segments.  `
	}

	private kudos(axis: Axis) {
		if (this.input.modified[axis]) {
			this.messages.push({ kind: 'kudos', text: `Your ${WORD[axis]} vs. time graph is correct. ` })
			this.input.modified[axis] = false
		}
	}

	private suggest(axis: Axis) {
		this.messages.push({ kind: 'suggest', text: `Try sketching the ${WORD[axis]} vs. time graph. ` })
	}

	private congratulate() {
		this.complete = true
		this.messages.push({
			kind: 'congrats',
			text: 'Congratulations!  Your graphs are qualitatively correct and consistent with each other.  ' +
				'Select another example with the Back and Next buttons.'
		})
	}
}

export function judge(input: JudgeInput): Feedback {
	return new Judge(input).run()
}
