/* AY Döner & Kebab — gedeelde winkelfuncties */
(function () {
  "use strict";

  const CART_KEY = "aydoner_cart_v1";
  const MAX_QTY = 10;
  const MAX_TOTAL = 30;
  const money = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
  const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const DAY_LABELS = ["zo", "ma", "di", "wo", "do", "vr", "za"];
  const MONTH_LABELS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const DAY_NAMES = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  const MONTH_NAMES = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

  const state = {
    menu: null,
    config: null,
    menuPromise: null,
    configPromise: null,
    catalog: new Map(),
    drawerOpen: false,
    lastFocus: null,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function formatMoney(cents) {
    return money.format((Number(cents) || 0) / 100).replace(/\u00a0/g, " ");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function icon(name, cls = "icon") {
    return `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons.svg#i-${name}"></use></svg>`;
  }

  function safeParse(value, fallback) {
    try {
      return JSON.parse(value);
    } catch (_) {
      return fallback;
    }
  }

  // -------------------------------------------------------------------------
  // Data
  // -------------------------------------------------------------------------

  async function loadMenu() {
    if (state.menu) return state.menu;
    if (!state.menuPromise) {
      state.menuPromise = fetch("/api/menu", { headers: { Accept: "application/json" } })
        .then((res) => {
          if (!res.ok) throw new Error("Menu kon niet worden geladen.");
          return res.json();
        })
        .then((menu) => {
          state.menu = menu;
          indexMenu(menu);
          syncCartWithMenu(menu);
          return menu;
        })
        .catch((err) => {
          state.menuPromise = null;
          throw err;
        });
    }
    return state.menuPromise;
  }

  async function loadConfig() {
    if (state.config) return state.config;
    if (!state.configPromise) {
      state.configPromise = fetch("/api/config", { headers: { Accept: "application/json" } })
        .then((res) => (res.ok ? res.json() : {}))
        .then((config) => {
          state.config = config;
          return config;
        })
        .catch(() => ({}));
    }
    return state.configPromise;
  }

  function indexMenu(menu) {
    state.catalog.clear();
    (menu.categories || []).forEach((category) => {
      (category.items || []).forEach((item) => {
        state.catalog.set(item.id, { ...item, category: category.name, categoryId: category.id });
      });
    });
  }

  // -------------------------------------------------------------------------
  // Cart storage
  // -------------------------------------------------------------------------

  function getCart() {
    const raw = safeParse(localStorage.getItem(CART_KEY), []);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((line) => line && typeof line.id === "string" && Number.isFinite(Number(line.qty)) && Number(line.qty) > 0)
      .map((line) => ({
        id: line.id,
        name: String(line.name || ""),
        priceCents: Math.max(0, Math.round(Number(line.priceCents) || 0)),
        qty: Math.min(MAX_QTY, Math.round(Number(line.qty))),
      }));
  }

  function saveCart(lines) {
    localStorage.setItem(CART_KEY, JSON.stringify(lines));
    dispatchCartUpdate();
  }

  function dispatchCartUpdate() {
    document.dispatchEvent(new CustomEvent("cart:updated", { detail: { lines: getCart() } }));
    if (typeof window.AYOnCartUpdate === "function") window.AYOnCartUpdate();
  }

  function syncCartWithMenu(menu) {
    const lines = getCart();
    if (!lines.length) return;
    let changed = false;
    const next = [];
    lines.forEach((line) => {
      const item = state.catalog.get(line.id);
      if (!item) {
        changed = true;
        return;
      }
      if (item.price !== line.priceCents || item.name !== line.name) changed = true;
      next.push({ ...line, name: item.name, priceCents: item.price });
    });
    if (changed) localStorage.setItem(CART_KEY, JSON.stringify(next));
  }

  function cartCount() {
    return getCart().reduce((sum, line) => sum + line.qty, 0);
  }

  function cartTotal() {
    return getCart().reduce((sum, line) => sum + line.priceCents * line.qty, 0);
  }

  function addItem(id, qty = 1) {
    const item = state.catalog.get(id);
    if (!item) return false;
    const lines = getCart();
    const total = lines.reduce((sum, line) => sum + line.qty, 0);
    if (total + qty > MAX_TOTAL) {
      showToast(`Maximaal ${MAX_TOTAL} producten per bestelling.`);
      return false;
    }
    const found = lines.find((line) => line.id === id);
    if (found) {
      if (found.qty + qty > MAX_QTY) {
        showToast(`Maximaal ${MAX_QTY} van hetzelfde product.`);
        return false;
      }
      found.qty += qty;
      found.priceCents = item.price;
      found.name = item.name;
    } else {
      lines.push({ id, name: item.name, priceCents: item.price, qty });
    }
    saveCart(lines);
    showToast(`${item.name} toegevoegd`);
    return true;
  }

  function setQty(id, qty) {
    const lines = getCart();
    const line = lines.find((entry) => entry.id === id);
    if (!line) return;
    if (qty <= 0) {
      const next = lines.filter((entry) => entry.id !== id);
      saveCart(next);
      return;
    }
    if (qty > MAX_QTY) {
      showToast(`Maximaal ${MAX_QTY} van hetzelfde product.`);
      return;
    }
    line.qty = qty;
    saveCart(lines);
  }

  function removeItem(id) {
    saveCart(getCart().filter((line) => line.id !== id));
  }

  function clearCart() {
    localStorage.removeItem(CART_KEY);
    dispatchCartUpdate();
  }

  // -------------------------------------------------------------------------
  // Date & opening hours (Europe/Amsterdam)
  // -------------------------------------------------------------------------

  function amsterdamParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Amsterdam",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const map = {};
    parts.forEach((part) => { map[part.type] = part.value; });
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour: Number(map.hour),
      minute: Number(map.minute),
      weekday: map.weekday,
      weekdayIndex: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(map.weekday),
    };
  }

  function offsetMs(timestamp) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Amsterdam",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(timestamp));
    const map = {};
    parts.forEach((part) => { map[part.type] = part.value; });
    const asUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), Number(map.hour), Number(map.minute), Number(map.second));
    return asUtc - timestamp;
  }

  function zonedWallToUtc(year, month, day, hour, minute) {
    const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
    let timestamp = guess - offsetMs(guess);
    timestamp = guess - offsetMs(timestamp);
    return new Date(timestamp);
  }

  function addDaysCivil(year, month, day, days) {
    const d = new Date(Date.UTC(year, month - 1, day + days));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
  }

  function minutesOf(time) {
    const [h, m] = String(time).split(":").map(Number);
    return h * 60 + m;
  }

  function hhmm(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function openState(shop) {
    const now = amsterdamParts();
    const key = DAY_KEYS[now.weekdayIndex];
    const hours = (shop.week || {})[key];
    const nowMin = now.hour * 60 + now.minute;
    if (hours) {
      const openMin = minutesOf(hours[0]);
      const closeMin = minutesOf(hours[1]);
      if (nowMin >= openMin && nowMin < closeMin) {
        return { open: true, message: `Nu open · tot ${hours[1]}`, today: hours };
      }
    }
    for (let offset = 0; offset <= 7; offset += 1) {
      const civil = addDaysCivil(now.year, now.month, now.day, offset);
      const dayKey = DAY_KEYS[civil.weekday];
      const dayHours = (shop.week || {})[dayKey];
      if (!dayHours) continue;
      const openMin = minutesOf(dayHours[0]);
      if (offset === 0 && nowMin >= openMin) continue;
      let when;
      if (offset === 0) when = `om ${dayHours[0]}`;
      else if (offset === 1) when = `morgen ${dayHours[0]}`;
      else when = `${DAY_NAMES[civil.weekday]} ${dayHours[0]}`;
      return { open: false, message: `Gesloten · opent ${when}`, today: hours };
    }
    return { open: false, message: "Gesloten", today: hours };
  }

  function pickupDays(shop, count = 7) {
    const now = amsterdamParts();
    const pickup = shop.pickup || {};
    const lead = Number(pickup.leadMinutes) || 20;
    const step = Number(pickup.slotMinutes) || 15;
    const lastBeforeClose = Number(pickup.lastSlotBeforeClose) || 10;
    const nowMin = now.hour * 60 + now.minute;
    const result = [];
    for (let offset = 0; offset < count; offset += 1) {
      const civil = addDaysCivil(now.year, now.month, now.day, offset);
      const key = DAY_KEYS[civil.weekday];
      const hours = (shop.week || {})[key];
      const day = {
        dateKey: `${civil.year}-${String(civil.month).padStart(2, "0")}-${String(civil.day).padStart(2, "0")}`,
        dayNumber: civil.day,
        monthName: MONTH_NAMES[civil.month - 1],
        monthShort: MONTH_LABELS[civil.month - 1],
        weekdayIndex: civil.weekday,
        weekdayShort: DAY_LABELS[civil.weekday],
        weekdayName: DAY_NAMES[civil.weekday],
        isToday: offset === 0,
        isTomorrow: offset === 1,
        hours,
        slots: [],
      };
      if (hours) {
        const openMin = minutesOf(hours[0]);
        const closeMin = minutesOf(hours[1]) - lastBeforeClose;
        let start = openMin;
        if (offset === 0) {
          const earliest = nowMin + lead;
          start = Math.max(openMin, Math.ceil(earliest / step) * step);
        }
        for (let minutes = start; minutes <= closeMin; minutes += step) {
          const slot = zonedWallToUtc(civil.year, civil.month, civil.day, Math.floor(minutes / 60), minutes % 60);
          if (slot.getTime() <= Date.now() + 9 * 60 * 1000) continue;
          day.slots.push({
            iso: slot.toISOString(),
            time: hhmm(minutes),
            minutes,
          });
        }
      }
      result.push(day);
    }
    return result;
  }

  // -------------------------------------------------------------------------
  // UI helpers
  // -------------------------------------------------------------------------

  let toastTimer = null;
  function showToast(message) {
    const toast = $("[data-toast]");
    if (!toast) return;
    toast.innerHTML = `${icon("check")}<span>${escapeHtml(message)}</span>`;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
  }

  function updateCounts() {
    const count = cartCount();
    $$("[data-cart-count]").forEach((el) => {
      el.textContent = String(count);
      el.hidden = count === 0;
    });
    const bars = $$("[data-mobile-cart]");
    bars.forEach((bar) => {
      bar.classList.toggle("is-visible", count > 0);
      const total = $("[data-mobile-total]", bar);
      if (total) total.textContent = formatMoney(cartTotal());
      const label = $("[data-mobile-count]", bar);
      if (label) label.textContent = `${count} ${count === 1 ? "item" : "items"}`;
    });
    document.body.classList.toggle("has-floating-cart", count > 0 && bars.length > 0);
    if (state.drawerOpen) renderDrawer();
  }

  function renderDrawer() {
    const body = $("[data-cart-body]");
    const foot = $("[data-cart-foot]");
    if (!body || !foot) return;
    const lines = getCart();
    if (!lines.length) {
      body.innerHTML = `
        <div class="drawer-empty">
          ${icon("bag")}
          <h3>Je mandje is nog leeg</h3>
          <p>Kies je favorieten uit het menu. We maken alles vers klaar op jouw ophaaltijd.</p>
          <a class="btn btn--dark" href="/menu">Bekijk het menu</a>
        </div>`;
      foot.innerHTML = "";
      return;
    }
    body.innerHTML = lines.map((line) => `
      <div class="drawer-line">
        <div>
          <div class="drawer-line__name">${escapeHtml(line.name)}</div>
          <div class="drawer-line__meta">${formatMoney(line.priceCents)} per stuk</div>
        </div>
        <div class="drawer-line__price">${formatMoney(line.priceCents * line.qty)}</div>
        <div class="drawer-line__controls">
          <div class="qty" aria-label="Aantal ${escapeHtml(line.name)}">
            <button type="button" data-qty-minus="${escapeHtml(line.id)}" aria-label="Eén minder">${icon("minus")}</button>
            <span>${line.qty}</span>
            <button type="button" data-qty-plus="${escapeHtml(line.id)}" aria-label="Eén meer">${icon("plus")}</button>
          </div>
          <button type="button" class="remove-btn" data-remove-item="${escapeHtml(line.id)}">Verwijderen</button>
        </div>
      </div>`).join("");
    foot.innerHTML = `
      <div class="drawer-total"><span>Totaal</span><strong>${formatMoney(cartTotal())}</strong></div>
      <p class="drawer-note">${icon("shield")}<span>Je betaalt nu online. Bij het ophalen hoef je niets meer af te rekenen.</span></p>
      <a class="btn btn--red btn--block" href="/bestellen">Afrekenen ${icon("arrow")}</a>`;
  }

  function openCart() {
    const drawer = $("#cart-drawer");
    const overlay = $("[data-cart-overlay]");
    if (!drawer || !overlay) return;
    renderDrawer();
    state.lastFocus = document.activeElement;
    state.drawerOpen = true;
    drawer.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
    overlay.classList.add("is-open");
    document.body.classList.add("no-scroll");
    const close = $("[data-cart-close]", drawer);
    if (close) close.focus({ preventScroll: true });
  }

  function closeCart() {
    const drawer = $("#cart-drawer");
    const overlay = $("[data-cart-overlay]");
    if (!drawer || !overlay) return;
    state.drawerOpen = false;
    drawer.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
    overlay.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
    if (state.lastFocus && typeof state.lastFocus.focus === "function") {
      state.lastFocus.focus({ preventScroll: true });
    }
  }

  function trapFocus(event) {
    if (!state.drawerOpen || event.key !== "Tab") return;
    const drawer = $("#cart-drawer");
    if (!drawer) return;
    const focusables = $$("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])", drawer)
      .filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function applyOpenState(shop) {
    if (!shop) return;
    const info = openState(shop);
    $$("[data-open-status]").forEach((el) => { el.textContent = info.message; });
    $$("[data-open-dot]").forEach((el) => { el.classList.toggle("is-open", info.open); });
    $$("[data-open-badge]").forEach((el) => {
      el.textContent = info.open ? "Nu open" : "Gesloten";
      el.classList.toggle("badge--green", info.open);
    });
    const now = amsterdamParts();
    const key = DAY_KEYS[now.weekdayIndex];
    $$("[data-day]").forEach((row) => {
      row.classList.toggle("is-today", row.getAttribute("data-day") === key);
    });
  }

  function applyShop(shop) {
    if (!shop) return;
    $$("[data-shop-phone]").forEach((el) => { el.textContent = shop.phone; });
    $$("[data-shop-phone-link]").forEach((el) => { el.href = `tel:${shop.phoneHref}`; });
    $$("[data-shop-address]").forEach((el) => {
      el.innerHTML = `${escapeHtml(shop.street)}<br>${escapeHtml(shop.postcode)} ${escapeHtml(shop.city)}`;
    });
    $$("[data-shop-street]").forEach((el) => { el.textContent = shop.street; });
    $$("[data-shop-city]").forEach((el) => { el.textContent = `${shop.postcode} ${shop.city}`; });
    $$("[data-maps-link]").forEach((el) => { el.href = shop.mapsUrl; });
    $$("[data-route-link]").forEach((el) => { el.href = shop.routeUrl; });
    applyOpenState(shop);
  }

  function popularItems(menu, limit = 4) {
    const tagged = [];
    const rest = [];
    (menu.categories || []).forEach((category) => {
      (category.items || []).forEach((item) => {
        if (item.tags && item.tags.includes("populair")) tagged.push({ ...item, category: category.name });
        else rest.push({ ...item, category: category.name });
      });
    });
    return tagged.concat(rest).slice(0, limit);
  }

  function renderPopular(menu, limit = 4) {
    $$("[data-popular-grid]").forEach((grid) => {
      const items = popularItems(menu, limit);
      grid.innerHTML = items.map((item) => `
        <article class="menu-card">
          <div class="menu-card__top">
            <div class="menu-card__tags">
              ${item.tags && item.tags.includes("populair") ? '<span class="tag tag--populair">Populair</span>' : ""}
              ${item.tags && item.tags.includes("vega") ? '<span class="tag tag--vega">Vega</span>' : ""}
              ${item.tags && item.tags.includes("pittig") ? '<span class="tag tag--pittig">Pittig</span>' : ""}
            </div>
            <span class="badge badge--dark">${escapeHtml(item.category)}</span>
          </div>
          <h3>${escapeHtml(item.name)}</h3>
          <p>${escapeHtml(item.desc || "")}</p>
          <div class="menu-card__foot">
            <span class="price">${formatMoney(item.price)}</span>
            <button class="add-btn" type="button" data-add-item="${escapeHtml(item.id)}" aria-label="Voeg ${escapeHtml(item.name)} toe aan mandje">${icon("plus")}</button>
          </div>
        </article>`).join("");
    });
  }

  function renderCleanMenu(menu) {
    $$("[data-clean-menu]").forEach((list) => {
      list.innerHTML = (menu.categories || []).map((category) => {
        const prices = category.items.map((item) => item.price);
        const min = Math.min(...prices);
        return `<div class="clean-menu__row">
          <h3>${escapeHtml(category.name)}</h3>
          <span>vanaf ${formatMoney(min)}</span>
        </div>`;
      }).join("");
    });
  }

  function renderFooterHours(shop) {
    $$("[data-footer-hours]").forEach((el) => {
      el.innerHTML = `
        <div><span>Ma – za</span><strong>${escapeHtml(shop.week.mon[0])} – ${escapeHtml(shop.week.mon[1])}</strong></div>
        <div><span>Zondag</span><strong>${escapeHtml(shop.week.sun[0])} – ${escapeHtml(shop.week.sun[1])}</strong></div>`;
    });
  }

  // -------------------------------------------------------------------------
  // Global listeners
  // -------------------------------------------------------------------------

  function initChrome() {
    document.addEventListener("click", async (event) => {
      const add = event.target.closest("[data-add-item]");
      if (add) {
        if (!state.menu) {
          try { await loadMenu(); } catch (_) { showToast("Menu kon niet worden geladen"); return; }
        }
        addItem(add.getAttribute("data-add-item"));
        return;
      }
      if (event.target.closest("[data-cart-open]")) {
        event.preventDefault();
        openCart();
        return;
      }
      if (event.target.closest("[data-cart-close]") || event.target.closest("[data-cart-overlay]")) {
        closeCart();
        return;
      }
      const plus = event.target.closest("[data-qty-plus]");
      if (plus) {
        const id = plus.getAttribute("data-qty-plus");
        const line = getCart().find((entry) => entry.id === id);
        if (line) setQty(id, line.qty + 1);
        return;
      }
      const minus = event.target.closest("[data-qty-minus]");
      if (minus) {
        const id = minus.getAttribute("data-qty-minus");
        const line = getCart().find((entry) => entry.id === id);
        if (line) setQty(id, line.qty - 1);
        return;
      }
      const remove = event.target.closest("[data-remove-item]");
      if (remove) {
        removeItem(remove.getAttribute("data-remove-item"));
        showToast("Verwijderd uit je mandje");
        return;
      }
      const navToggle = event.target.closest("[data-nav-toggle]");
      if (navToggle) {
        const header = navToggle.closest(".site-header");
        const open = header.getAttribute("data-nav-open") !== "true";
        header.setAttribute("data-nav-open", String(open));
        navToggle.setAttribute("aria-expanded", String(open));
        return;
      }
      const navLink = event.target.closest(".site-nav a");
      if (navLink) {
        const header = navLink.closest(".site-header");
        if (header) {
          header.setAttribute("data-nav-open", "false");
          const toggle = $("[data-nav-toggle]", header);
          if (toggle) toggle.setAttribute("aria-expanded", "false");
        }
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (state.drawerOpen) closeCart();
        const header = $(".site-header[data-nav-open='true']");
        if (header) {
          header.setAttribute("data-nav-open", "false");
          const toggle = $("[data-nav-toggle]", header);
          if (toggle) toggle.setAttribute("aria-expanded", "false");
        }
      }
      trapFocus(event);
    });

    document.addEventListener("cart:updated", () => {
      updateCounts();
      if (state.drawerOpen) renderDrawer();
    });

    $$("[data-drawer-link]").forEach((link) => {
      link.addEventListener("click", () => {
        closeCart();
      });
    });

    $$("[data-year]").forEach((el) => { el.textContent = String(new Date().getFullYear()); });
    updateCounts();
  }

  async function init() {
    initChrome();
    try {
      const menu = await loadMenu();
      const config = await loadConfig();
      applyShop(menu.shop);
      renderPopular(menu);
      renderCleanMenu(menu);
      renderFooterHours(menu.shop);
      if (config && config.demo) $$("[data-demo-note]").forEach((el) => el.classList.add("is-visible"));
      document.dispatchEvent(new CustomEvent("shop:ready", { detail: { menu, config } }));
    } catch (err) {
      console.error(err);
      $$("[data-menu-error]").forEach((el) => { el.hidden = false; });
      $$("[data-menu-loading]").forEach((el) => { el.hidden = true; });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.AY = {
    addItem,
    setQty,
    removeItem,
    clearCart,
    getCart,
    cartCount,
    cartTotal,
    formatMoney,
    openCart,
    closeCart,
    loadMenu,
    loadConfig,
    pickupDays,
    openState,
    amsterdamParts,
    zonedWallToUtc,
    icon,
    escapeHtml,
    showToast,
    syncCartWithMenu,
  };
})();
