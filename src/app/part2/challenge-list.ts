import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { RouterLink } from '@angular/router'
import { LEVELS, PART2_CHALLENGES } from './challenges'
import { Part2Progress } from './progress'

@Component({
	selector: 'gt-part2-challenge-list',
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [RouterLink],
	templateUrl: './challenge-list.html',
	styleUrl: './challenge-list.scss'
})
export class Part2ChallengeList {
	protected readonly progress = inject(Part2Progress)

	protected readonly columns = LEVELS.map(l => ({
		...l,
		stars: Array.from({ length: 3 }, (_, i) => i < l.stars),
		challenges: PART2_CHALLENGES.filter(c => c.level === l.level)
	}))
}
