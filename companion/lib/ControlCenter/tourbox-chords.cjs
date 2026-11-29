'use strict'
// TourBox combinations. Companion owns the surface. The fork copies these rules.

const MODIFIERS = Object.freeze(['side', 'top', 'tall', 'short'])
const ROTARIES = Object.freeze(['knob', 'dial', 'scroll'])
const CONTROLS = Object.freeze([
	'knob',
	'dial',
	'scroll',
	'side',
	'top',
	'tall',
	'short',
	'up',
	'down',
	'left',
	'right',
	'tour',
	'c1',
	'c2',
])

function normHeld(held) {
	const list = held == null ? [] : Array.isArray(held) ? held : [...held]
	const set = new Set(list.map((h) => String(h).toLowerCase()).filter((h) => MODIFIERS.includes(h)))
	return MODIFIERS.filter((m) => set.has(m))
}

function resolveSlot(slots, control, event, held) {
	const id = String(control || '').toLowerCase()
	const ev = event || 'press'
	const want = new Set(normHeld(held).filter((h) => h !== id))
	let best = null
	let bestN = -1
	for (const slot of slots || []) {
		if (!slot || String(slot.control || '').toLowerCase() !== id) continue
		if ((slot.event || 'press') !== ev) continue
		const need = normHeld(slot.held)
		if (need.some((m) => !want.has(m))) continue
		if (need.length > bestN) {
			best = slot
			bestN = need.length
		}
	}
	return best
}

function releaseAction(slots, control, heldDuring, firedWhileHeld) {
	const id = String(control || '').toLowerCase()
	const usedAsModifier = (firedWhileHeld || []).some(
		(slot) => normHeld(slot && slot.held).includes(id) && String(slot.control) !== id
	)
	const own = resolveSlot(slots, id, 'press', heldDuring)
	if (!own) return null
	if (usedAsModifier && !own.alsoFireOnTap) return null
	return own
}

function emptyState() {
	return { downAt: {}, fired: [] }
}

function applyEvent(state, slots, event) {
	const next = {
		downAt: { ...((state && state.downAt) || {}) },
		fired: ((state && state.fired) || []).slice(),
	}
	const control = String((event && event.control) || '').toLowerCase()
	const kind = (event && (event.kind || event.event)) || ''
	const held = normHeld(event && event.held).filter((h) => h !== control)
	if (!control) return { state: next, run: null }
	if (kind === 'press') {
		next.downAt[control] = held
		return { state: next, run: null }
	}
	if (kind === 'turn') {
		const dir = Number(event.ticks) < 0 ? 'rotate-left' : 'rotate-right'
		const slot = resolveSlot(slots, control, dir, held)
		if (slot) next.fired.push(slot)
		return { state: next, run: slot }
	}
	if (kind === 'release') {
		const during = next.downAt[control] || []
		delete next.downAt[control]
		const run = releaseAction(slots, control, during, next.fired)
		next.fired = next.fired.filter((slot) => !normHeld(slot && slot.held).includes(control))
		return { state: next, run }
	}
	return { state: next, run: null }
}

module.exports = {
	MODIFIERS,
	ROTARIES,
	CONTROLS,
	normHeld,
	resolveSlot,
	releaseAction,
	emptyState,
	applyEvent,
}
