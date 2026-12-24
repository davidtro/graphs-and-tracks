import { Component } from '@angular/core'
import { RouterLink } from '@angular/router'

@Component({
	selector: 'gt-about',
	imports: [RouterLink],
	template: `
		<section>
			<h2>About Graphs and Tracks</h2>
			<p>Graphs and Tracks is a simulation designed for math and physics students to help develop
				an intuitive understanding of graphs of position, velocity and acceleration.</p>
			<p>It began in the late 1980s as educational software written in the cT language by David Trowbridge.
				The first web version of Part I was written by Carlos Guimaraes.</p>
			<p><a routerLink="/">Back to the title screen</a></p>
		</section>
	`,
	styles: `
		section { max-width: 640px; margin: 40px auto; padding: 0 16px; font-size: 18px; line-height: 1.5; }
		h2 { color: #009688; font-weight: 500; }
		a { color: #009688; }
	`
})
export class About {}
