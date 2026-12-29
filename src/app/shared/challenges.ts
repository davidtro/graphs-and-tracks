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

/** The 15 Part II challenges (from the author's table of track arrangements) */
export const PART2_CHALLENGES: Challenge[] = ([
	[0, 0, 0, 0, 0, 0, 450, -50],
	[5, 5, 5, 5, 5, 5, 100, 30],
	[9, 9, 9, 6, 3, 0, 50, 10],
	[0, 1, 2, 2, 2, 2, 500, -30],
	[7, 4, 1, 1, 1, 1, 0, 0],
	[6, 4, 2, 0, 0, 0, 100, -60],
	[3, 1, 2, 3, 3, 3, 0, 60],
	[4, 4, 2, 0, 0, 0, 0, 20],
	[6, 6, 0, 0, 0, 0, 0, 30],
	[5, 0, 1, 1, 1, 1, 100, 50],
	[4, 2, 0, 1, 2, 3, 250, 50],
	[1, 1, 1, 1, 0, 2, 450, 20],
	[0, 2, 2, 2, 2, 0, 450, -50],
	[0, 1, 2, 0, 1, 2, 500, -30],
	[4, 4, 1, 0, 0, 0, 350, -60]
] as const).map((r, i) => ({
	id: `p2-${i + 1}`,
	name: `Challenge #${i + 1}`,
	level: (['easy', 'medium', 'hard'] as const)[Math.floor(i / 5)],
	points: [10, 20, 50][Math.floor(i / 5)],
	setup: { posts: [r[0], r[1], r[2], r[3], r[4], r[5]], position: r[6], velocity: r[7] }
}))

export type Part = 1 | 2

export function challengesOf(part: Part): Challenge[] {
	return part === 1 ? PART1_CHALLENGES : PART2_CHALLENGES
}
