import { createFileRoute } from '@tanstack/react-router'
import { ControlCenterConnectionsScreen } from '~/ControlCenter/ConnectionsScreen.js'

export const Route = createFileRoute('/_app/control-center-connections')({
	component: ControlCenterConnectionsScreen,
})
