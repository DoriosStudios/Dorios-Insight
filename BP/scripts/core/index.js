import { exposeInsightApi } from "./publicApi.js";
import { initializeGlobalPlayerInterval } from "./globalPlayerInterval.js";
import { initializeCoreMenu } from "./menu.js";
import { initializeTitleCommands } from "./titleCommands.js";
import { initializeInsightSettingsBridge } from "./settingsBridge.js";
import { initializeHudDebug } from "./hud/debug.js";
import { initializeDepositNotices } from "./hud/depositNotice.js";

import { initializeNamespaceCommands } from "./namespaceCommands.js";
import { initializeIdentifierBridge } from "./identifierBridge.js";

import { initializeRecipeViewer } from "./recipeViewer.js";

exposeInsightApi();
initializeRecipeViewer();
initializeIdentifierBridge();
initializeNamespaceCommands();
initializeInsightSettingsBridge();
initializeGlobalPlayerInterval();
initializeDepositNotices();
initializeCoreMenu();
initializeTitleCommands();

initializeHudDebug();
