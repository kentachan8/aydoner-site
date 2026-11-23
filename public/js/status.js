/* Bestelstatus */
(function () {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const orderId = params.get("order");
  const token = params.get("token");
  const $ = (sel) => document.querySelector(sel);
  const state = { order: null, demo: false, timer: null, attempts: 0 };

  function icon(name, cls = "icon") {
    return `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons.svg#i-${name}"></use></svg>`;
  }

  function money(cents) {
    return window.AY ? window.AY.formatMoney(cents) : `€ ${(cents / 100).toFixed(2).replace(".", ",")}`;
  }

  function methodLabel(method) {
    return method === "creditcard" ? "Creditcard" : "iDEAL";
  }

  function showError(message) {
    stopPolling();
    const loading = $("#status-loading");
    const content = $("#status-content");
    if (loading) loading.hidden = true;
    if (content) content.hidden = true;
    const error = $("#status-error");
    if (error) {
      error.hidden = false;
      const text = error.querySelector("[data-error-text]");
      if (text) text.textContent = message;
    }
  }

  function stopPolling() {
    if (state.timer) {
      window.clearInterval(state.timer);
      state.timer = null;
    }
  }

  function statusView(order) {
    const isPaid = order.status === "paid" || order.status === "picked_up";
    const isOpen = order.status === "open";
    const isFailed = ["failed", "canceled", "expired"].includes(order.status);
    if (isPaid) return { kind: "paid", title: "Bestelling betaald", badge: "Betaald", text: "Laat je ordernummer zien bij de balie. Wij zorgen dat alles klaarstaat." };
    if (isOpen) return { kind: "wait", title: "We wachten op je betaling", badge: "Betaling open", text: "Je betaling is nog niet bevestigd. Dit kan een paar seconden duren." };
    if (isFailed) return { kind: "failed", title: "Betaling niet gelukt", badge: "Niet betaald", text: "Er is niets afgeschreven. Je mandje is bewaard, dus je kunt het opnieuw proberen." };
    return { kind: "error", title: "Bestelling niet gevonden", badge: "Onbekend", text: "We konden deze bestelling niet vinden." };
  }

  function render(order) {
    state.order = order;
    const loading = $("#status-loading");
    const content = $("#status-content");
    if (loading) loading.hidden = true;
    if (content) content.hidden = false;
    if (order.status === "paid" || order.status === "picked_up") {
      if (window.AY) window.AY.clearCart();
      sessionStorage.removeItem("aydoner_pending_order");
    }

    const view = statusView(order);
    const iconHost = $("#status-icon");
    if (iconHost) {
      iconHost.className = "status-icon" + (view.kind === "wait" ? " status-icon--wait" : view.kind === "failed" || view.kind === "error" ? " status-icon--error" : "");
      iconHost.innerHTML = icon(view.kind === "paid" ? "check" : view.kind === "wait" ? "clock" : "info");
    }
    const title = $("#status-title");
    if (title) title.textContent = view.title;
    const text = $("#status-text");
    if (text) text.textContent = view.text;
    const badge = $("#status-badge");
    if (badge) {
      badge.textContent = view.badge;
      badge.className = "status-badge" + (view.kind === "wait" ? " status-badge--wait" : view.kind === "failed" || view.kind === "error" ? " status-badge--error" : "");
    }
    const demo = $("#status-demo");
    if (demo) demo.hidden = !state.demo;

    const pickupLabel = $("#pickup-label");
    if (pickupLabel) pickupLabel.textContent = order.pickupLabel || "—";
    const pickupAddress = $("#pickup-address");
    if (pickupAddress && window.AY) {
      const shop = state.menuShop;
      if (shop) pickupAddress.textContent = `${shop.street}, ${shop.postcode} ${shop.city}`;
      else pickupAddress.textContent = "Genderenplein 18, 2134 DP Hoofddorp";
    }

    const lines = $("#status-lines");
    if (lines) {
      lines.innerHTML = `
        <div class="status-line"><span>Ordernummer</span><span>${escapeHtml(order.id)}</span></div>
        <div class="status-line"><span>Betaalmethode</span><span>${escapeHtml(methodLabel(order.paymentMethod))}</span></div>
        ${order.paidAt ? `<div class="status-line"><span>Betaald op</span><span>${escapeHtml(formatPaid(order.paidAt))}</span></div>` : ""}
        <div class="status-line"><span>Op te halen</span><span>${escapeHtml(order.pickupLabel)}</span></div>
        <div class="status-line"><span>Naam</span><span>${escapeHtml(order.name)}</span></div>`;
    }

    const items = $("#status-items");
    if (items) {
      const totalLabel = order.status === "paid" || order.status === "picked_up" ? "Totaal betaald" : "Totaal";
      items.innerHTML = (order.items || []).map((line) => `
        <div class="summary-line">
          <span><span class="qty-x">${line.qty}×</span> ${escapeHtml(line.name)}</span>
          <span>${money(line.lineTotalCents)}</span>
        </div>`).join("") + `
        <div class="total-row total-row--grand"><span>${totalLabel}</span><strong>${money(order.totalCents)}</strong></div>`;
    }

    const notes = $("#status-notes");
    if (notes) {
      notes.hidden = !order.notes;
      notes.textContent = order.notes ? `Opmerking: ${order.notes}` : "";
    }

    const actions = $("#status-actions");
    if (actions) {
      if (view.kind === "paid") {
        actions.innerHTML = `
          <button class="btn btn--red" type="button" data-ics>${icon("calendar")} Zet in agenda</button>
          <a class="btn btn--ghost" href="/menu">Nog iets bestellen</a>
          <a class="btn btn--ghost" href="tel:+31237502793">${icon("phone")} Bel de zaak</a>`;
        const ics = actions.querySelector("[data-ics]");
        if (ics) ics.addEventListener("click", downloadIcs);
      } else if (view.kind === "wait") {
        actions.innerHTML = `
          <button class="btn btn--red" type="button" data-refresh>${icon("refresh")} Status verversen</button>
          <a class="btn btn--ghost" href="/bestellen">Opnieuw proberen</a>
          <a class="btn btn--ghost" href="tel:+31237502793">${icon("phone")} Bel de zaak</a>`;
        const refresh = actions.querySelector("[data-refresh]");
        if (refresh) refresh.addEventListener("click", fetchStatus);
      } else if (view.kind === "failed") {
        actions.innerHTML = `
          <a class="btn btn--red" href="/bestellen">${icon("refresh")} Opnieuw proberen</a>
          <a class="btn btn--ghost" href="/menu">Terug naar het menu</a>
          <a class="btn btn--ghost" href="tel:+31237502793">${icon("phone")} Bel de zaak</a>`;
      }
    }

    const note = $("#status-note");
    if (note) {
      if (view.kind === "paid") {
        note.innerHTML = `<strong>Goed om te weten:</strong> je bestelling is vooruitbetaald. Je hoeft bij het ophalen alleen je ordernummer te noemen.${order.status === "picked_up" ? " Deze bestelling is al afgehaald." : ""}`;
        note.hidden = false;
      } else if (view.kind === "open") {
        note.innerHTML = "<strong>Nog even geduld:</strong> je wordt automatisch doorgestuurd zodra de betaling binnen is. Sluit dit venster niet als je net hebt betaald.";
        note.hidden = false;
      } else {
        note.hidden = true;
      }
    }

    if (view.kind === "paid") {
      stopPolling();
    } else if (view.kind === "wait") {
      startPolling();
    } else {
      stopPolling();
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function formatPaid(value) {
    try {
      return new Intl.DateTimeFormat("nl-NL", {
        timeZone: "Europe/Amsterdam",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value));
    } catch (_) {
      return value;
    }
  }

  async function fetchStatus() {
    if (!orderId || !token) {
      showError("De link naar deze bestelling is niet compleet. Gebruik de link uit je bevestiging of bel ons.");
      return;
    }
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`, {
        headers: { Accept: "application/json" },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Bestelling niet gevonden.");
      }
      state.demo = !!data.demo;
      if (data.order && data.order.shop) state.menuShop = data.order.shop;
      render(data.order);
    } catch (error) {
      if (state.attempts === 0) showError(error.message || "We konden je bestelling niet laden.");
    }
  }

  function startPolling() {
    if (state.timer) return;
    state.timer = window.setInterval(() => {
      state.attempts += 1;
      if (state.attempts > 60) {
        stopPolling();
        return;
      }
      fetchStatus();
    }, 5000);
  }

  function downloadIcs() {
    if (!state.order) return;
    const start = new Date(state.order.pickupAt);
    const end = new Date(start.getTime() + 20 * 60 * 1000);
    const stamp = new Date();
    const fmt = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const escapeIcs = (value) => String(value).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
    const items = (state.order.items || []).map((line) => `${line.qty}x ${line.name}`).join("\n");
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//AY Doner//Ophalen//NL",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:${state.order.id}@aydonerhoofddorp.nl`,
      `DTSTAMP:${fmt(stamp)}`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:${escapeIcs("AY Döner — bestelling ophalen")}`,
      `LOCATION:${escapeIcs("Genderenplein 18, 2134 DP Hoofddorp")}`,
      `DESCRIPTION:${escapeIcs(`Order ${state.order.id}\n${items}`)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ay-doner-${state.order.id}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function init() {
    if (!orderId) {
      showError("Er is geen bestelling opgegeven. Gebruik de link uit je bevestiging.");
      return;
    }
    window.AY.loadMenu().then((menu) => {
      state.menuShop = menu.shop;
    }).catch(() => {});
    fetchStatus();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
