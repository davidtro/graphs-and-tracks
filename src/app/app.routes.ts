import { Routes } from '@angular/router'

const part2Page = () => import('./part2/part2-page').then(m => m.Part2Page)
const part1Page = () => import('./part1/part1-page').then(m => m.Part1Page)
const challengeList = () => import('./shared/challenge-list').then(m => m.ChallengeList)
const about = () => import('./shell/about').then(m => m.About)

export const routes: Routes = [
	{ path: '', pathMatch: 'full', loadComponent: () => import('./home/home').then(m => m.Home) },

	// Part I -- From Graphs to Motion (still being moved into this app)
	{ path: 'part1/tutorial', loadComponent: part1Page, data: { kind: 'tutorial' } },
	{ path: 'part1/practice', loadComponent: part1Page, data: { kind: 'practice' } },
	{ path: 'part1/challenges', loadComponent: challengeList, data: { part: 1 } },
	{ path: 'part1/challenges/new', loadComponent: part1Page, data: { kind: 'editor' } },
	{ path: 'part1/challenges/:id', loadComponent: part1Page, data: { kind: 'challenge' } },
	{ path: 'part1/import', loadComponent: () => import('./part1/part1-import').then(m => m.Part1Import) },
	{ path: 'part1/about', loadComponent: about },

	// Part II -- From Motion to Graphs
	{ path: 'part2', pathMatch: 'full', redirectTo: 'part2/instructions' },
	{ path: 'part2/instructions', loadComponent: part2Page, data: { mode: 'instructions' } },
	{ path: 'part2/tutorial', loadComponent: part2Page, data: { mode: 'tutorial' } },
	{ path: 'part2/practice', pathMatch: 'full', redirectTo: 'part2/challenges' },
	{ path: 'part2/challenges', loadComponent: challengeList, data: { part: 2 } },
	{ path: 'part2/challenges/:id', loadComponent: part2Page, data: { mode: 'challenge' } },
	{ path: 'part2/about', loadComponent: about },

	// Addresses used by the earlier preview
	{ path: 'motion-to-graphs', pathMatch: 'full', redirectTo: 'part2/tutorial' },
	{ path: 'motion-to-graphs/tutorial', redirectTo: 'part2/tutorial' },
	{ path: 'motion-to-graphs/practice', redirectTo: 'part2/challenges' },
	{ path: 'motion-to-graphs/challenges', redirectTo: 'part2/challenges' },
	{ path: 'motion-to-graphs/challenges/:id', redirectTo: 'part2/challenges/:id' },

	{ path: '**', redirectTo: '' }
]
