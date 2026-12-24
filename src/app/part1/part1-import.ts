import { Component, inject } from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { CustomChallenges } from './custom-challenges'

/** Opened from a shared link: adds the challenge it carries and goes to it. */
@Component({ selector: 'gt-part1-import', template: '<p style="padding:24px">Opening the challenge…</p>' })
export class Part1Import {
	constructor() {
		const code = inject(ActivatedRoute).snapshot.queryParamMap.get('c') ?? ''
		const id = inject(CustomChallenges).import(code)
		void inject(Router).navigate(id ? ['/part1/challenges', id] : ['/part1/challenges'], { replaceUrl: true })
	}
}
