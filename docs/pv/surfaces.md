# Surfaces in this fork

Control Center publishes actions, variables, and feedbacks. Companion owns the surfaces.

## Stream Deck + XL

A page whose surface is Stream Deck + XL is drawn as the hardware: four rows of nine keys, one touch strip split across the six encoder columns, and six encoders under that strip. Other Stream Deck sizes keep the grid they already had. Clicking a drawn control opens the same button editor as the grid. The page and button data are unchanged. The grid stays under the drawing.

The touch-strip cells use the same live feedback as a button. A transition rate reads back as text such as `WIPE 30f`.

## template pages

The template pages tab, and the left-nav item of the same name, lists one Stream Deck + XL set per wired system. Placing one creates an ordinary Companion page and stamps that system's catalog actions onto it. Encoder actions that have up and down become the six knobs. These are not `cc_deck_key` or `cc_deck_dial` presses.

The Pages tab still belongs to each control surface. Its surface picker lists live surfaces. Reordering writes that surface's `allowed_page_ids` (with `restrict_pages`). It does not reorder the shared page list.

## TourBox Elite

When Control Center reports a connected TourBox (`GET /api/surfaces/tourbox`, state `connected`), it is drawn on the Surfaces page and on template pages. There is no add button. Every control is its own slot. Buttons are press and release. Knob, dial, and scroll are rotate left and rotate right.

A combination is one or more held modifier buttons (side, top, tall, short) plus one target control. The longest held set wins. A modifier does not also fire its own press on release unless **also fire on tap** is set. Shift-click the drawing, or press the controls while Learn is on, to select the combination. Slots are stored with the surface. **Export** on the template pages screen includes them with the home-button map. Companion's own page export still carries the template pages.

Companion runs the assignment by calling the Control Center catalog. Control Center's own TourBox map is not edited and is not suppressed. If a control is assigned in both places, clear it in Control Center so only Companion runs. Unassigned controls keep the show map. Detection and the manual port picker are unchanged.

The combination rules live in `companion/lib/ControlCenter/tourbox-chords.cjs` and in the Control Center module as `src/tourbox-chords.js`.

ATEM Micro Panel keeps the cell layout it already had. This change does not redraw that panel.

## Control Center connections

The left-nav item **Control Center connections** lists every wired system by name and type. Selecting a row opens the connection Companion created for it. One Control Center address is configured on the hub connection. Each system reuses it. If Control Center cannot be reached, the page says so and adds nothing.

## Home

The mark at the top left of the main nav opens Home. Each instance can be mapped to a page. Pressing that button opens the page. The main nav stays visible.
