import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '~/Components/Button.js'
import { trpc } from '~/Resources/TRPC.js'

const GROUP_ORDER = ['camera', 'high-res switcher', 'production switcher', 'other'] as const
const GROUP_LABEL: Record<(typeof GROUP_ORDER)[number], string> = {
	camera: 'Cameras',
	'high-res switcher': 'High-res switchers',
	'production switcher': 'Production switchers',
	other: 'Other',
}

/**
 * Left-nav "Control Center connections". Every wired system, from the catalog.
 * Selecting a row opens the connection Companion already created. Nothing is added by hand.
 */
export function ControlCenterConnectionsScreen(): React.JSX.Element {
	const navigate = useNavigate()
	const query = useQuery(trpc.controlCenterDesk.state.queryOptions())
	const data = query.data
	const systems = data?.systems || []

	return (
		<div className="cc-desk">
			<h4>Control Center connections</h4>
			{query.isLoading && <p>Reading Control Center…</p>}
			{data?.error && <p className="text-danger">{data.error}</p>}
			{data?.hub && (
				<p>
					Address {data.hub.url}, from <strong>{data.hub.label}</strong>. Each wired system uses that same address.
				</p>
			)}
			{data && !data.error && systems.length === 0 && <p>Control Center has no wired systems.</p>}
			{GROUP_ORDER.map((group) => {
				const rows = systems.filter((system) => (system.group || 'other') === group)
				if (!rows.length) return null
				return (
					<section key={group}>
						<h5>{GROUP_LABEL[group]}</h5>
						<table className="table table-sm">
							<thead>
								<tr>
									<th>Name</th>
									<th>Type</th>
									<th>Connection</th>
									<th></th>
								</tr>
							</thead>
							<tbody>
								{rows.map((system) => (
									<tr key={system.id}>
										<td>{system.name}</td>
										<td>{system.type}</td>
										<td>{system.connected ? 'Connected' : 'Not connected'}</td>
										<td>
											{system.connectionId ? (
												<Button
													color="primary"
													size="sm"
													onClick={() =>
														void navigate({
															to: '/connections/$connectionId',
															params: { connectionId: system.connectionId as string },
														})
													}
												>
													Open
												</Button>
											) : (
												<span>Not connected</span>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</section>
				)
			})}
		</div>
	)
}
