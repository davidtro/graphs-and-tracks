import { Component } from '@angular/core'
import { RouterLink } from '@angular/router'
import { MODE_NORMAL } from '../core/challenge-setups'
import { Motion } from '../core/motion.model'
import { TRACK, ballCentre, xOf, yOf } from '../part1/track-geometry'

interface Link { label: string, path: string, icon: string }

const TUTORIAL = 'M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z'
const PRACTICE = 'M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z'
const DRAW = 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z'
const CHALLENGES = 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z'

const links = (base: string): Link[] => [
	{ label: 'Tutorial', path: `${base}/tutorial`, icon: TUTORIAL },
	{ label: 'Practice', path: `${base}/practice`, icon: PRACTICE },
	{ label: 'Challenges', path: `${base}/challenges`, icon: CHALLENGES }
]

@Component({
	selector: 'gt-home',
	imports: [RouterLink],
	templateUrl: './home.html',
	styleUrl: './home.scss'
})
export class Home {
	protected readonly part1 = links('/part1')
	protected readonly part2: Link[] = [
		{ label: 'Drawing Instructions', path: '/part2/instructions', icon: DRAW },
		{ label: 'Tutorial', path: '/part2/tutorial', icon: TUTORIAL },
		{ label: 'Challenges', path: '/part2/challenges', icon: CHALLENGES }
	]

	/** The example shown in both pictures: posts 0,0,0,1,2,3, starting at 50 cm with velocity 30 cm/s */
	private static readonly EXAMPLE = { position: 50, velocity: 30, posts: [0, 0, 0, 1, 2, 3] }

	protected readonly track = (() => {
		const posts = Home.EXAMPLE.posts
		const heads = posts.map((h, i) => ({ i, h, x: xOf(i * TRACK.rampCm), y: yOf(h) }))
		const path = `M${heads[0].x},${yOf(-1)} ` + heads.map(p => `L${p.x},${p.y}`).join(' ') + ` L${heads[5].x},${yOf(-1)}`
		return { heads, path, base: yOf(-1), ball: ballCentre(posts, Home.EXAMPLE.position), startX: xOf(Home.EXAMPLE.position) }
	})()

	/** The position graph that this arrangement really produces */
	protected readonly curve = (() => {
		const x = (t: number) => 50 + t * 12.4
		const y = (s: number) => 200 - s * 0.32
		const data = Motion.fromSetup(Home.EXAMPLE, MODE_NORMAL).data
		return data.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.s).toFixed(1)}`).join(' ')
	})()
}
