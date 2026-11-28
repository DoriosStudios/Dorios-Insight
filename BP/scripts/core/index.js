import { exposeInsightApi } from "./publicApi.js";
import { initializeGlobalPlayerInterval } from "./globalPlayerInterval.js";
import { initializeCoreMenu } from "./menu.js";

exposeInsightApi();
initializeGlobalPlayerInterval();
initializeCoreMenu();
