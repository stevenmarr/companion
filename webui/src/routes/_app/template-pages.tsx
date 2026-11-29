import { createFileRoute } from '@tanstack/react-router'
import { TemplatePagesScreen } from '~/ControlCenter/TemplatePages.js'

export const Route = createFileRoute('/_app/template-pages')({
	component: TemplatePagesScreen,
})
