function connectElgatoStreamDeckSocket(port, uuid, registerEvent, info, actionInfo) {
  const { action, payload } = JSON.parse(actionInfo);
  const settings = payload.settings || {};
  const italian = JSON.parse(info).application?.language?.startsWith("it");
  const tr = (en, it) => italian ? it : en;
  document.documentElement.lang = tr("en", "it");
  const byId = id => document.getElementById(id);
  const fields = document.querySelector("fieldset");
  const symbol = byId("symbol");
  const provider = byId("provider");
  const key = byId("apikey");
  const save = byId("save");
  const forget = byId("forget");
  const status = byId("status");
  const preview = byId("preview");
  const views = document.querySelectorAll("#views button");
  let hasKey = false;
  let timer;
  let savedSymbol = symbol.value = settings.symbol || "";
  provider.value = settings.provider ?? (settings.symbol || settings.apiKey || settings.apikey ? "finnhub" : "yahoo");
  symbol.labels[0].textContent = tr("Symbol", "Simbolo");
  key.labels[0].textContent = tr("API key", "Chiave API");
  byId("view-label").textContent = tr("View", "Vista");
  views[0].textContent = tr("Price", "Prezzo");
  views[1].textContent = tr("1D", "1G");
  views[3].textContent = tr("1Y", "1A");
  save.textContent = tr("Save key", "Salva");
  forget.textContent = tr("Forget key", "Rimuovi");

  function display() {
    const yahoo = provider.value === "yahoo";
    key.hidden = key.labels[0].hidden = byId("controls").hidden = yahoo;
    key.placeholder = hasKey ? tr("Key saved · enter to replace", "Salvata · inserisci per sostituire")
      : tr("Enter Finnhub key", "Inserisci la chiave Finnhub");
    save.disabled = !key.value.trim();
    forget.disabled = !hasKey;
    byId("help").textContent = yahoo
      ? tr("No API key needed. Try AAPL, BTC-USD or EURUSD=X.", "Senza chiave API. Prova AAPL, BTC-USD o EURUSD=X.")
      : tr("Charts need Premium. Key changes apply to all buttons sharing it.",
        "Grafici solo con Premium. Le modifiche alla chiave valgono per tutti i tasti che la usano.");
  }
  function selectView(view) {
    for (const button of views) button.setAttribute("aria-pressed", String(Number(button.value) === view));
  }
  const notices = {
    "SAVE ERROR": tr("Could not save. Try again.", "Salvataggio fallito. Riprova."),
    "API KEY": tr("Check your key.", "Verifica la chiave API."),
    "NO DATA": tr("Check the symbol and provider.", "Verifica simbolo e provider."),
    "NO CHART": tr("No chart. Showing daily change.", "Grafico assente. Variazione giornaliera."),
    ACCESS: tr("Check plan access.", "Controlla i permessi del piano."),
    LIMIT: tr("Request limit reached.", "Limite di richieste raggiunto."),
    OFFLINE: tr("Provider unreachable.", "Provider non raggiungibile.")
  };

  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  socket.onopen = () => {
    socket.send(JSON.stringify({ event: registerEvent, uuid }));
    fields.disabled = false;
  };
  socket.onclose = () => {
    fields.disabled = true;
    key.value = "";
    status.textContent = tr("Disconnected. Select again.", "Disconnesso. Riseleziona il tasto.");
  };
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.event !== "sendToPropertyInspector" || !message.payload) return;
    const update = message.payload;
    if (typeof update.hasKey === "boolean") hasKey = update.hasKey;
    if (update.view) selectView(update.view);
    display();
    if (update.image !== undefined) {
      preview.hidden = !update.image;
      if (update.image) preview.src = update.image;
      byId("timestamp").textContent = update.timestamp
        ? tr("Quote · ", "Prezzo · ") + new Date(update.timestamp * 1000).toLocaleString(
          document.documentElement.lang, { dateStyle: "short", timeStyle: "short" })
        : "";
    }
    status.textContent = update.notice === "ACCESS" && update.timestamp
      ? tr("Chart restricted. Daily change shown.", "Grafico riservato. Variazione giornaliera.")
      : notices[update.notice] || "";
  };

  // Send only edited fields. The plugin owns title and credential references.
  function send(patch) {
    if (socket.readyState !== WebSocket.OPEN) return;
    status.textContent = tr("Updating…", "Aggiornamento…");
    preview.hidden = true;
    byId("timestamp").textContent = "";
    socket.send(JSON.stringify({ event: "sendToPlugin", action, context: uuid, payload: patch }));
  }
  function flushSymbol() {
    clearTimeout(timer);
    const value = symbol.value.trim().toUpperCase();
    if (value !== savedSymbol) {
      send({ symbol: value });
      savedSymbol = value;
    }
  }
  symbol.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(flushSymbol, 400);
  };
  symbol.onchange = flushSymbol;
  window.addEventListener("pagehide", flushSymbol);
  provider.onchange = () => {
    key.value = "";
    send({ provider: provider.value });
    display();
  };
  for (const button of views) {
    button.onclick = () => {
      const view = Number(button.value);
      selectView(view);
      send({ view });
    };
  }
  key.oninput = () => { save.disabled = !key.value.trim(); };
  key.onkeydown = (event) => {
    if (event.key === "Enter") save.click();
  };
  save.onclick = () => {
    if (key.value.trim()) send({ apiKey: key.value.trim() });
    key.value = "";
    display();
  };
  forget.onclick = () => {
    key.value = "";
    send({ apiKey: "" });
    display();
  };
  selectView(settings.view || 1);
  display();
}
