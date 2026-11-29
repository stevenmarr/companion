'use strict'
// Which Control Center connections to add, and which Stream Deck + XL templates to offer.
// Pure: no Companion process, no network. One hub address is reused. A system that already
// has a connection is not added again. If Control Center cannot be read, nothing is invented.
// Templates are catalog actions. They are not cc_deck_key or cc_deck_dial page-slot presses.

const CC_MODULE_IDS = ['pvllc-control-center', 'rs6-presets']
const ENCODER_COLUMNS = [0, 2, 3, 5, 6, 8]
const GROUP_LABELS = {
	camera: 'Cameras',
	'high-res switcher': 'High-res switchers',
	'production switcher': 'Production switchers',
	other: 'Other',
}

function planProvision(existing, catalog, hub) {
	if (!hub || !hub.host) {
		return {
			create: [],
			error:
				'Add one Control Center connection and set its address. Companion reuses that address for every wired system.',
		}
	}
	if (!catalog || catalog.error) {
		return {
			create: [],
			error: catalog && catalog.error ? catalog.error : 'Control Center is unreachable. No connections were added.',
		}
	}
	const systems = Array.isArray(catalog.systems) ? catalog.systems : null
	if (!systems) {
		return { create: [], error: 'Control Center did not return a system catalog. No connections were added.' }
	}
	const have = new Set(
		(existing || [])
			.filter(
				(row) =>
					row &&
					CC_MODULE_IDS.includes(row.moduleId) &&
					row.system &&
					row.host === hub.host &&
					Number(row.port) === Number(hub.port)
			)
			.map((row) => row.system)
	)
	const create = []
	for (const system of systems) {
		if (!system || !system.id || have.has(system.id)) continue
		create.push({
			moduleId: 'pvllc-control-center',
			label: system.name || system.id,
			host: hub.host,
			port: Number(hub.port) || 8080,
			system: system.id,
			name: system.name || system.id,
			type: system.type || '',
			group: system.group || 'other',
		})
	}
	return { create, error: null }
}

function actionId(id) {
	return `cat_${id}`
}

function variableId(id) {
	return String(id == null ? '' : id).replace(/[^A-Za-z0-9_]/g, '_')
}

function feedbackFor(system, action) {
	const vars = new Set(((system && system.variables) || []).map((v) => v && v.id))
	if (/^(transition|style)/.test(action.id) && vars.has('me1.transition'))
		return `cat_var_${variableId('me1.transition')}`
	if (/^wipe/.test(action.id) && vars.has('me1.wipe')) return `cat_var_${variableId('me1.wipe')}`
	return null
}

function templateActions(system) {
	const actions = Array.isArray(system && system.actions) ? system.actions : []
	const ids = new Set(actions.filter((action) => action && action.id).map((action) => action.id))
	return actions
		.filter((action) => {
			if (!action || !action.id) return false
			if (action.id === 'cc_deck_key' || action.id === 'cc_deck_dial') return false
			if (/(Up|Down)$/.test(action.id)) return false
			return true
		})
		.map((action) => {
			const row = {
				actionId: actionId(action.id),
				catalogId: action.id,
				label: action.label || action.id,
				encoder: !!action.encoder,
				upActionId: null,
				downActionId: null,
				feedbackId: feedbackFor(system, action),
			}
			if (row.encoder && ids.has(`${action.id}Up`) && ids.has(`${action.id}Down`)) {
				row.upActionId = actionId(`${action.id}Up`)
				row.downActionId = actionId(`${action.id}Down`)
			}
			return row
		})
}

/** One Stream Deck + XL template per wired system that has actions, in catalog order. */
function templatesFromCatalog(catalog) {
	const systems = Array.isArray(catalog && catalog.systems) ? catalog.systems : []
	const out = []
	for (const system of systems) {
		if (!system || !system.id) continue
		const actions = templateActions(system)
		if (!actions.length) continue
		const buttons = []
		const knobs = []
		for (const action of actions) {
			if (action.encoder && action.upActionId) knobs.push(action)
			else buttons.push(action)
		}
		const cells = []
		buttons.forEach((action, index) => {
			if (index >= 36) return
			cells.push({ row: Math.floor(index / 9), column: index % 9, kind: 'button', ...action })
		})
		knobs.forEach((action, index) => {
			const column = ENCODER_COLUMNS[index]
			if (column == null) return
			cells.push({ row: 5, column, kind: 'encoder', ...action })
			cells.push({ row: 4, column, kind: 'touch', ...action, feedback: true })
		})
		out.push({
			id: system.id,
			name: system.name || system.id,
			type: system.type || '',
			group: system.group || 'other',
			groupLabel: GROUP_LABELS[system.group] || GROUP_LABELS.other,
			surface: 'streamdeck-plus-xl',
			buttonCount: actions.length,
			cells,
		})
	}
	return out
}

function moveInOrder(order, index, dir) {
	const next = (order || []).slice()
	const to = index + dir
	if (to < 0 || to >= next.length) return next
	const [row] = next.splice(index, 1)
	next.splice(to, 0, row)
	return next
}

module.exports = {
	CC_MODULE_IDS,
	GROUP_LABELS,
	planProvision,
	templatesFromCatalog,
	moveInOrder,
}
