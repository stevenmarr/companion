import { createRequire } from 'node:module'
import { nanoid } from 'nanoid'
import z from 'zod'
import { EntityModelType } from '@companion-app/shared/Model/EntityModel.js'
import { InstanceVersionUpdatePolicy, ModuleInstanceType } from '@companion-app/shared/Model/Instance.js'
import type { PageSurfaceLayoutId } from '@companion-app/shared/PageSurfaceLayout.js'
import type { ControlsController } from '../Controls/Controller.js'
import type { DataStoreTableView } from '../Data/StoreBase.js'
import type { InstanceController } from '../Instance/Controller.js'
import type { InstanceDefinitions } from '../Instance/Definitions.js'
import LogController from '../Log/Controller.js'
import { publicProcedure, router } from '../UI/TRPC.js'

const require = createRequire(import.meta.url)
const { planProvision, templatesFromCatalog } = require('./provision.cjs') as {
	planProvision: (
		existing: { moduleId: string; host: string; port: number; system: string }[],
		catalog: { systems?: CatalogSystem[]; error?: string } | null,
		hub: { host: string; port: number } | null
	) => { create: PlannedConnection[]; error: string | null }
	templatesFromCatalog: (catalog: { systems?: CatalogSystem[] } | null) => TemplatePage[]
}
const chords = require('./tourbox-chords.cjs') as {
	applyEvent: (
		state: ChordState,
		slots: TourSlot[],
		event: { kind?: string; control?: string; ticks?: number; held?: string[] }
	) => { state: ChordState; run: TourSlot | null }
	emptyState: () => ChordState
}

const CC_MODULE_IDS = ['pvllc-control-center', 'rs6-presets']
const FETCH_TIMEOUT_MS = 4000

export interface CatalogSystem {
	id: string
	name?: string
	type?: string
	group?: string
	connected?: boolean
	actions?: { id: string; label?: string; encoder?: boolean }[]
}

interface PlannedConnection {
	moduleId: string
	label: string
	host: string
	port: number
	system: string
	name: string
	type: string
	group: string
}

interface TemplateCell {
	row: number
	column: number
	kind: string
	actionId: string
	catalogId: string
	label: string
	encoder: boolean
	upActionId?: string | null
	downActionId?: string | null
	feedbackId?: string | null
	feedback?: boolean
}

interface TemplatePage {
	id: string
	name: string
	type: string
	group: string
	groupLabel: string
	surface: string
	buttonCount: number
	cells: TemplateCell[]
}

export interface HomeButton {
	connectionId: string
	pageNumber: number
	label: string
}

export interface TourSlot {
	id: string
	control: string
	held: string[]
	event: 'press' | 'release' | 'rotate-left' | 'rotate-right'
	alsoFireOnTap: boolean
	action: { connectionId: string; actionId: string; options: Record<string, unknown> } | null
}

interface ChordState {
	downAt: Record<string, string[]>
	fired: TourSlot[]
}

interface TourState {
	slots: TourSlot[]
	learn: boolean
	selected: { control: string; held: string[]; event: string } | null
}

const slotSchema = z.object({
	id: z.string().min(1).max(80).optional(),
	control: z.string().min(1).max(40),
	held: z.array(z.string().max(40)).max(4),
	event: z.enum(['press', 'release', 'rotate-left', 'rotate-right']),
	alsoFireOnTap: z.boolean().optional(),
	action: z
		.object({
			connectionId: z.string().min(1),
			actionId: z.string().min(1).max(80),
			options: z.record(z.string(), z.unknown()).optional(),
		})
		.nullable(),
})

type JsonFetch = (
	url: string,
	init?: { method?: string; body?: string; headers?: Record<string, string>; signal?: AbortSignal }
) => Promise<{
	ok: boolean
	status: number
	json(): Promise<unknown>
}>

interface DeskPages {
	readonly store: {
		getPageCount(): number
		getPageInfo(pageNumber: number): { id: string; name?: string; surfaceLayout?: string | null } | undefined
	}
	insertPages(asPageNumber: number, pageNames: string[]): string[]
	setPageSurfaceLayout(pageNumber: number, surfaceLayout: PageSurfaceLayoutId | null): void
}

function errorOf(e: unknown): string {
	return e instanceof Error ? e.message : String(e)
}

function asConfig(config: unknown): { host?: unknown; port?: unknown; system?: unknown } {
	return config && typeof config === 'object' ? config : {}
}

/**
 * Control Center connections, the home screen, and Stream Deck + XL template pages.
 * Control Center is found from the one connection whose wired-system id is empty.
 * Every other wired system reuses that address. Nothing here is a page-slot press.
 */
export class ControlCenterDeskController {
	readonly #logger = LogController.createLogger('ControlCenter/Desk')
	readonly #instances: InstanceController
	readonly #pages: DeskPages
	readonly #controls: ControlsController | null
	readonly #definitions: InstanceDefinitions | null
	readonly #home: DataStoreTableView<Record<string, HomeButton>>
	readonly #tour: DataStoreTableView<Record<string, TourState>>
	readonly #fetch: JsonFetch
	#chord: ChordState = chords.emptyState()
	#seenLearn = ''
	#seenMarks: string[] = []
	#eventsPrimed = false
	#timer: ReturnType<typeof setInterval> | null = null

	constructor(
		db: { getTableView<T extends Record<string, any>>(name: string): DataStoreTableView<T> },
		instances: InstanceController,
		pages: DeskPages,
		controls?: ControlsController | null,
		definitions?: InstanceDefinitions | null,
		fetchImpl?: JsonFetch
	) {
		this.#instances = instances
		this.#pages = pages
		this.#controls = controls ?? null
		this.#definitions = definitions ?? null
		this.#home = db.getTableView<Record<string, HomeButton>>('cc_home_buttons')
		this.#tour = db.getTableView<Record<string, TourState>>('cc_tourbox')
		this.#fetch = fetchImpl ?? (async (url, init) => fetch(url, init))
		this.#timer = setInterval(() => {
			void this.#pollTourBox()
		}, 250)
		if (typeof this.#timer.unref === 'function') this.#timer.unref()
	}

	createTrpcRouter() {
		return router({
			state: publicProcedure.query(async () => this.state()),

			homeSet: publicProcedure
				.input(
					z.object({
						connectionId: z.string().min(1),
						pageNumber: z.number().int().min(1),
						label: z.string().max(80).optional(),
					})
				)
				.mutation(({ input }) => {
					const row: HomeButton = {
						connectionId: input.connectionId,
						pageNumber: input.pageNumber,
						label: input.label || input.connectionId,
					}
					this.#home.set(input.connectionId, row)
					return row
				}),

			homeClear: publicProcedure.input(z.object({ connectionId: z.string().min(1) })).mutation(({ input }) => {
				this.#home.delete(input.connectionId)
				return { ok: true as const }
			}),

			placeTemplate: publicProcedure
				.input(z.object({ systemId: z.string().min(1).max(80) }))
				.mutation(async ({ input }) => this.placeTemplate(input.systemId)),

			tourboxAssign: publicProcedure.input(slotSchema).mutation(({ input }) => this.assignSlot(input)),

			tourboxRemove: publicProcedure.input(z.object({ id: z.string().min(1) })).mutation(({ input }) => {
				const state = this.#tourState()
				state.slots = state.slots.filter((slot) => slot.id !== input.id)
				this.#tour.set('state', state)
				return state.slots
			}),

			tourboxLearn: publicProcedure.input(z.object({ learn: z.boolean() })).mutation(({ input }) => {
				const state = this.#tourState()
				state.learn = input.learn
				if (!input.learn) state.selected = null
				this.#tour.set('state', state)
				return { learn: state.learn }
			}),

			exportBundle: publicProcedure.query(() => ({
				home: Object.values(this.#home.all() || {}),
				tourbox: this.#tourState().slots,
			})),
		})
	}

	hub(): { id: string; label: string; host: string; port: number; baseUrl: string } | null {
		let first: {
			id: string
			label: string
			host: string
			port: number
			baseUrl: string
			enabled: boolean
			system: string
		} | null = null
		for (const id of this.#instances.getAllConnectionIds()) {
			const row = this.#instances.getInstanceConfigOfType(id, ModuleInstanceType.Connection)
			if (!row || !CC_MODULE_IDS.includes(row.moduleId)) continue
			const cfg = asConfig(row.config)
			const host = typeof cfg.host === 'string' && cfg.host.trim() ? cfg.host.trim() : ''
			if (!host) continue
			const port = Number(cfg.port) > 0 && Number(cfg.port) < 65536 ? Number(cfg.port) : 8080
			const system = typeof cfg.system === 'string' ? cfg.system.trim() : ''
			const entry = {
				id,
				label: row.label,
				host,
				port,
				baseUrl: `http://${host}:${port}`,
				enabled: row.enabled,
				system,
			}
			if (!system && row.enabled) return entry
			if (!first || (!system && first.system)) first = entry
		}
		return first
	}

	existingRows(): { moduleId: string; host: string; port: number; system: string; id: string; label: string }[] {
		const out = []
		for (const id of this.#instances.getAllConnectionIds()) {
			const row = this.#instances.getInstanceConfigOfType(id, ModuleInstanceType.Connection)
			if (!row) continue
			const cfg = asConfig(row.config)
			out.push({
				id,
				label: row.label,
				moduleId: row.moduleId,
				host: typeof cfg.host === 'string' ? cfg.host.trim() : '',
				port: Number(cfg.port) || 8080,
				system: typeof cfg.system === 'string' ? cfg.system.trim() : '',
			})
		}
		return out
	}

	async state(): Promise<{
		error: string | null
		hub: { id: string; label: string; url: string } | null
		systems: {
			id: string
			name: string
			type: string
			group: string
			connected: boolean
			connectionId: string | null
		}[]
		home: HomeButton[]
		templates: {
			id: string
			name: string
			type: string
			group: string
			groupLabel: string
			buttonCount: number
			surface: string
		}[]
		tourbox: { connected: boolean; state: string; product: string; port: string; error: string | null }
		tourboxSlots: TourSlot[]
		tourboxLearn: boolean
		tourboxSelected: TourState['selected']
	}> {
		const hub = this.hub()
		const home = Object.values(this.#home.all() || {})
		if (!hub) {
			return {
				error:
					'Add one Control Center connection and set its address. Companion reuses that address for every wired system.',
				hub: null,
				systems: [],
				home,
				templates: [],
				tourbox: { connected: false, state: 'off', product: '', port: '', error: null },
				tourboxSlots: this.#tourState().slots,
				tourboxLearn: this.#tourState().learn,
				tourboxSelected: this.#tourState().selected,
			}
		}
		let catalog: { systems?: CatalogSystem[] } | null = null
		let error: string | null = null
		try {
			catalog = (await this.#call(hub, '/api/core/catalog')) as { systems?: CatalogSystem[] }
		} catch (e) {
			error = `Control Center is unreachable (${errorOf(e)}). No connections were added.`
		}
		const plan = planProvision(this.existingRows(), error ? { error } : catalog, { host: hub.host, port: hub.port })
		if (!error && plan.error) error = plan.error
		if (!error) {
			for (const row of plan.create) {
				try {
					this.#addSystem(row)
				} catch (e) {
					error = errorOf(e)
				}
			}
		}
		const rows = this.existingRows()
		const systems = error
			? []
			: (catalog?.systems || []).map((system) => {
					const hit = rows.find((row) => row.system === system.id && row.host === hub.host && row.port === hub.port)
					return {
						id: system.id,
						name: system.name || system.id,
						type: system.type || '',
						group: system.group || 'other',
						connected: !!system.connected,
						connectionId: hit ? hit.id : null,
					}
				})
		const templates = error
			? []
			: templatesFromCatalog(catalog).map((template) => ({
					id: template.id,
					name: template.name,
					type: template.type,
					group: template.group,
					groupLabel: template.groupLabel,
					buttonCount: template.buttonCount,
					surface: template.surface,
				}))
		const tour = this.#tourState()
		let tourbox = { connected: false, state: 'off', product: 'TourBox', port: '', error: null as string | null }
		if (!error) {
			try {
				const status = (await this.#call(hub, '/api/surfaces/tourbox')) as {
					state?: string
					product?: string
					port?: string
					error?: string | null
					events?: { kind?: string; control?: string; held?: string[]; ticks?: number; at?: string }[]
					device?: { product?: string } | null
				}
				const reported = status?.state || 'off'
				tourbox = {
					connected: reported === 'connected',
					state: reported,
					product: status?.device?.product || status?.product || 'TourBox',
					port: status?.port || '',
					error: status?.error || null,
				}
				if (tour.learn) this.#learnFrom(status?.events || [], tour)
			} catch (e) {
				tourbox.error = `Control Center is unreachable (${errorOf(e)}).`
			}
		}
		return {
			error,
			hub: { id: hub.id, label: hub.label, url: hub.baseUrl },
			systems,
			home,
			templates,
			tourbox,
			tourboxSlots: this.#tourState().slots,
			tourboxLearn: this.#tourState().learn,
			tourboxSelected: this.#tourState().selected,
		}
	}

	#addSystem(row: PlannedConnection): string {
		const [id] = this.#instances.addConnectionWithLabel({ type: row.moduleId }, row.label, {
			versionId: null,
			updatePolicy: InstanceVersionUpdatePolicy.Stable,
			disabled: false,
		})
		const saved = this.#instances.setConnectionLabelAndConfig(
			id,
			{
				label: null,
				enabled: true,
				config: { host: row.host, port: row.port, system: row.system, updates: 'longpoll', systems: 'off' },
				secrets: null,
				updatePolicy: null,
				upgradeIndex: null,
			},
			{ patchConfig: true }
		)
		if (!saved.ok) throw new Error(saved.message)
		this.#logger.info(`Control Center connection for ${row.name} (${row.system})`)
		return id
	}

	async placeTemplate(systemId: string): Promise<{ pageNumber: number; id: string; name: string; stamped: number }> {
		const hub = this.hub()
		if (!hub) throw new Error('Add one Control Center connection and set its address.')
		const catalog = (await this.#call(hub, '/api/core/catalog')) as { systems?: CatalogSystem[] }
		const template = templatesFromCatalog(catalog).find((row) => row.id === systemId)
		if (!template) throw new Error(`Control Center has no Stream Deck + XL template for ${systemId}.`)
		const pageNumber = this.#pages.store.getPageCount() + 1
		const ids = this.#pages.insertPages(pageNumber, [template.name])
		if (!ids[0]) throw new Error('Could not create the page')
		this.#pages.setPageSurfaceLayout(pageNumber, 'streamdeck-plus-xl')
		const connection = this.existingRows().find((row) => row.system === systemId && row.host === hub.host)
		const stamped = connection ? this.#stamp(pageNumber, connection.id, template.cells) : 0
		return { pageNumber, id: ids[0], name: template.name, stamped }
	}

	#stamp(pageNumber: number, connectionId: string, cells: TemplateCell[]): number {
		if (!this.#controls || !this.#definitions) return 0
		const definitions = this.#definitions
		let stamped = 0
		for (const cell of cells) {
			const controlId = this.#controls.createButtonControl({ pageNumber, row: cell.row, column: cell.column }, 'button')
			if (!controlId) continue
			const control = this.#controls.getControl(controlId) as
				| {
						supportsEntities?: boolean
						entities?: {
							isEditable?: boolean
							getStepIds?: () => string[]
							entityAdd: (
								location: { stepId: string; setId: string } | 'feedbacks',
								ownerId: null,
								entity: unknown
							) => unknown
						}
				  }
				| undefined
			const pool = control?.supportsEntities && control.entities?.isEditable ? control.entities : null
			if (!pool) continue
			const stepId = pool.getStepIds?.()[0] || '0'
			const addAction = (actionId: string | null | undefined, setId: string) => {
				if (!actionId) return
				const entity = definitions.createEntityItem(connectionId, EntityModelType.Action, actionId, null)
				if (entity && pool.entityAdd({ stepId, setId }, null, entity)) stamped++
			}
			const addFeedback = (feedbackId: string | null | undefined) => {
				if (!feedbackId) return
				const entity = definitions.createEntityItem(connectionId, EntityModelType.Feedback, feedbackId, null)
				if (entity && pool.entityAdd('feedbacks', null, entity)) stamped++
			}
			if (cell.kind === 'touch') {
				addFeedback(cell.feedbackId)
				continue
			}
			if (cell.kind === 'encoder') {
				addAction(cell.downActionId, 'rotate_left')
				addAction(cell.upActionId, 'rotate_right')
				addFeedback(cell.feedbackId)
				continue
			}
			addAction(cell.actionId, 'down')
		}
		return stamped
	}

	#tourState(): TourState {
		const stored = this.#tour.get('state')
		if (stored && Array.isArray(stored.slots)) {
			return { slots: stored.slots, learn: !!stored.learn, selected: stored.selected || null }
		}
		return { slots: [], learn: false, selected: null }
	}

	assignSlot(input: z.infer<typeof slotSchema>): TourSlot {
		const state = this.#tourState()
		const slot: TourSlot = {
			id: input.id || nanoid(10),
			control: input.control.toLowerCase(),
			held: input.held.map((item) => item.toLowerCase()),
			event: input.event,
			alsoFireOnTap: !!input.alsoFireOnTap,
			action: input.action
				? {
						connectionId: input.action.connectionId,
						actionId: input.action.actionId,
						options: input.action.options || {},
					}
				: null,
		}
		const key = `${slot.control}|${slot.held.slice().sort().join('+')}|${slot.event}`
		state.slots = state.slots.filter(
			(row) => `${row.control}|${row.held.slice().sort().join('+')}|${row.event}` !== key && row.id !== slot.id
		)
		state.slots.push(slot)
		state.selected = { control: slot.control, held: slot.held, event: slot.event }
		this.#tour.set('state', state)
		return slot
	}

	#learnFrom(
		events: { kind?: string; control?: string; held?: string[]; ticks?: number; at?: string }[],
		tour: TourState
	): void {
		const last = events[events.length - 1]
		if (!last || !last.control) return
		const mark = `${last.at || ''}|${last.kind}|${last.control}|${(last.held || []).join('+')}`
		if (mark === this.#seenLearn) return
		this.#seenLearn = mark
		if (last.kind !== 'press' && last.kind !== 'turn' && last.kind !== 'release') return
		const event =
			last.kind === 'turn'
				? Number(last.ticks) < 0
					? 'rotate-left'
					: 'rotate-right'
				: last.kind === 'release'
					? 'release'
					: 'press'
		tour.selected = {
			control: String(last.control).toLowerCase(),
			held: (last.held || []).map((item) => String(item).toLowerCase()).filter((item) => item !== last.control),
			event,
		}
		this.#tour.set('state', tour)
	}

	#remember(ev: { at?: string; kind?: string; control?: string; ticks?: number; held?: string[] }): void {
		const mark = `${ev.at || ''}|${ev.kind}|${ev.control}|${ev.ticks || 0}|${(ev.held || []).join('+')}`
		this.#seenMarks.push(mark)
		if (this.#seenMarks.length > 200) this.#seenMarks.splice(0, this.#seenMarks.length - 200)
	}

	async #pollTourBox(): Promise<void> {
		const slots = this.#tourState().slots.filter((slot) => slot.action)
		if (!slots.length) return
		const hub = this.hub()
		if (!hub) return
		let body: { events?: { kind?: string; control?: string; ticks?: number; held?: string[]; at?: string }[] }
		try {
			body = (await this.#call(hub, '/api/surfaces/tourbox/events')) as typeof body
		} catch {
			return
		}
		const events = body?.events || []
		if (!this.#eventsPrimed) {
			for (const ev of events) this.#remember(ev)
			this.#eventsPrimed = true
			return
		}
		for (const last of events) {
			const mark = `${last.at || ''}|${last.kind}|${last.control}|${last.ticks || 0}|${(last.held || []).join('+')}`
			if (this.#seenMarks.includes(mark)) continue
			this.#remember(last)
			const step = chords.applyEvent(this.#chord, slots, last)
			this.#chord = step.state
			if (!step.run?.action) continue
			const row = this.existingRows().find((item) => item.id === step.run?.action?.connectionId)
			if (!row?.system) continue
			try {
				await this.#call(
					hub,
					`/api/core/catalog/${encodeURIComponent(row.system)}/${encodeURIComponent(step.run.action.actionId)}`,
					{ method: 'POST', body: step.run.action.options || {} }
				)
			} catch (e) {
				this.#logger.warn(`TourBox ${step.run.control}: ${errorOf(e)}`)
			}
		}
	}

	async #call(hub: { baseUrl: string }, path: string, init?: { method?: string; body?: unknown }): Promise<unknown> {
		const ctrl = new AbortController()
		const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
		try {
			const res = await this.#fetch(hub.baseUrl + path, {
				method: init?.method ?? 'GET',
				headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
				body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
				signal: ctrl.signal,
			})
			const json = (await res.json().catch(() => null)) as { error?: string } | null
			if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
			return json
		} catch (e) {
			if (ctrl.signal.aborted) throw new Error(`Control Center did not answer at ${hub.baseUrl}`)
			throw e
		} finally {
			clearTimeout(timer)
		}
	}
}
