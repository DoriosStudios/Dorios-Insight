import { exposeInsightApi } from "./publicApi.js";
import { initializeGlobalPlayerInterval } from "./globalPlayerInterval.js";
import { initializeCoreMenu } from "./menu.js";
import { initializeTitleCommands } from "./titleCommands.js";
import { initializeInsightSettingsBridge } from "./settingsBridge.js";
import { initializeDepositNotices } from "./hud/depositNotice.js";

exposeInsightApi();
initializeInsightSettingsBridge();
initializeGlobalPlayerInterval();
initializeDepositNotices();
initializeCoreMenu();
initializeTitleCommands();
