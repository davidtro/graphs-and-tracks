import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { describe, it, expect } from 'vitest'
import { App } from './app'
import { routes } from './app.routes'

async function create() {
	await TestBed.configureTestingModule({ imports: [App], providers: [provideRouter(routes)] }).compileComponents()
	const fixture = TestBed.createComponent(App)
	await TestBed.inject(Router).navigateByUrl('/')
	await fixture.whenStable()
	fixture.detectChanges()
	return fixture
}

describe('App', () => {
	it('shows the title screen with links to six sections', async () => {
		const fixture = await create()
		const el = fixture.nativeElement as HTMLElement
		expect(el.querySelector('.toolbar')).toBeNull()
		expect(el.textContent).toContain('Graphs and Tracks')
		expect(el.querySelectorAll('gt-home nav.links a').length).toBe(6)
	})

	it('shows a title bar in the colour of the current part', async () => {
		const fixture = await create()
		await TestBed.inject(Router).navigateByUrl('/part1/practice')
		await fixture.whenStable()
		fixture.detectChanges()
		const bar = (fixture.nativeElement as HTMLElement).querySelector('.toolbar')
		expect(bar?.getAttribute('data-part')).toBe('1')
		expect(bar?.textContent).toContain('Part I')
	})
})
