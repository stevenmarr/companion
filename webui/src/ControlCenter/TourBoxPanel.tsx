import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Button } from '~/Components/Button.js'
import { trpc, useMutationExt } from '~/Resources/TRPC.js'
import '~/Buttons/Hardware/hardware.css'

const MODIFIERS = ['side', 'top', 'tall', 'short']
const ROTARIES = ['knob', 'dial', 'scroll']
const CONTROLS = [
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
]
const NAMES: Record<string, string> = {
	knob: 'Knob',
	dial: 'Dial',
	scroll: 'Scroll',
	side: 'Side',
	top: 'Top',
	tall: 'Tall',
	short: 'Short',
	up: 'Up',
	down: 'Down',
	left: 'Left',
	right: 'Right',
	tour: 'Tour',
	c1: 'C1',
	c2: 'C2',
}

/** TourBox Elite, drawn in place. Assignment lives here. Control Center only supplies the actions. */
export function TourBoxPanel(): React.JSX.Element {
	const query = useQuery({ ...trpc.controlCenterDesk.state.queryOptions(), refetchInterval: 1000 })
	const assign = useMutationExt(trpc.controlCenterDesk.tourboxAssign.mutationOptions())
	const remove = useMutationExt(trpc.controlCenterDesk.tourboxRemove.mutationOptions())
	const learn = useMutationExt(trpc.controlCenterDesk.tourboxLearn.mutationOptions())
	const data = query.data
	const [control, setControl] = useState('knob')
	const [held, setHeld] = useState<string[]>([])
	const [event, setEvent] = useState<'press' | 'release' | 'rotate-left' | 'rotate-right'>('rotate-right')
	const [connectionId, setConnectionId] = useState('')
	const [actionId, setActionId] = useState('transitionRateUp')
	const [me, setMe] = useState('1')
	const [alsoFireOnTap, setAlsoFireOnTap] = useState(false)

	useEffect(() => {
		const selected = data?.tourboxSelected
		if (!selected) return
		setControl(selected.control)
		setHeld(selected.held)
		if (
			selected.event === 'press' ||
			selected.event === 'release' ||
			selected.event === 'rotate-left' ||
			selected.event === 'rotate-right'
		) {
			setEvent(selected.event)
		}
	}, [data?.tourboxSelected])

	const slots = data?.tourboxSlots || []
	const badge = (id: string) => slots.filter((slot) => slot.control === id).length

	const pick = (id: string, shift: boolean) => {
		if (shift && MODIFIERS.includes(id)) {
			setHeld((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
			return
		}
		setControl(id)
		setEvent(ROTARIES.includes(id) ? 'rotate-right' : 'press')
	}

	if (!data?.tourbox?.connected) {
		return (
			<div className="cc-desk">
				<h5>TourBox</h5>
				<p>No TourBox is connected. Control Center did not report one, so nothing was added.</p>
			</div>
		)
	}

	const systems = (data.systems || []).filter((system) => system.connectionId)
	return (
		<div className="cc-desk">
			<h5>TourBox Elite</h5>
			<p>
				{data.tourbox.product}
				{data.tourbox.port ? ` on ${data.tourbox.port}` : ''}. Shift-click a modifier, or press Learn and use the
				device.
			</p>
			<div className="tb-elite" aria-label="TourBox Elite">
				{CONTROLS.map((id) => (
					<button
						key={id}
						type="button"
						className={`tb-${id}${control === id || held.includes(id) ? ' on' : ''}${badge(id) ? ' badge' : ''}`}
						data-badge={badge(id) || undefined}
						onClick={(e) => pick(id, e.shiftKey)}
					>
						{NAMES[id]}
					</button>
				))}
			</div>
			<div className="flex flex-wrap gap-2 items-center">
				<Button
					size="sm"
					color={data.tourboxLearn ? 'warning' : 'secondary'}
					onClick={() => {
						void (async () => {
							await learn.mutateAsync({ learn: !data.tourboxLearn })
							await query.refetch()
						})()
					}}
				>
					{data.tourboxLearn ? 'Learning' : 'Learn'}
				</Button>
				<span>
					{held.length ? `${held.join('+')}+` : ''}
					{control} {event}
				</span>
				<select value={event} onChange={(e) => setEvent(e.target.value as typeof event)}>
					<option value="press">press</option>
					<option value="release">release</option>
					<option value="rotate-left">rotate left</option>
					<option value="rotate-right">rotate right</option>
				</select>
				<select value={connectionId} onChange={(e) => setConnectionId(e.target.value)}>
					<option value="">Connection</option>
					{systems.map((system) => (
						<option key={system.connectionId} value={system.connectionId || ''}>
							{system.name}
						</option>
					))}
				</select>
				<input value={actionId} onChange={(e) => setActionId(e.target.value)} placeholder="action id" />
				<label>
					M/E <input value={me} onChange={(e) => setMe(e.target.value)} style={{ width: 40 }} />
				</label>
				<label>
					<input type="checkbox" checked={alsoFireOnTap} onChange={(e) => setAlsoFireOnTap(e.target.checked)} /> also
					fire on tap
				</label>
				<Button
					size="sm"
					color="primary"
					onClick={() => {
						void (async () => {
							await assign.mutateAsync({
								control,
								held,
								event,
								alsoFireOnTap,
								action: connectionId ? { connectionId, actionId, options: me.trim() ? { me: Number(me) } : {} } : null,
							})
							await query.refetch()
						})()
					}}
				>
					Assign
				</Button>
			</div>
			<ul>
				{slots.map((slot) => (
					<li key={slot.id}>
						{slot.held.length ? `${slot.held.join('+')}+` : ''}
						{slot.control} {slot.event}
						{slot.action ? ` → ${slot.action.actionId}` : ' (unassigned)'}
						{slot.alsoFireOnTap ? ' tap' : ''}{' '}
						<Button
							size="sm"
							color="light"
							onClick={() => {
								void (async () => {
									await remove.mutateAsync({ id: slot.id })
									await query.refetch()
								})()
							}}
						>
							Remove
						</Button>
					</li>
				))}
			</ul>
			<p className="tb-note">
				Companion runs this assignment by calling the Control Center catalog. Control Center's own TourBox map is not
				changed. If this control is also in that map, clear it there so only Companion runs. Unassigned controls keep
				the show map. Detection and the port picker are unchanged. The longest held combination wins. A modifier does
				not also fire its own press unless also fire on tap is set.
			</p>
		</div>
	)
}
