import { Routes } from '@angular/router'

const page = () => import('./part2/part2-page').then(m => m.Part2Page)

export const routes: Routes = [
	{ path: '', pathMatch: 'full', redirectTo: 'motion-to-graphs/tutorial' },
	{ path: 'motion-to-graphs', pathMatch: 'full', redirectTo: 'motion-to-graphs/tutorial' },
	{ path: 'motion-to-graphs/tutorial', loadComponent: page, data: { mode: 'tutorial' } },
	{ path: 'motion-to-graphs/practice', loadComponent: page, data: { mode: 'practice' } },
	{
		path: 'motion-to-graphs/challenges',
		loadComponent: () => import('./part2/challenge-list').then(m => m.Part2ChallengeList)
	},
	{ path: 'motion-to-graphs/challenges/:id', loadComponent: page, data: { mode: 'challenge' } },
	{ path: '**', redirectTo: 'motion-to-graphs/tutorial' }
]
