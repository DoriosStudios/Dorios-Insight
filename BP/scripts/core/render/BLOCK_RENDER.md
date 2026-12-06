# Block icon

Insight uses the Quick Info slot-capture technique. At WAILA title delivery it
puts the item returned by `Block.getItemStack(1, false)` in player inventory
slot 35. The active HUD layout captures `hotbar_items[35].#item_id_aux` using
`hud.hotbar_hud_item_icon` with a `visibility_changed` collection binding.
The value comes from the client. There is no server-side AUX lookup.

The fixed fields following `insight_waila:` are layout (`d` or `m`),
position (`0` through `7`), style (40), font (12), render metadata (64),
addon name (64), and preferred tool (40).
The preferred-tool field contains a `textures/items/` path padded on the right
with `~`. An all-padding field hides the tool icon. The localized label starts
after those 222 characters. Alternating `slot:a` and `slot:b` makes a fresh control
visible on each capture, even between two blocks. Entity previews still use
`entity:<height class>:<entity id>` in the title. The renderer reads the ID from
the matching raw-text subtitle. The HUD hides the native subtitle for
Insight titles and passes the captured ID directly to the renderer.

Insight updates the text independently and reuses the captured icon while
different blocks or states resolve to the same item. A different item can be
captured after at least eight ticks have passed since the last attempt.
While waiting, WAILA shows the new target's text on its own.
For a successful capture of the same item, WAILA refreshes after 200 ticks
once the view direction has changed by about a degree, or after 600 ticks
with a steady view. Failed captures still retry after 200 ticks.
The player setting to lock the render slot skips timed refreshes after a
successful capture. Changing the target item still captures its icon.
UtilityCraft skips the marked preview when refilling a stack.

A temporary copy is slot-locked for two ticks. Insight searches for an empty
backpack slot from the top row down, excluding the hotbar. With a full
backpack, it can temporarily record a plain stack and restore it later.
Only the marked copy authorizes recovery. A player who disconnects can recover
on rejoin. If slot 35 cannot provide the icon and the backpack has neither
an empty slot nor a plain stack, the text remains available.


The secondary actionbar latches titles beginning with
`ds:insight:actionbar_secondary:`. The next character is the placement
(`b` above the hotbar, `d` below desktop WAILA, `m` below mobile WAILA).
The rendered message follows the placement character. A bare prefix clears it.
The StatsCore activity panel retains
`ds:insight:statscore:` followed by 128 characters for the primary line,
256 for attributes, and the level-up line.

The deposit list under custom effects latches
`ds:insight:deposit:v1:<slot>:<head><rows><phase>|×<amount> <localized name>`.
The slot and head are single digits from 0 to 4. The five-character row mask
has one letter from `ABCDE` for each visible position and `-` for unused rows.
Slot `x` carries a layout update without inserting a row. Phase `a` or `b`
selects that row's latest slot 35 capture. Phase `n` displays text alone.
Rows render in order from head, wrapping at slot 4. Deposit previews use the
same inventory slot and backpack search order as WAILA.
