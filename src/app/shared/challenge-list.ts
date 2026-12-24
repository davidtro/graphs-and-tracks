import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { LEVELS, Part, challengesOf } from './challenges'
import { CustomChallenges } from '../part1/custom-challenges'
import { ChallengeProgress } from './progress'

/** The three columns of challenges, shared by Part I and Part II (the route says which). */
@Component({
	selector: 'gt-challenge-list',
	host: { '[class.part1]': 'part === 1', '[class.part2]': 'part === 2' },
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [RouterLink],
	templateUrl: './challenge-list.html',
	styleUrl: './challenge-list.scss'
})
export class ChallengeList {
	protected readonly progress = inject(ChallengeProgress)
	protected readonly customs = inject(CustomChallenges).list
	protected readonly levelNames = ['Easy', 'Medium', 'Hard']
	protected readonly levelClasses = ['easy', 'medium', 'hard']
	protected readonly part: Part = inject(ActivatedRoute).snapshot.data['part']
	protected readonly partName = this.part === 1 ? 'I' : 'II'

	protected readonly columns = LEVELS.map(l => ({
		...l,
		stars: Array.from({ length: 3 }, (_, i) => i < l.stars),
		challenges: challengesOf(this.part).filter(c => c.level === l.level)
	}))
}
