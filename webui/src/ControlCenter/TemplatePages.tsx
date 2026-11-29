import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useContext } from 'react'
import { StreamDeckPlusXlView } from '~/Buttons/Hardware/StreamDeckPlusXl.js'
import { Button } from '~/Components/Button.js'
import { TourBoxPanel } from '~/ControlCenter/TourBoxPanel.js'
import { trpc, useMutationExt } from '~/Resources/TRPC.js'
import { RootAppStoreContext } from '~/Stores/RootAppStore.js'

/** Stream Deck + XL page sets built from Control Center actions. Not page-slot presses. */
export function TemplatePagesScreen(): React.JSX.Element {
	const { pages } = useContext(RootAppStoreContext)
	const navigate = useNavigate()
	const query = useQuery(trpc.controlCenterDesk.state.queryOptions())
	const bundle = useQuery(trpc.controlCenterDesk.exportBundle.queryOptions())
	const place = useMutationExt(trpc.controlCenterDesk.placeTemplate.mutationOptions())
	const templates = query.data?.templates || []

	return (
		<div className="cc-desk">
			<h4>template pages</h4>
			<p>Stream Deck + XL only. These pages use Control Center actions, not cc_deck_key or cc_deck_dial.</p>
			<Button
				size="sm"
				color="secondary"
				onClick={() => {
					const blob = new Blob([JSON.stringify(bundle.data || {}, null, 2)], { type: 'application/json' })
					const url = URL.createObjectURL(blob)
					const link = document.createElement('a')
					link.href = url
					link.download = 'control-center-template-pages.json'
					link.click()
					URL.revokeObjectURL(url)
				}}
			>
				Export assignments
			</Button>
			{query.isLoading && <p>Reading Control Center…</p>}
			{query.data?.error && <p className="text-danger">{query.data.error}</p>}
			{query.data && !query.data.error && templates.length === 0 && <p>Control Center has no pages with buttons.</p>}
			<ul>
				{templates.map((template) => (
					<li key={template.id}>
						<strong>{template.name}</strong> <small>{template.groupLabel}</small> — {template.buttonCount}{' '}
						{template.buttonCount === 1 ? 'button' : 'buttons'}
						<Button
							color="primary"
							size="sm"
							onClick={() =>
								void place.mutateAsync({ systemId: template.id }).then((created) => {
									void navigate({ to: `/buttons/${created.pageNumber}` })
								})
							}
						>
							Place
						</Button>
					</li>
				))}
			</ul>
			{pages.data.flatMap((page, index) => (page.surfaceLayout === 'streamdeck-plus-xl' ? [index + 1] : []))[0] && (
				<StreamDeckPlusXlView
					pageNumber={pages.data.findIndex((page) => page.surfaceLayout === 'streamdeck-plus-xl') + 1}
					onOpen={(location) => void navigate({ to: `/buttons/${location.pageNumber}` })}
				/>
			)}
			<TourBoxPanel />
		</div>
	)
}
