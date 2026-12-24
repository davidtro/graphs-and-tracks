import { ChangeDetectionStrategy, Component } from '@angular/core'

@Component({
	selector: 'gt-about',
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './about.html',
	styleUrl: './about.scss'
})
export class About {}
