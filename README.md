# Dorios-Insight
A Minecraft Bedrock addon that shows a lot of configurable info of what are you looking at.


## What's planned

### Main Objetive: Improve the insight menu and command.
- [x] Split `/insight` to `insightmenu`, `insightactivate`, etc.
- [x] Clarify the menu buttons, categories and names.
  - [x] Added dedicated settings screens for **Conditions** and **System Settings**.

### Command aliases currently available
- `/utilitycraft:insightmenu` — open the menu
- `/utilitycraft:insightmode <essential|detailed|debug>` — set global mode
- `/utilitycraft:insightactivate <on|off|toggle>` — local toggle
- `/utilitycraft:insightglobal <on|off|toggle|status>` — global toggle/status
- `/utilitycraft:insightnamespace <add|set> <namespace> <displayName>` — namespace alias

### Titles and subtitles

Use `/titles` in chat or `/utilitycraft:titles` in a function or command block with cheats enabled. A player name or a selector can be the target. Quote messages that contain spaces. Set the subtitle and times before issuing `title` to show both lines together.

```mcfunction
/utilitycraft:titles @s times "10" 80 20
/utilitycraft:titles @s subtitle "The Soul Peaks"
/utilitycraft:titles @s title "Chapter 1"
/utilitycraft:titles @a actionbar "The gate is open"
/utilitycraft:titles @s clear
/utilitycraft:titles @s reset
```

`clear` dismisses the current title. `reset` clears the stored subtitle and restores the default timings for the next title. Times are in ticks. Quote the first number because the command shares that argument with title text. The defaults are 10 ticks to fade in, 70 to stay visible, and 20 to fade out.

Use the `insight:title` script event when you need structured messages with translation keys or text components.

```mcfunction
/scriptevent insight:title {"title":"Chapter 1","subtitle":"The End","fadeInDuration":10,"stayDuration":80,"fadeOutDuration":20}
/scriptevent insight:title {"subtitle":"The Soul Peaks"}
/scriptevent insight:title {"clear":true}
```

Plain text and Bedrock raw messages are supported. For command blocks or functions, run the event as each recipient with `/execute as <targets> run scriptevent insight:title <json>`. Scripts in another behavior pack can call `system.sendScriptEvent("insight:title", JSON.stringify({ playerId: player.id, title, subtitle }))`. Scripts with access to the same Insight API can use `DoriosAPI.insight.title.show(player, title, options)`, `updateSubtitle(player, subtitle)`, or `clear(player)`.

The Insight command and script event protect titles for their full duration. Direct `/title`, `/titleraw`, and calls to `ScreenDisplay.setTitle` share the native channel used by the HUD and can be interrupted by its next update.

### Biome notifications

The HUD shows the biome and dimension at the start of a session and after crossing into a new area. Toggle Biome Notification under HUD Elements.

The notice shares the title transport with WAILA. Its wire format is `insight_biome:<opacity><biome name>` with a single opacity digit from 1 to 6. The paired subtitle contains the dimension name. `insight_biome:0` clears the notice. Native title controls filter out this prefix.

### Optional pack integration

For general discovery, subscribe to `insight:integration_ready_v1`, then send `insight:integration_discover_v1` with an empty JSON object after `worldLoad`. Insight replies with `{"version":1,"capabilities":{"soulHudClaim":1,"settingsDefaults":["progressBarContent"]}}`.

To offer an initial preference to one player, send `insight:settings_suggest_defaults_v1` with `{ playerId, defaults: { progressBarContent: "xp_souls" } }`. Insight applies supported defaults only if neither the player nor the world has saved Insight settings. It stores the result through its normal settings system, so later suggestions preserve the player's choice. Scripts sharing the same JavaScript context can call `DoriosAPI.insight.settings.suggestDefaults(player, defaults)`.

#### Alylica's Dungeons

Insight uses XP + Souls as the initial layout when it finds the registered Dungeons item `dungeons:bottle_of_souls`. Saved personal and world settings take precedence. The soul bar reads the existing `soulGauge` scoreboard once it becomes available.

The Dungeons HUD remains independent and may be visible alongside Insight's. The optional `insight:soul_hud_v1` claim remains available to existing adapters.

### Secondary Objectives:
#### V1.2+
- [ ] Move main system to UI Queue for a better style of display, as well as compatibility with vanilla title and actionbar.
- [ ] Improve Insight to have more features other the "Seeing What the Player Us Looking At", like inventory display and modifiers, HUD modifications with more icons and configs and etc.
- [ ] Make the position of the Insight's message configurable. *(Currently impossible. Needs manifest V3.)*
- [ ] Fix Custom Field Injector.

#### V1.1
- [x] Add the mob's name below the nickname (given by a nametag)
  - Should be configurable. Recommended options: 
    - **Nickname First** *(Default)*, 
    - **Mob Name First**, 
    - **Nickname After Mob Name**, 
    - **Mob Name After Nickname**, 
    - **Nickname Only**, 
    - **Mob Name Only**.
- [x] Add different methods of displaying names.
  - Recommended options: 
    - **Translation Keys** *(Default)*, 
    - **Translate Id to Text**.
- [x] Add Villager Professions fields
  - Should be configurable. Recommended options: 
    - **After Name**, 
    - **Below Name** *(Default)*, 
    - **Hidden**.
- [x] Add a compatibility module for custom states and their definitions
- [x] Add more styles of display for every "icon-based" field.
  - Should be configurable. Recommended options:
    - **Icons (Emojis)** *(Default)*,
    - **Text Type 1 ( Health: x/y )**,
    - **Text Type 2 ( Health: x% )**,
    - **Hybrid Type 1 ( ❤️ x/y )**,
    - **Hybrid Type 2 ( ❤️ x% )**,
    - *feel free to suggest more.*
- [x] Add "tool tier" indicator. *(if it needs to be iron or diamond tier, for example.)*
  - Can be configurable. Recommended options:
    - **Boolean Indicator (Yes/No)** *(Default)*,
    - **Tier Indicator (Color)**,
    - **Tier Indicator (Ore)**
    - **Text Indicator ("Diamond")**
- [ ] Add a "Row × Column" setting for tags, states and components *(partially implemented)*
  - [x] States, tags and entity families now support configurable columns.
  - [ ] Component menu grid layout still pending.
- [ ] Finish the compatibility with UtilityCraft, Atelier and similar. *(For custom fields, such as Energy, Fluid or Next Variant)*
- [ ] Rename pretty much every vanilla state, permutation, trait and component to better match an user friendly usage *(partially implemented)*
  - [x] Added alias layer with common user-friendly names.
  - [ ] Full vanilla coverage still pending.
- [x] Add missing icons for effects *(Health Boost, Regeneration, Fatal Poison...)*
- [x] Expand customization of Style.
  - Additionally but not confirmed: Add a custom type of display with params for advanced users.
- [x] Fix entity translation (method of display).
