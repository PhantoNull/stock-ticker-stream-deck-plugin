function connectElgatoStreamDeckSocket(port, uuid, registerEvent, info, actionInfo) {
  const { action } = JSON.parse(actionInfo);
  const it = JSON.parse(info).application?.language?.startsWith("it");
  const tr = (en, italian) => it ? italian : en;
  const byId = id => document.getElementById(id);
  const fields = document.querySelector("fieldset");
  const focus = byId("focus");
  const buttons = [...document.querySelectorAll("button")];
  const hint = byId("hint");
  document.documentElement.lang = tr("en", "it");
  focus.labels[0].textContent = tr("Chart", "Grafico");
  byId("mode").textContent = tr("Display", "Vista");
  byId("full").textContent = tr("Full row", "Riga intera");
  const socket = new WebSocket("ws://127.0.0.1:" + port);
  const send = payload => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ event: "sendToPlugin", action, context: uuid, payload }));
    }
  };
  socket.onopen = () => {
    socket.send(JSON.stringify({event: registerEvent, uuid}));
    send({ready: true});
  };
  socket.onmessage = ({ data }) => {
    const {event, payload: p} = JSON.parse(data);
    if (event !== "sendToPropertyInspector" || !p?.symbols) return;
    if (!focus.length) for (const symbol of p.symbols) focus.add(new Option(symbol, symbol));
    fields.disabled = false;
    focus.value = p.focus;
    for (const button of buttons) button.setAttribute("aria-pressed", String(+button.value === p.days));
    byId("relative").checked = p.relative;
    byId("wide").checked = p.wide;
    byId("date").textContent = p.date ? "EOD " + p.date.slice(8) + "/" + p.date.slice(5, 7) : "…";
    byId("chart").replaceChildren(...(p.images ?? []).map(src => {
      const img = new Image();
      img.src = src;
      img.alt = "";
      return img;
    }));
    hint.textContent = p.size === 1
      ? tr("Add Market Wall alongside for a wider chart. Tap to change period.",
           "Affianca altri Market Wall per estendere il grafico. Tocca per cambiare periodo.")
      : tr("Left changes period. Right switches between returns and strength vs SPY. ",
           "A sinistra cambi periodo. A destra alterni rendimento e forza rispetto a SPY. ") +
        (p.size === p.width ? tr("Add more keys for sectors.", "Aggiungi tasti per i settori.")
          : tr("Tap a sector twice to return to SPY.", "Ritocca il settore per tornare a SPY."));
  };
  socket.onclose = () => {
    fields.disabled = true;
    hint.textContent = tr("Disconnected. Select again.", "Disconnesso. Riseleziona il tasto.");
  };
  focus.onchange = () => send({focus: focus.value});
  for (const button of buttons) button.onclick = () => send({days: +button.value});
  for (const id of ["relative", "wide"]) byId(id).onchange = () => send({[id]: byId(id).checked});
}
