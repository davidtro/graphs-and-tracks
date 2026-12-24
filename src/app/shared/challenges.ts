import { MotionSetup } from '../core/types'
import { CHALLENGES_EASY, CHALLENGES_HARD, CHALLENGES_INTERMEDIATE } from '../core/challenge-setups'

export type Level = 'easy' | 'medium' | 'hard'

export interface Challenge {
	id: string
	name: string
	level: Level
	points: number
	setup: MotionSetup
}

export const LEVELS: { level: Level, name: string, stars: number, points: number }[] = [
	{ level: 'easy', name: 'Easy', stars: 1, points: 10 },
	{ level: 'medium', name: 'Medium', stars: 2, points: 20 },
	{ level: 'hard', name: 'Hard', stars: 3, points: 50 }
]

function fromPart1(list: typeof CHALLENGES_EASY, level: Level): Challenge[] {
	const points = LEVELS.find(l => l.level === level)!.points
	return list.map(c => ({
		id: c.id,
		name: c.name,
		level,
		points,
		setup: { position: c.goal.position, velocity: c.goal.velocity, posts: [...c.goal.posts] }
	}))
}

export const PART1_CHALLENGES: Challenge[] = [
	...fromPart1(CHALLENGES_EASY, 'easy'),
	...fromPart1(CHALLENGES_INTERMEDIATE, 'medium'),
	...fromPart1(CHALLENGES_HARD, 'hard')
]

/** For now Part II uses the same 15 arrangements as Part I; a dedicated set will replace them. */
export const PART2_CHALLENGES: Challenge[] = PART1_CHALLENGES

export type Part = 1 | 2

export function challengesOf(part: Part): Challenge[] {
	return part === 1 ? PART1_CHALLENGES : PART2_CHALLENGES
}
