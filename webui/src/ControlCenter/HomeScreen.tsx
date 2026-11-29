import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useContext, useState } from 'react'
import { Button } from '~/Components/Button.js'
import { trpc, useMutationExt } from '~/Resources/TRPC.js'
import { RootAppStoreContext } from '~/Stores/RootAppStore.js'

/** Home, opened from the top-left of the main nav. Each instance can have one page button. */
export function ControlCenterHomeScreen(): React.JSX.Element {
	const { pages } = useContext(RootAppStoreContext)
	const navigate = useNavigate()
	const query = useQuery(trpc.controlCenterDesk.state.queryOptions())
	const setHome = useMutationExt(trpc.controlCenterDesk.homeSet.mutationOptions())
	const [picked, setPicked] = useState<Record<string, number>>({})
	const data = query.data

	return (
		<div className="cc-desk">
			<h4>Home</h4>
			<p>Press a button to open that instance's page. The main navigation stays where it is.</p>
			{data?.error && <p className="text-danger">{data.error}</p>}
			<div className="flex flex-wrap gap-3">
				{(data?.home || []).map((button) => (
					<Button
						key={button.connectionId}
						color="primary"
						onClick={() => void navigate({ to: `/buttons/${button.pageNumber}` })}
					>
						{button.label}
					</Button>
				))}
			</div>
			<h5>Map an instance to a page</h5>
			{(data?.systems || []).map((system) => {
				if (!system.connectionId) return null
				const mapped = (data?.home || []).find((button) => button.connectionId === system.connectionId)
				const current = picked[system.connectionId] || mapped?.pageNumber || 1
				return (
					<div key={system.id} className="flex items-center gap-2 my-2">
						<span>
							{system.name} <small>{system.type}</small>
						</span>
						<select
							value={picked[system.connectionId] || current}
							onChange={(e) => setPicked({ ...picked, [system.connectionId as string]: Number(e.target.value) })}
						>
							{pages.data.map((page, index) => (
								<option key={page.id} value={index + 1}>
									{index + 1}. {page.name || 'Page'}
								</option>
							))}
						</select>
						<Button
							size="sm"
							color="secondary"
							onClick={() =>
								void setHome
									.mutateAsync({
										connectionId: system.connectionId as string,
										pageNumber: picked[system.connectionId as string] || current,
										label: system.name,
									})
									.then(async () => query.refetch())
							}
						>
							Put on home
						</Button>
					</div>
				)
			})}
		</div>
	)
}
