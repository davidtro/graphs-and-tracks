import { Component, inject } from '@angular/core'
import { ActivatedRoute, RouterLink } from '@angular/router'

@Component({
	selector: 'gt-part1-soon',
	imports: [RouterLink],
	template: `
		<section>
			<h2>Part I -- {{ section }}</h2>
			<p>This section is being moved into the combined app.</p>
			<p>In the meantime, the original Part I is available at
				<a href="https://graphsandtracks.com">graphsandtracks.com</a>.</p>
			<p><a routerLink="/part2/tutorial">Try Part II -- From Motion to Graphs</a> &nbsp;|&nbsp;
				<a routerLink="/">Title screen</a></p>
		</section>
	`,
	styles: `
		section { max-width: 560px; margin: 48px auto; padding: 0 16px; font-size: 18px; line-height: 1.5; }
		h2 { color: #d6103c; font-weight: 500; }
		a { color: #d6103c; }
	`
})
export class Part1Soon {
	protected readonly section: string = inject(ActivatedRoute).snapshot.data['section']
}
