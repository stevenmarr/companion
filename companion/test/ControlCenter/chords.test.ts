import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { resolveSlot, releaseAction, applyEvent, emptyState } =
	require('../../lib/ControlCenter/tourbox-chords.cjs') as {
		resolveSlot: (slots: Slot[], control: string, event: string, held: string[]) => Slot | null
		releaseAction: (slots: Slot[], control: string, held: string[], fired: Slot[]) => Slot | null
		applyEvent: (
			state: { downAt: Record<string, string[]>; fired: Slot[] },
			slots: Slot[],
			event: { kind: string; control: string; ticks?: number; held?: string[] }
		) => { state: { downAt: Record<string, string[]>; fired: Slot[] }; run: Slot | null }
		emptyState: () => { downAt: Record<string, string[]>; fired: Slot[] }
	}

interface Slot {
	control: string
	event: string
	held: string[]
	alsoFireOnTap?: boolean
	action: { id: string }
}

const slots: Slot[] = [
	{ control: 'knob', event: 'rotate-right', held: [], action: { id: 'zoom' } },
	{ control: 'knob', event: 'rotate-right', held: ['side'], action: { id: 'focus' } },
	{ control: 'knob', event: 'rotate-right', held: ['side', 'top'], action: { id: 'iris' } },
	{ control: 'knob', event: 'rotate-left', held: ['side'], action: { id: 'focus-out' } },
	{ control: 'side', event: 'press', held: [], action: { id: 'side' } },
]

describe('TourBox combinations', () => {
	it('uses the longest held set, and does not steal the other direction', () => {
		expect(resolveSlot(slots, 'knob', 'rotate-right', [])?.action.id).toBe('zoom')
		expect(resolveSlot(slots, 'knob', 'rotate-right', ['side'])?.action.id).toBe('focus')
		expect(resolveSlot(slots, 'knob', 'rotate-right', ['top', 'side'])?.action.id).toBe('iris')
		expect(resolveSlot(slots, 'knob', 'rotate-left', ['side'])?.action.id).toBe('focus-out')
	})

	it('does not fire a modifier that was held for a combination unless tap is set', () => {
		const fired = [slots[1]]
		expect(releaseAction(slots, 'side', [], fired)).toBeNull()
		expect(releaseAction(slots, 'side', [], [])?.action.id).toBe('side')
		const tap = [{ ...slots[4], alsoFireOnTap: true }]
		expect(releaseAction(tap, 'side', [], fired)?.action.id).toBe('side')
	})

	it('runs side+knob on a turn and does not also run side on release', () => {
		let state = emptyState()
		let step = applyEvent(state, slots, { kind: 'press', control: 'side', held: [] })
		expect(step.run).toBeNull()
		state = step.state
		step = applyEvent(state, slots, { kind: 'turn', control: 'knob', ticks: 1, held: ['side'] })
		expect(step.run?.action.id).toBe('focus')
		state = step.state
		step = applyEvent(state, slots, { kind: 'release', control: 'side', held: [] })
		expect(step.run).toBeNull()
	})
})
