import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { planProvision, templatesFromCatalog, moveInOrder } = require('../../lib/ControlCenter/provision.cjs') as {
	planProvision: (
		existing: { moduleId: string; host: string; port: number; system: string }[],
		catalog: { systems?: unknown[]; error?: string } | null,
		hub: { host: string; port: number } | null
	) => { create: { system: string; host: string; moduleId: string }[]; error: string | null }
	templatesFromCatalog: (catalog: unknown) => {
		id: string
		name: string
		group: string
		surface: string
		buttonCount: number
		cells: { actionId: string; kind: string; row: number; column: number }[]
	}[]
	moveInOrder: (order: string[], index: number, dir: number) => string[]
}

const catalog = {
	systems: [
		{
			id: 'atem',
			name: 'ATEM 1',
			type: 'atem',
			group: 'production switcher',
			actions: [
				{ id: 'cut', label: 'Cut' },
				{ id: 'transitionRate', label: 'Transition rate', encoder: true },
				{ id: 'transitionRateUp', label: 'Transition rate up', encoder: true },
				{ id: 'transitionRateDown', label: 'Transition rate down', encoder: true },
				{ id: 'style', label: 'Transition type' },
				{ id: 'cc_deck_key', label: 'no' },
			],
		},
		{
			id: 'ptz',
			name: 'Cam A',
			type: 'ptz',
			group: 'camera',
			actions: [{ id: 'recall', label: 'Recall' }],
		},
		{ id: 'empty', name: 'Nothing', type: 'other', group: 'other', actions: [] },
	],
}

describe('Control Center connections from the catalog', () => {
	it('does not invent connections when Control Center is unreachable', () => {
		const plan = planProvision(
			[],
			{ error: 'Control Center is unreachable at http://127.0.0.1:8080' },
			{ host: '127.0.0.1', port: 8080 }
		)
		expect(plan.create).toEqual([])
		expect(plan.error).toMatch(/unreachable/)
		const none = planProvision([], null, null)
		expect(none.create).toEqual([])
		expect(none.error).toMatch(/Add one Control Center connection/)
	})

	it('adds each wired system once, reusing the one address', () => {
		const hub = { host: '10.0.0.8', port: 8080 }
		const first = planProvision([], catalog, hub)
		expect(first.create.map((row) => row.system)).toEqual(['atem', 'ptz', 'empty'])
		expect(first.create[0].host).toBe('10.0.0.8')
		expect(first.create[0].moduleId).toBe('pvllc-control-center')
		const again = planProvision(
			[{ moduleId: 'pvllc-control-center', host: '10.0.0.8', port: 8080, system: 'atem' }],
			catalog,
			hub
		)
		expect(again.create.map((row) => row.system)).toEqual(['ptz', 'empty'])
	})

	it('builds Stream Deck + XL templates from catalog actions, in Control Center order', () => {
		const templates = templatesFromCatalog(catalog)
		expect(templates.map((row) => row.id)).toEqual(['atem', 'ptz'])
		expect(templates.every((row) => row.surface === 'streamdeck-plus-xl')).toBe(true)
		const atem = templates[0]
		expect(atem.buttonCount).toBe(3)
		expect(atem.cells.map((cell) => cell.actionId)).toEqual([
			'cat_cut',
			'cat_style',
			'cat_transitionRate',
			'cat_transitionRate',
		])
		expect(atem.cells.some((cell) => cell.actionId === 'cc_deck_key' || cell.actionId === 'cc_deck_dial')).toBe(false)
		const knob = atem.cells.find((cell) => cell.kind === 'encoder')
		expect(knob).toMatchObject({
			row: 5,
			column: 0,
			actionId: 'cat_transitionRate',
			upActionId: 'cat_transitionRateUp',
			downActionId: 'cat_transitionRateDown',
		})
		const touch = atem.cells.find((cell) => cell.kind === 'touch')
		expect(touch).toMatchObject({ row: 4, column: 0, actionId: 'cat_transitionRate' })
	})

	it('reorders a surface page list without dropping pages', () => {
		expect(moveInOrder(['home', 'atem', 'ptz'], 2, -1)).toEqual(['home', 'ptz', 'atem'])
		expect(moveInOrder(['home', 'atem'], 0, -1)).toEqual(['home', 'atem'])
	})
})
