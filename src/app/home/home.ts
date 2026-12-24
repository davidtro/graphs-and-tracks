import { Component } from '@angular/core'
import { RouterLink } from '@angular/router'

interface Link { label: string, path: string, icon: string }

const TUTORIAL = 'M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z'
const PRACTICE = 'M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z'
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
	protected readonly part2 = links('/part2')

	/** Example position graph for the Part II picture: a parabola rising, then a straight line down */
	protected readonly curve = (() => {
		const x = (t: number) => 50 + t * 12.4
		const y = (s: number) => 200 - s * 0.32
		const pts: string[] = []
		for (let t = 0; t <= 8; t += 0.5) {
			const s = 50 + 200 * (1 - ((8 - t) / 8) ** 2)
			pts.push(`${pts.length ? 'L' : 'M'}${x(t).toFixed(1)} ${y(s).toFixed(1)}`)
		}
		pts.push(`L${x(18).toFixed(1)} ${y(0).toFixed(1)}`)
		return pts.join(' ')
	})()
}
