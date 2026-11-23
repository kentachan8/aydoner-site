/* Admin — bestellingenbeheer */
(function () {
  "use strict";

  const KEY_STORAGE = "aydoner_admin_key";
  const SOUND_STORAGE = "aydoner_admin_sound";
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const state = {
    key: sessionStorage.getItem(KEY_STORAGE) || "",
    date: todayISO(),
    orders: [],
    summary: null,
    timer: null,
    loading: false,
    firstLoad: true,
    loadedDate: null,
    knownIds: new Set(),
    audio: null,
    sound: localStorage.getItem(SOUND_STORAGE) !== "off",
  };

  function todayISO() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Amsterdam",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const map = {};
    parts.forEach((p) => { map[p.type] = p.value; });
    return `${map.year}-${map.month}-${map.day}`;
  }

  function money(cents) {
    return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format((cents || 0) / 100).replace(/\u00a0/g, " ");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function icon(name, cls = "icon") {
    return `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons.svg#i-${name}"></use></svg>`;
  }

  function formatTime(value) {
    try {
      return new Intl.DateTimeFormat("nl-NL", {
        timeZone: "Europe/Amsterdam",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value));
    } catch (_) {
      return "—";
    }
  }

  function formatDateLong(value) {
    try {
      const text = new Intl.DateTimeFormat("nl-NL", {
        timeZone: "Europe/Amsterdam",
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date(`${value}T12:00:00+01:00`));
      return text.charAt(0).toUpperCase() + text.slice(1);
    } catch (_) {
      return value;
    }
  }

  function methodLabel(method) {
    return method === "creditcard" ? "Creditcard" : "iDEAL";
  }

  function statusPill(order) {
    if (order.status === "paid") return '<span class="pill pill--paid">Betaald</span>';
    if (order.status === "picked_up") return '<span class="pill pill--picked">Afgehaald</span>';
    if (order.status === "open") return '<span class="pill pill--open">Wacht op betaling</span>';
    if (order.status === "failed") return '<span class="pill pill--failed">Mislukt</span>';
    if (order.status === "canceled") return '<span class="pill pill--failed">Geannuleerd</span>';
    if (order.status === "expired") return '<span class="pill pill--failed">Verlopen</span>';
    return `<span class="pill">${escapeHtml(order.status)}</span>`;
  }

  function showLogin() {
    const login = $("#admin-login");
    const shell = $("#admin-shell");
    if (login) login.classList.remove("is-hidden");
    if (shell) shell.classList.remove("is-visible");
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    const password = $("#admin-password");
    if (password) password.focus();
  }

  function showShell() {
    const login = $("#admin-login");
    const shell = $("#admin-shell");
    if (login) login.classList.add("is-hidden");
    if (shell) shell.classList.add("is-visible");
    if (!state.timer) {
      state.timer = setInterval(() => {
        if (!document.hidden) loadOrders(true);
      }, 25000);
    }
  }

  function showLoginError(message) {
    const error = $("#login-error");
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
    error.classList.add("is-visible");
  }

  function showNotice(message) {
    const notice = $("#admin-notice");
    if (!notice) return;
    notice.textContent = message;
    notice.hidden = false;
    window.setTimeout(() => { notice.hidden = true; }, 7000);
  }

  function showError(message) {
    const error = $("#admin-error");
    if (!error) return;
    error.textContent = message;
    error.classList.add("is-visible");
    window.setTimeout(() => error.classList.remove("is-visible"), 6000);
  }

  async function api(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        Accept: "application/json",
        "X-Admin-Key": state.key,
        ...(options.headers || {}),
      },
    });
    if (response.status === 401) {
      sessionStorage.removeItem(KEY_STORAGE);
      state.key = "";
      showLogin();
      throw new Error("Je sessie is verlopen. Log opnieuw in.");
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Er ging iets mis.");
    return data;
  }

  function renderStats(summary) {
    const paid = summary.paidCount || 0;
    const picked = summary.pickedUpCount || 0;
    const toPrepare = Math.max(0, paid - picked);
    const set = (name, value) => {
      const el = document.querySelector(`[data-stat="${name}"]`);
      if (el) el.textContent = value;
    };
    set("revenue", money(summary.revenueCents || 0));
    set("count", String(summary.count || 0));
    set("prepare", String(toPrepare));
    set("picked", String(picked));
    const subtitle = $("#admin-subtitle");
    if (subtitle) {
      subtitle.textContent = `${formatDateLong(state.date)} · ${summary.count || 0} bestelling${summary.count === 1 ? "" : "en"}`;
    }
  }

  function renderPrep(orders) {
    const host = $("#prep-list");
    const empty = $("#prep-empty");
    if (!host) return;
    const counts = new Map();
    orders.filter((order) => order.status === "paid").forEach((order) => {
      (order.items || []).forEach((line) => {
        counts.set(line.name, (counts.get(line.name) || 0) + line.qty);
      });
    });
    if (!counts.size) {
      host.innerHTML = "";
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    host.innerHTML = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "nl"))
      .map(([name, qty]) => `<li><span>${escapeHtml(name)}</span><strong>${qty}×</strong></li>`)
      .join("");
  }

  function renderOrders(orders) {
    const host = $("#admin-orders");
    const empty = $("#admin-empty");
    if (!host) return;
    if (!orders.length) {
      host.innerHTML = "";
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    const now = Date.now();
    host.innerHTML = orders.map((order) => {
      const pickup = new Date(order.pickupAt).getTime();
      const soon = order.status === "paid" && pickup - now < 30 * 60 * 1000 && pickup - now > -60 * 60 * 1000;
      const actions = order.status === "paid"
        ? `<button class="btn btn--dark" type="button" data-action="picked_up" data-id="${escapeHtml(order.id)}">Afgehaald</button>
           <button class="btn btn--ghost" type="button" data-print="${escapeHtml(order.id)}" aria-label="Print keukenbon">${icon("printer", "icon icon--sm")}</button>`
        : order.status === "picked_up"
          ? `<button class="btn btn--ghost" type="button" data-action="paid" data-id="${escapeHtml(order.id)}">Ongedaan</button>
             <button class="btn btn--ghost" type="button" data-print="${escapeHtml(order.id)}" aria-label="Print keukenbon">${icon("printer", "icon icon--sm")}</button>`
          : "";
      return `
        <article class="admin-order${soon ? " is-soon" : ""}" data-status="${escapeHtml(order.status)}">
          <div class="admin-order__time">
            <strong>${escapeHtml(formatTime(order.pickupAt))}</strong>
            <span>${escapeHtml(order.pickupLabel)}</span>
          </div>
          <div>
            <div class="admin-order__id">${escapeHtml(order.id)}</div>
            <div class="admin-order__customer">${escapeHtml(order.name)}</div>
            <a class="admin-order__phone" href="tel:${escapeHtml(order.phone.replace(/\s/g, ""))}">${icon("phone")} ${escapeHtml(order.phone)}</a>
            ${order.email ? `<div class="admin-order__phone">${icon("mail")} ${escapeHtml(order.email)}</div>` : ""}
          </div>
          <div class="admin-order__items">
            <ul>
              ${(order.items || []).map((line) => `<li><span class="qty-x">${line.qty}×</span><span>${escapeHtml(line.name)}</span></li>`).join("")}
            </ul>
            ${order.notes ? `<div class="admin-order__notes">${icon("info")}<span>${escapeHtml(order.notes)}</span></div>` : ""}
          </div>
          <div class="admin-order__side">
            <div class="admin-order__total">${money(order.totalCents)}</div>
            ${statusPill(order)}
            <div><span class="pill pill--method">${escapeHtml(methodLabel(order.paymentMethod))}</span></div>
            <div class="admin-order__actions">${actions}</div>
          </div>
        </article>`;
    }).join("");
  }

  function detectNewOrders(orders) {
    const paid = orders.filter((order) => order.status === "paid" || order.status === "picked_up");
    if (state.firstLoad || state.loadedDate !== state.date) {
      state.knownIds = new Set(paid.map((order) => order.id));
      state.firstLoad = false;
      state.loadedDate = state.date;
      return;
    }
    const fresh = paid.filter((order) => !state.knownIds.has(order.id) && order.status === "paid");
    state.knownIds = new Set(paid.map((order) => order.id));
    if (fresh.length && state.sound) {
      beep();
      showNotice(`Nieuwe betaalde bestelling: ${fresh.map((order) => order.name).join(", ")}`);
    }
  }

  async function loadOrders(silent = false) {
    if (state.loading) return;
    state.loading = true;
    const refresh = $("#admin-refresh");
    if (refresh && !silent) refresh.disabled = true;
    try {
      const data = await api(`/api/admin/orders?date=${encodeURIComponent(state.date)}`);
      state.orders = data.orders || [];
      state.summary = data.summary || {};
      renderStats(state.summary);
      renderOrders(state.orders);
      renderPrep(state.orders);
      detectNewOrders(state.orders);
      const adminError = $("#admin-error");
      if (adminError) adminError.classList.remove("is-visible");
      showShell();
    } catch (error) {
      if (state.key) showError(error.message || "Kon bestellingen niet laden.");
    } finally {
      state.loading = false;
      if (refresh) refresh.disabled = false;
    }
  }

  async function login(event) {
    event.preventDefault();
    const input = $("#admin-password");
    const error = $("#login-error");
    const key = input ? input.value.trim() : "";
    if (!key) {
      if (error) { error.textContent = "Vul je wachtwoord in."; error.hidden = false; error.classList.add("is-visible"); }
      return;
    }
    if (error) { error.hidden = true; error.classList.remove("is-visible"); }
    state.key = key;
    try {
      await api(`/api/admin/orders?date=${encodeURIComponent(state.date)}`);
      sessionStorage.setItem(KEY_STORAGE, key);
      state.firstLoad = true;
      input.value = "";
      ensureAudio();
      showShell();
      await loadOrders();
    } catch (err) {
      state.key = "";
      if (err.message && err.message.includes("verlopen")) {
        showLoginError("Onjuist wachtwoord.");
      } else {
        showLoginError(err.message || "Inloggen mislukt.");
      }
    }
  }

  async function updateStatus(id, status) {
    const order = state.orders.find((entry) => entry.id === id);
    if (!order) return;
    try {
      await api(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await loadOrders(true);
    } catch (error) {
      showError(error.message || "Status aanpassen mislukt.");
    }
  }

  function printOrder(id) {
    const order = state.orders.find((entry) => entry.id === id);
    const ticket = $("#print-ticket");
    if (!order || !ticket) return;
    const now = new Intl.DateTimeFormat("nl-NL", {
      timeZone: "Europe/Amsterdam",
      day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
    }).format(new Date());
    ticket.innerHTML = `
      <h1>AY DÖNER</h1>
      <p>Genderenplein 18 · Hoofddorp<br>023 750 2793</p>
      <h2>KEUKENBON</h2>
      <p><strong>${escapeHtml(order.id)}</strong><br>Ophalen: ${escapeHtml(order.pickupLabel)}<br>Afgedrukt: ${escapeHtml(now)}</p>
      <p><strong>${escapeHtml(order.name)}</strong><br>${escapeHtml(order.phone)}</p>
      <h2>Bestelling</h2>
      <ul>
        ${(order.items || []).map((line) => `<li><span>${line.qty}× ${escapeHtml(line.name)}</span><span>${money(line.lineTotalCents)}</span></li>`).join("")}
      </ul>
      <div class="ticket-total"><span>TOTAAL</span><span>${money(order.totalCents)}</span></div>
      <p style="margin-top:8px"><strong>${order.status === "picked_up" ? "AFGEHAALD" : "BETAALD"} · ${escapeHtml(methodLabel(order.paymentMethod))}</strong></p>
      ${order.notes ? `<div class="ticket-note"><strong>Let op:</strong><br>${escapeHtml(order.notes)}</div>` : ""}`;
    window.print();
  }

  function ensureAudio() {
    if (!window.AudioContext && !window.webkitAudioContext) return;
    try {
      if (!state.audio) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        state.audio = new Ctx();
      }
      if (state.audio.state === "suspended") state.audio.resume();
    } catch (_) {}
  }

  function beep() {
    if (!state.audio) return;
    const ctx = state.audio;
    const now = ctx.currentTime;
    [0, 0.22].forEach((offset, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = index === 0 ? 880 : 1174;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    });
  }

  function updateSoundButton() {
    const button = $("#admin-sound");
    if (!button) return;
    button.innerHTML = `${icon(state.sound ? "volume" : "volume-off", "icon icon--sm")} <span>${state.sound ? "Geluid aan" : "Geluid uit"}</span>`;
    button.setAttribute("aria-pressed", String(state.sound));
  }

  function wire() {
    const loginForm = $("#admin-login-form");
    if (loginForm) loginForm.addEventListener("submit", login);

    const refresh = $("#admin-refresh");
    if (refresh) refresh.addEventListener("click", () => loadOrders());

    const dateInput = $("#admin-date");
    if (dateInput) {
      dateInput.value = state.date;
      dateInput.addEventListener("change", () => {
        if (!dateInput.value) return;
        state.date = dateInput.value;
        state.firstLoad = true;
        loadOrders();
      });
    }

    const todayButton = $("#admin-today");
    if (todayButton) todayButton.addEventListener("click", () => {
      state.date = todayISO();
      if (dateInput) dateInput.value = state.date;
      state.firstLoad = true;
      loadOrders();
    });

    const logout = $("#admin-logout");
    if (logout) logout.addEventListener("click", () => {
      sessionStorage.removeItem(KEY_STORAGE);
      state.key = "";
      state.orders = [];
      state.firstLoad = true;
      showLogin();
    });

    const sound = $("#admin-sound");
    if (sound) {
      updateSoundButton();
      sound.addEventListener("click", () => {
        state.sound = !state.sound;
        localStorage.setItem(SOUND_STORAGE, state.sound ? "on" : "off");
        updateSoundButton();
        ensureAudio();
        if (state.sound) beep();
      });
    }

    const ordersHost = $("#admin-orders");
    if (ordersHost) ordersHost.addEventListener("click", (event) => {
      const action = event.target.closest("[data-action]");
      if (action) {
        updateStatus(action.getAttribute("data-id"), action.getAttribute("data-action"));
        return;
      }
      const print = event.target.closest("[data-print]");
      if (print) printOrder(print.getAttribute("data-print"));
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && state.key) loadOrders(true);
    });
  }

  function init() {
    wire();
    if (state.key) {
      loadOrders().catch(() => showLogin());
    } else {
      showLogin();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
