import { MotionSetup } from '../core/types'

/**
 * The eight built-in examples of Graphs and Tracks Part II (gtdata in gt2.t).
 * Post heights are in cm, initial position in cm, initial velocity in cm/s.
 */
export const PART2_EXAMPLES: MotionSetup[] = [
	{ posts: [0, 0, 0, 0, 0, 0], position: 450, velocity: -50 },
	{ posts: [5, 4, 3, 2, 1, 0], position: 50, velocity: 0 },
	{ posts: [8, 8, 6, 4, 2, 0], position: 0, velocity: 20 },
	{ posts: [0, 0, 0, 1, 2, 3], position: 50, velocity: 60 },
	{ posts: [4, 2, 0, 0, 0, 0], position: 150, velocity: -60 },
	{ posts: [4, 4, 2, 0, 0, 0], position: 50, velocity: 10 },
	{ posts: [4, 2, 0, 1, 2, 3], position: 250, velocity: 50 },
	{ posts: [4, 4, 1, 0, 0, 0], position: 350, velocity: -60 }
]
