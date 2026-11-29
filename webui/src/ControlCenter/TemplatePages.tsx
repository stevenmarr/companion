import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '~/Components/Button.js'
import { trpc, useMutationExt } from '~/Resources/TRPC.js'

/** Stream Deck + XL page sets built from Control Center actions. Not page-slot presses. */
export function TemplatePagesScreen(): React.JSX.Element {
	const navigate = useNavigate()
	const query = useQuery(trpc.controlCenterDesk.state.queryOptions())
	const place = useMutationExt(trpc.controlCenterDesk.placeTemplate.mutationOptions())
	const templates = query.data?.templates || []

	return (
		<div className="cc-desk">
			<h4>template pages</h4>
			<p>Stream Deck + XL only. These pages use Control Center actions, not cc_deck_key or cc_deck_dial.</p>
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
		</div>
	)
}
