import { useQuery } from '@tanstack/react-query'
import { observer } from 'mobx-react-lite'
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Grid } from '~/Components/Grid'
import { LoadingRetryOrError } from '~/Resources/Loading.js'
import { trpc } from '~/Resources/TRPC.js'
import { RootAppStoreContext } from '~/Stores/RootAppStore.js'
import { PresetDefinitionsStore, usePresetsDefinitions } from './PresetDefinitionsStore.js'
import { PresetsConnectionList } from './PresetsConnectionList.js'
import { PresetsSectionsList } from './PresetsSectionsList.js'

interface ConnectionPresetsProps {
	resetToken: string
	/** When set, the list is only these module ids. Control Center presets uses the Control Center module. */
	onlyModuleIds?: string[]
}

export const ConnectionPresets = observer(function ConnectionPresets({
	resetToken,
	onlyModuleIds,
}: ConnectionPresetsProps) {
	const { connections } = useContext(RootAppStoreContext)

	const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null)
	const [group, setGroup] = useState('')
	const clearSelectedConnectionId = useCallback(() => {
		setSelectedConnectionId(null)
	}, [])

	const presetsDefinitionsStore = useMemo(() => new PresetDefinitionsStore(), [])

	const { isReady, loadError, restartSub } = usePresetsDefinitions(presetsDefinitionsStore)
	const desk = useQuery({ ...trpc.controlCenterDesk.state.queryOptions(), enabled: !!onlyModuleIds })

	// Reset selection on resetToken change
	useEffect(() => {
		setSelectedConnectionId(null)
	}, [resetToken])

	useEffect(() => {
		if (!onlyModuleIds || !selectedConnectionId) return
		const system = desk.data?.systems.find((row) => row.connectionId === selectedConnectionId)
		setGroup(system?.group || '')
	}, [onlyModuleIds, selectedConnectionId, desk.data])

	if (!isReady) {
		// Show loading or an error
		return (
			<Grid.Row>
				<LoadingRetryOrError error={loadError} dataReady={false} doRetry={restartSub} design="pulse" />
			</Grid.Row>
		)
	}

	if (selectedConnectionId) {
		const connectionInfo = connections.getInfo(selectedConnectionId)

		const presets = presetsDefinitionsStore.presets.get(selectedConnectionId)

		return (
			<>
				{onlyModuleIds && (
					<label>
						Group{' '}
						<select value={group} onChange={(e) => setGroup(e.target.value)}>
							<option value="">all</option>
							<option value="camera">Cameras</option>
							<option value="high-res switcher">High-res switchers</option>
							<option value="production switcher">Production switchers</option>
							<option value="other">Other</option>
						</select>
					</label>
				)}
				<PresetsSectionsList
					key={selectedConnectionId}
					presets={presets}
					connectionInfo={connectionInfo}
					selectedConnectionId={selectedConnectionId}
					clearSelectedConnectionId={clearSelectedConnectionId}
					sectionFilter={group}
				/>
			</>
		)
	} else {
		return (
			<PresetsConnectionList
				presetsDefinitionsStore={presetsDefinitionsStore}
				setConnectionId={setSelectedConnectionId}
				onlyModuleIds={onlyModuleIds}
			/>
		)
	}
})
