import { useSubscription } from '@trpc/tanstack-react-query'
import { observer } from 'mobx-react-lite'
import { useContext, useEffect, useState } from 'react'
import type { SurfaceGroupConfig } from '@companion-app/shared/Model/Surfaces.js'
import { Button } from '~/Components/Button.js'
import { trpc, useMutationExt } from '~/Resources/TRPC.js'
import { RootAppStoreContext } from '~/Stores/RootAppStore.js'

/** Pick a live surface and reorder the pages that surface steps through. */
export const SurfacePageOrder = observer(function SurfacePageOrder(): React.JSX.Element {
	const { surfaces, pages } = useContext(RootAppStoreContext)
	const devices = Array.from(surfaces.store.values()).filter((device) =>
		device.surfaces.some((surface) => surface.isConnected)
	)
	const [groupId, setGroupId] = useState<string>('')
	const [order, setOrder] = useState<string[]>([])
	const [config, setConfig] = useState<SurfaceGroupConfig | null>(null)
	const save = useMutationExt(trpc.surfaces.groupSetConfigKey.mutationOptions())

	useSubscription(
		trpc.surfaces.watchGroupConfig.subscriptionOptions(
			{ groupId: groupId || 'none' },
			{
				enabled: !!groupId,
				onData: (data) => setConfig(data),
			}
		)
	)

	useEffect(() => {
		const ids = pages.data.map((page) => page.id)
		const allowed = config?.restrict_pages ? config.allowed_page_ids || [] : []
		const next = allowed.length ? [...allowed, ...ids.filter((id) => !allowed.includes(id))] : ids
		setOrder(next.filter((id) => ids.includes(id)))
	}, [config, pages.data, groupId])

	const move = (index: number, dir: -1 | 1) => {
		const next = order.slice()
		const to = index + dir
		if (to < 0 || to >= next.length) return
		const [row] = next.splice(index, 1)
		next.splice(to, 0, row)
		setOrder(next)
		if (!groupId) return
		void save
			.mutateAsync({ groupId, key: 'restrict_pages', value: true })
			.then(async () => save.mutateAsync({ groupId, key: 'allowed_page_ids', value: next }))
	}

	return (
		<div className="mt-3">
			<h5>Surface page order</h5>
			<p>Choose a live surface. Reordering updates the pages that surface steps through.</p>
			{devices.length === 0 && <p>No live control surface.</p>}
			<select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
				<option value="">Surface</option>
				{devices.map((device) => (
					<option key={device.id} value={device.id}>
						{device.displayName}
						{device.surfaces.some((surface) => surface.isConnected) ? '' : ' (offline)'}
					</option>
				))}
			</select>
			{groupId && (
				<ol>
					{order.map((id, index) => {
						const page = pages.data.find((row) => row.id === id)
						const pageNumber = pages.data.findIndex((row) => row.id === id) + 1
						return (
							<li key={id}>
								{pageNumber}. {page?.name || 'Page'}{' '}
								<Button size="sm" color="light" onClick={() => move(index, -1)}>
									Up
								</Button>
								<Button size="sm" color="light" onClick={() => move(index, 1)}>
									Down
								</Button>
							</li>
						)
					})}
				</ol>
			)}
		</div>
	)
})
