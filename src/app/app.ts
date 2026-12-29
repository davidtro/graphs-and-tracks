import { Component, DOCUMENT, computed, inject, signal } from '@angular/core'
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router'
import { filter } from 'rxjs'

@Component({
	selector: 'app-root',
	imports: [RouterOutlet, RouterLink, RouterLinkActive],
	templateUrl: './app.html',
	styleUrl: './app.scss'
})
export class App {
	private readonly router = inject(Router)
	private readonly document = inject(DOCUMENT)

	private readonly url = signal(this.router.url)

	/** Which part of the program is on screen: the title bar takes that part's colour */
	protected readonly part = computed<1 | 2 | null>(() => {
		const url = this.url()
		return url.startsWith('/part1') ? 1 : url.startsWith('/part2') ? 2 : null
	})

	protected readonly fullscreen = signal(false)
	/** iPads and iPhones cannot show a web page full screen; there the app has to be added to the Home Screen */
	protected readonly canMaximize = !!this.document.documentElement.requestFullscreen
	/** Already running as an installed app (no browser bars to hide) */
	private readonly installed = !!(globalThis.navigator as { standalone?: boolean }).standalone
		|| !!globalThis.matchMedia?.('(display-mode: standalone)').matches
	/** A touch device that cannot maximize: explain how to install the app instead */
	protected readonly canInstallHint = !this.canMaximize && !this.installed
		&& (globalThis.matchMedia?.('(pointer: coarse)').matches ?? false)
	protected readonly showInstallHelp = signal(false)

	constructor() {
		this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => this.url.set(e.urlAfterRedirects))
		this.document.addEventListener('fullscreenchange', () => this.fullscreen.set(!!this.document.fullscreenElement))
	}

	protected toggleFullscreen() {
		if (this.document.fullscreenElement) {
			void this.document.exitFullscreen()
		} else {
			void this.document.documentElement.requestFullscreen()
		}
	}
}
