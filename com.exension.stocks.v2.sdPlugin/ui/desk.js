function connectElgatoStreamDeckSocket(port, uuid, registerEvent, info, actionInfo) {
  const { action } = JSON.parse(actionInfo);
  const it = JSON.parse(info).application?.language?.startsWith("it");
  const tr = (en, italian) => (it ? italian : en);
  const $ = (id) => document.getElementById(id);
  const fields = document.querySelector("fieldset");
  document.documentElement.lang = tr("en", "it");
  $("theme").title = tr("Applies to Desk, Radar, Wall and Stocks", "Vale per Desk, Radar, Wall e Stocks");
  const section = $("section");
  const labels = {
    preview: tr("Preview", "Anteprima"),
    watch: "Watchlist",
    limits: tr("Alerts", "Avvisi"),
    positions: tr("Portfolio", "Portafoglio"),
    flows: tr("ETF import", "Importa ETF")
  };
  const hints = {
    Home: tr(
      "Tap a preview to open a view. Scores are descriptive, 0 to 100.",
      "Tocca un tasto per aprire la vista. Punteggi descrittivi da 0 a 100."
    ),
    Macro: tr(
      "Tap for 1, 5 or 20 sessions. Lines cover up to 21 closes.",
      "Tocca per 1, 5 o 20 sedute. Linee fino a 21 chiusure."
    ),
    Rotation: tr(
      "Tap Ratio for acceleration. Tap a sector for candles.",
      "Ratio alterna forza e accelerazione. Tocca un settore per le candele."
    ),
    Charts: tr(
      "Tap candles to resize. Bars include daily volume when available.",
      "Tocca le candele per ridimensionare. Volumi se disponibili."
    ),
    Portfolio: tr(
      "Hidden in preview. Reveal on the deck. USD stocks only.",
      "Anteprima privata. Rivela sul dispositivo. Solo titoli in USD."
    ),
    Calendar: tr(
      "Local time. Tap Next for prior EPS and consensus.",
      "Ora locale. Next mostra gli utili precedenti e le stime."
    ),
    Alerts: tr(
      "Tap an event to acknowledge it. EOD while Desk is visible.",
      "Tocca un avviso per confermare. Chiusure con Desk visibile."
    ),
    Health: tr(
      "Average of four indicators. Tap for details.",
      "Media dei quattro indicatori. Tocca per i dettagli."
    ),
    Flows: tr(
      "ICI weekly estimates. Tap for previous weeks.",
      "Stime ICI settimanali. Tocca per le settimane precedenti."
    )
  };
  const formats = {
    watch: tr("Up to 8 US symbols separated by commas.", "Fino a 8 simboli USA separati da virgole."),
    limits: tr(
      "Daily change %, 5-day HY widening in bp. Example 3, 25",
      "Variazione giornaliera %, aumento spread HY a 5 giorni in bp. Es. 3, 25"
    ),
    positions: tr(
      "USD symbol, quantity, unit cost, sector per line. Local storage. Empty clears all.",
      "Simbolo USD, quantità, costo unitario, settore per riga. Dati locali. Vuoto cancella tutto."
    ),
    flows: tr(
      "Symbol, YYYY-MM-DD, net USD millions per line. Replaces imported data.",
      "Simbolo, AAAA-MM-GG, milioni USD netti per riga. Sostituisce i dati importati."
    )
  };
  for (const [value, name] of Object.entries(labels)) section.add(new Option(name, value));
  $("save").textContent = tr("Save", "Salva");
  $("edit").textContent = tr("Edit", "Modifica");
  $("mute").querySelector("span").textContent = tr("Silent", "Silenzioso");
  let current;
  const socket = new WebSocket("ws://127.0.0.1:" + port);
  const send = (payload) => {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify({ event: "sendToPlugin", uuid, context: uuid, action, payload }));
  };
  socket.onopen = () => {
    socket.send(JSON.stringify({ event: registerEvent, uuid }));
    send({ ready: true });
  };
  function show() {
    const field = section.value;
    const locked = field === "positions";
    $("previewDesk").hidden = field !== "preview";
    $("editor").hidden = field === "preview";
    $("edit").hidden = !locked;
    $("save").disabled = $("input").disabled = locked;
    $("input").value = locked ? "" : (current[field] ?? "");
    $("input").placeholder = locked
      ? current.holdingCount +
        " " +
        (current.holdingCount === 1 ? tr("position", "posizione") : tr("positions", "posizioni"))
      : "";
    $("format").textContent = formats[field] ?? "";
    $("mute").hidden = field !== "limits";
    $("status").textContent = "";
  }
  socket.onmessage = ({ data }) => {
    const { event, payload: p } = JSON.parse(data);
    if (event !== "sendToPropertyInspector" || !p?.views) return;
    fields.disabled = false;
    const first = !current;
    current = { ...p, positions: "" };
    if (first) {
      for (const v of p.views) $("view").add(new Option(v, v));
      show();
    }
    $("theme").value = p.theme;
    $("view").value = p.view;
    $("silent").checked = p.silent;
    $("hint").textContent =
      p.images.length < 14
        ? tr(
            "Fill 14 keys with Market Desk for the full layout.",
            "Usa 14 tasti Market Desk per il layout completo."
          )
        : hints[p.view];
    const grid = $("grid");
    grid.replaceChildren();
    const columns = Math.max(5, ...p.images.map((k) => k.x + 1));
    for (let i = 0; i < Math.max(...p.images.map((k) => k.y * columns + k.x + 1)); i++) {
      const index = p.images.findIndex((k) => k.y * columns + k.x === i);
      if (index < 0) {
        grid.append(document.createElement("span"));
        continue;
      }
      const button = document.createElement("button");
      button.setAttribute("aria-label", String(index + 1));
      if (p.images[index].image) {
        const img = new Image();
        img.src = p.images[index].image;
        button.append(img);
      } else button.disabled = true;
      button.onclick = () => send({ index });
      grid.append(button);
    }
    if (p.edit && section.value === "positions") {
      $("input").disabled = $("save").disabled = false;
      $("input").value = p.positions;
      $("edit").hidden = true;
    }
    if (p.notice && $("status").dataset.waiting) {
      delete $("status").dataset.waiting;
      if (p.notice === "OK" && section.value === "positions") show();
      $("status").textContent = p.notice === "OK" ? tr("Saved", "Salvato") : tr("Check input", "Verifica dati");
    }
  };
  section.onchange = show;
  $("view").onchange = () => {
    section.value = "preview";
    show();
    send({ view: $("view").value });
  };
  $("theme").onchange = () => send({ field: "theme", value: $("theme").value });
  $("edit").onclick = () => send({ edit: true });
  $("silent").onchange = () => send({ field: "silent", value: String($("silent").checked) });
  $("save").onclick = () => {
    $("status").textContent = "…";
    $("status").dataset.waiting = "true";
    send({ field: section.value, value: $("input").value });
  };
  socket.onclose = () => {
    fields.disabled = true;
    $("input").value = "";
    $("hint").textContent = tr("Reselect key", "Riseleziona il tasto");
  };
}
