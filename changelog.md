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
