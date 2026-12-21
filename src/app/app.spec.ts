import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { describe, it, expect } from 'vitest'
import { App } from './app'
import { routes } from './app.routes'

describe('App', () => {
	it('creates the shell with the toolbar', async () => {
		await TestBed.configureTestingModule({ imports: [App], providers: [provideRouter(routes)] }).compileComponents()
		const fixture = TestBed.createComponent(App)
		await fixture.whenStable()
		expect((fixture.nativeElement as HTMLElement).querySelector('.toolbar')?.textContent).toContain('Graphs and Tracks')
	})
})
