# Block icon

Insight uses the Quick Info slot-capture technique. At WAILA title delivery it
puts the item returned by `Block.getItemStack(1, false)` in player inventory
slot 35. The active HUD layout captures `hotbar_items[35].#item_id_aux` using
`hud.hotbar_hud_item_icon` with a `visibility_changed` collection binding.
The value comes from the client. There is no server-side AUX lookup.

The fixed fields following `insight_waila:` are style (40), font (12),
layout (1), render metadata (64), addon name (64), and preferred tool (40).
The preferred-tool field contains a `textures/items/` path padded on the right
with `~`. An all-padding field hides the tool icon. The localized label starts
after those 221 characters. Alternating `slot:a` and `slot:b` makes a fresh control
visible on each capture, even between two blocks. Entity previews still use
`entity:<height class>:<entity id>` in the title. The renderer reads the ID from
the matching raw-text subtitle. The HUD hides the native subtitle for
Insight titles and passes the captured ID directly to the renderer.

A temporary copy is slot-locked for two ticks. An occupied slot is restored
using another inventory slot or a record of a plain stack. Only the marked
copy authorizes recovery. A player who disconnects can recover on rejoin.
If every slot holds a stack with unique data and slot 35 cannot provide the
icon, the text remains available.


The secondary actionbar latches titles beginning with
`ds:insight:actionbar_secondary:`. The next character is the placement
(`b` above the hotbar, `d` below desktop WAILA, `m` below mobile WAILA).
The rendered message follows the placement character. A bare prefix clears it.
The StatsCore activity panel retains
`ds:insight:statscore:` followed by 128 characters for the primary line,
256 for attributes, and the level-up line.
