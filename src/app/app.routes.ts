import { Routes } from '@angular/router'

export const routes: Routes = [
	{ path: '', pathMatch: 'full', redirectTo: 'motion-to-graphs' },
	{
		path: 'motion-to-graphs',
		loadComponent: () => import('./part2/part2-page').then(m => m.Part2Page)
	},
	{ path: '**', redirectTo: 'motion-to-graphs' }
]
