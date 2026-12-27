function connectElgatoStreamDeckSocket(port, uuid, registerEvent, info, actionInfo) {
  const { action, payload } = JSON.parse(actionInfo);
  const it = JSON.parse(info).application?.language?.startsWith("it");
  const tr = (en, italian) => it ? italian : en;
  document.documentElement.lang = tr("en", "it");
  const fields = document.querySelector("fieldset");
  const indicator = document.getElementById("indicator");
  const pinned = document.getElementById("pinned");
  const preview = document.getElementById("preview");
  const status = document.getElementById("status");
  indicator.labels[0].textContent = tr("Indicator", "Indicatore");
  pinned.labels[0].textContent = tr("Pin view", "Fissa vista");

  // Positions mirror the persistent view numbers in radarViews.
  const views = [
    ["RISK", tr("ON or OFF requires agreement between SPY, sectors and stocks vs gold. EW compares equal weight with SPY over 20 sessions.", "ON e OFF richiedono concordanza tra SPY, settori e azioni/oro. EW confronta RSP e SPY a 20 sedute.")],
    ["CYC / DEF", tr("Cyclicals (XLY, XLI, XLF) vs defensives (XLP, XLU, XLV).", "Ciclici (XLY, XLI, XLF) rispetto ai difensivi (XLP, XLU, XLV).")],
    ["SPY / GLD", tr("US equities vs gold.", "Azioni USA rispetto all’oro.")],
    ["XLY / XLP", tr("Consumer discretionary vs staples.", "Consumi discrezionali rispetto ai beni di prima necessità.")],
    ["RSP / SPY", tr("Equal weight vs cap weight in the S&P 500.", "S&P 500 a pesi uguali rispetto alla versione ponderata per capitalizzazione.")],
    ["SPY", tr("US equity benchmark.", "Andamento dell’ETF sull’S&P 500.")],
    ["VIX / VIX3M", tr("Above 1, 30-day implied volatility exceeds 3-month volatility. Red means a rising ratio.", "Sopra 1 la volatilità implicita a 30 giorni supera quella a 3 mesi. Rosso se il rapporto aumenta.")],
    ["HY OAS", tr("US high yield spread in basis points. Red means widening. Changes use 5 and 20 published weekdays.", "Spread high yield USA in punti base. Rosso se si allarga. Variazioni a 5 e 20 osservazioni feriali.")],
    ["IWM / SPY", tr("Russell 2000 small caps vs the S&P 500.", "Small cap del Russell 2000 rispetto all’S&P 500.")],
    ["QQQ / SPY", tr("Nasdaq-100 vs the S&P 500.", "Nasdaq-100 rispetto all’S&P 500.")],
    ["Cu / Au", tr("Copper vs gold futures. Contract rolls can affect this ratio.", "Future sul rame rispetto all’oro. Il cambio di contratto può influire sul rapporto.")],
    ["HYG / IEF", tr("High yield bond ETF vs 7–10 year US Treasuries. Interest rates also affect the ratio.", "ETF high yield rispetto ai Treasury USA a 7–10 anni. Il rapporto risente anche dei tassi.")]
  ];
  views.forEach(([title], i) => indicator.add(new Option(title, String(i))));

  function display({ view, pinned: fixed, image }) {
    indicator.selectedIndex = views[view] ? view : 0;
    pinned.checked = fixed === true;
    document.getElementById("description").textContent = views[indicator.selectedIndex][1];
    document.getElementById("source").textContent = indicator.selectedIndex === 7
      ? "ICE Data Indices · FRED · BAMLH0A0HYM2"
      : tr("Yahoo Finance · 5 and 20 sessions", "Yahoo Finance · 5 e 20 sedute");
    preview.hidden = !image;
    if (image) preview.src = image;
    status.textContent = image ? "" : tr("Updating…", "Aggiornamento…");
  }
  display(payload.settings || {});
  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  socket.onopen = () => {
    socket.send(JSON.stringify({ event: registerEvent, uuid }));
    fields.disabled = false;
  };
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.event === "sendToPropertyInspector" && message.payload) display(message.payload);
  };
  socket.onclose = () => {
    fields.disabled = true;
    status.textContent = tr("Disconnected. Select again.", "Disconnesso. Riseleziona il tasto.");
  };
  function send(patch) {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({event: "sendToPlugin", action, context: uuid, payload: patch}));
  }
  indicator.onchange = () => send({ view: indicator.selectedIndex });
  pinned.onchange = () => send({ pinned: pinned.checked });
}
