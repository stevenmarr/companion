import { observer } from 'mobx-react-lite'
import { useContext } from 'react'
import type { ControlLocation } from '@companion-app/shared/Model/Common.js'
import { useButtonImageForControlId } from '~/Hooks/useButtonImageForControlId.js'
import { RootAppStoreContext } from '~/Stores/RootAppStore.js'
import './hardware.css'

const ENCODER_COLUMNS = [0, 2, 3, 5, 6, 8]

interface OpenProps {
	pageNumber: number
	onOpen: (location: ControlLocation) => void
}

const Drawn = observer(function Drawn({
	pageNumber,
	row,
	column,
	className,
	onOpen,
	gridColumn,
}: OpenProps & { row: number; column: number; className: string; gridColumn?: number }) {
	const { pages } = useContext(RootAppStoreContext)
	const controlId = pages.getControlIdAtLocation({ pageNumber, row, column }) || ''
	const image = useButtonImageForControlId(controlId, !controlId)
	return (
		<button
			type="button"
			className={className}
			style={{
				...(gridColumn ? { gridColumn } : {}),
				...(image ? { backgroundImage: `url(${image})` } : {}),
			}}
			onClick={() => onOpen({ pageNumber, row, column })}
		/>
	)
})

/** Stream Deck + XL as the hardware: 4×9 keys, one touch strip, six encoders. Other models stay on the grid. */
export const StreamDeckPlusXlView = observer(function StreamDeckPlusXlView({ pageNumber, onOpen }: OpenProps) {
	return (
		<div className="hw-plusxl" aria-label="Stream Deck + XL">
			{Array.from({ length: 4 }, (_, row) =>
				Array.from({ length: 9 }, (_, column) => (
					<Drawn
						key={`${row}-${column}`}
						pageNumber={pageNumber}
						row={row}
						column={column}
						className="hw-key"
						onOpen={onOpen}
					/>
				))
			)}
			<div className="hw-strip">
				{ENCODER_COLUMNS.map((column) => (
					<Drawn
						key={`strip-${column}`}
						pageNumber={pageNumber}
						row={4}
						column={column}
						className="hw-seg"
						gridColumn={column + 1}
						onOpen={onOpen}
					/>
				))}
			</div>
			<div className="hw-encoders">
				{ENCODER_COLUMNS.map((column) => (
					<Drawn
						key={`enc-${column}`}
						pageNumber={pageNumber}
						row={5}
						column={column}
						className="hw-enc"
						gridColumn={column + 1}
						onOpen={onOpen}
					/>
				))}
			</div>
		</div>
	)
})
