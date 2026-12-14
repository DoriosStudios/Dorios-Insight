import { CustomForm, ObservableString, ObservableBoolean, ObservableUIRawMessage } from "@minecraft/server-ui";
import { searchSettings } from "./settingsSearch.js";
const tr = key => ({ translate: "ui.dorios.insight.core." + key });
const RESULT_LIMIT = 20;

export async function showSettingsSearch(player, initialQuery = "") {
  const query = new ObservableString(initialQuery, { clientWritable: true });
  const status = new ObservableUIRawMessage(tr("search.hint"));
  const rows = Array.from({ length: RESULT_LIMIT }, () => ({
    label: new ObservableUIRawMessage({ text: "" }),
    visible: new ObservableBoolean(false), entry: undefined,
  }));
  let selection;
  let closing = false;
  const form = new CustomForm(player, tr("search.title"))
    .textField(tr("search.query"), query, { description: tr("search.hint") })
    .label(status);
  const choose = entry => {
    if (closing || !entry) return;
    selection = entry;
    closing = true;
    form.close();
  };
  for (const row of rows) form.button(row.label, () => choose(row.entry), { visible: row.visible });
  form.button(tr("back"), () => choose({ route: "back" })).closeButton();
  const refresh = value => {
    if (closing) return;
    const results = searchSettings(value, RESULT_LIMIT);
    status.setData(tr(!value.trim() ? "search.hint" : results.length ? "search.results" : "search.empty"));
    rows.forEach((row, index) => {
      const entry = results[index];
      row.entry = entry;
      if (entry) row.label.setData({ rawtext: [tr(entry.key), { text: "\n" }, tr(entry.sectionLabel)] });
      row.visible.setData(Boolean(entry));
    });
  };
  const listener = query.subscribe(refresh);
  try {
    refresh(initialQuery);
    await form.show();
    return selection ? { ...selection, query: query.getData() } : undefined;
  } finally {
    closing = true;
    query.unsubscribe(listener);
  }
}
