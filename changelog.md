This update makes block inspection more useful while gathering resources, growing crops, and checking storage. It also adds layout recovery and improves WAILA rendering.

## UI/UX

- **WAILA**
    - Added an indicator beside the recommended tool to show whether the held tool meets the block's collection requirements. Yellow confirmation marks supported hand collection when a different tool is recommended; uncertain cases use a caution icon.
    - Added a hand icon for blocks without an identified preferred tool.
    - Added growth percentages and harvest-ready hints for supported vanilla crops.
    - Added readable information for honey, composting, cauldron contents and fill level, repeater delay, and comparator mode.
    - Added lighting and power states for campfires, candles, copper bulbs, furnaces, redstone lamps, hoppers, levers, and buttons.
    - Added redstone signal strength, farmland moisture, bookshelf occupancy, remaining cake slices, respawn anchor charges, and snow layer counts.
    - Cauldron contents reuse vanilla translations and show water and potions as alternatives when the block state cannot distinguish them.
    - Container previews combine stackable items and show up to three distinct groups, with a count of additional groups.
    - Block previews scale with the selected font size and respond slightly to the amount of text, within bounded size ranges.
- **HUD profiles**
    - Added an action to undo the last layout application, including settings that were not saved to a profile.
    - Profiles remain identified as active after manual edits and display a modified status. A separate action reapplies the saved profile.
    - Shortened menu actions, restored default text colors, and marked active presets in dark green.
- Added localized settings for held-tool compatibility, crop growth, and readable block states.

## BUG FIXES

- Fixed internal WAILA messages appearing as oversized text in the center of the screen.
- Fixed saved profiles appearing inactive after settings were normalized or manually adjusted.

## TECHNICAL CHANGES

- Added a package compilation workflow with development and minified build options.

Contributors: @Kauziin

---

# Dorios' Insight v1.2.5

This update expands HUD customization, adds biome notifications and saved HUD profiles, and gives WAILA more controls for block previews and entity details.

## HIGHLIGHTS

- Added optional biome and dimension notifications.
- Added three named HUD profile slots for saving and switching layouts.
- Added configurable progress bars that can show up to three resources together.
- Added a WAILA setting that keeps a captured block icon steady while targeting the same item.

## UI/UX

- **HUD settings**
    - Reorganized settings into dedicated menus for HUD elements, WAILA layout, player HUD style, entity details, and progress bars.
    - Added options for extra armor rows, stacked armor cards, armor tier icons, stacked player hearts, and saturation as a number or overlay.
    - Added XP and Locator Bar layout options, and icon or plain styles for custom progress bars.
    - Adjusted spacing for held-item names and bottom actionbar messages around the armor display.
    - Placed integration options after standard Insight options in the **Block Settings**, **Entity Settings**, and **Bars** menus.
- **WAILA**
    - Added **Lock Block Render Slot** in **Main Settings** to keep the current block icon steady. Looking at another block item still updates the icon.
    - Expanded display options for target hearts, armor, souls, effects, and attributes. Target hearts support compact and extra-row layouts, and target armor also supports tier icons.
    - Made the preferred tool icon and machine energy information enabled by default.
- Added the `/utilitycraft:titles` command for titles, subtitles, actionbar messages, and display timing.

## TECHNICAL CHANGES

- Reduced repeated inventory updates for unchanged block previews and improved recovery of temporary preview items.

## THIRD-PARTY / INTEGRATION

- The **Bars** menu can combine XP with supported Mana, Souls, and Foreboding Insanity displays when those resources are available.
- Added ScriptEvents for discovering Insight capabilities and suggesting a player's initial progress bar layout.
- Added an `insight:title` ScriptEvent and a public title API for displaying structured titles without interruption from Insight HUD updates.
- Added a deposit notification integration that can display up to five recent item deposits with counts and available item icons.

Contributors: @Kauziin

---

# Dorios' Insight v1.2.4

- Added eight positions for the WAILA panel, including all four screen corners.
- Added an optional preview of up to three item stacks. Enable Container Preview, then sneak while looking at a supported container.
- Added status and warning messages for supported machines.
- Added taming hints and owner names for tameable mobs where available. Sneak while looking at a mount to see available details such as movement speed, equipment, and power-jump capability.
- Added a preferred tool icon that can show the required mining tier. The text display is still available.
- The secondary actionbar can now appear below the WAILA panel or above the hotbar.
- Changed the default inspection refresh interval from 4 to 6 ticks to reduce how often the addon checks targets.
- Renamed the settings book to Dorios' Insight Settings.
- Fixed the tamed-heart display so it follows the mob's actual taming state.
- Restored the missing icons for Absorption, Oozing, and Regeneration.
