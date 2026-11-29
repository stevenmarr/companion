import { createFileRoute } from '@tanstack/react-router'
import { ControlCenterHomeScreen } from '~/ControlCenter/HomeScreen.js'

export const Route = createFileRoute('/_app/home')({
	component: ControlCenterHomeScreen,
})
