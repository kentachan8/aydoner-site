/* Afrekenen */
(function () {
  "use strict";

  const state = {
    menu: null,
    config: null,
    days: [],
    selectedDay: null,
    selectedSlot: null,
    initialized: false,
    submitting: false,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function dayLabel(day) {
    if (day.isToday) return "Vandaag";
    if (day.isTomorrow) return "Morgen";
    return day.weekdayName.charAt(0).toUpperCase() + day.weekdayName.slice(1);
  }

  function shortDayLabel(day) {
    if (day.isToday) return "Vandaag";
    if (day.isTomorrow) return "Morgen";
    return day.weekdayShort;
  }

  function longLabel(day, time) {
    return `${dayLabel(day)} ${day.dayNumber} ${day.monthName}, ${time}`;
  }

  function itemCount() {
    return window.AY.getCart().reduce((sum, line) => sum + line.qty, 0);
  }

  function renderSummary() {
    const cart = window.AY.getCart();
    const itemsHost = $("#summary-items");
    if (!itemsHost) return;
    if (!cart.length) {
      itemsHost.innerHTML = '<p class="summary-line"><span>Je mandje is leeg.</span></p>';
      $$("[data-pay-button]").forEach((button) => { button.disabled = true; });
      return;
    }
    itemsHost.innerHTML = cart.map((line) => `
      <div class="summary-line">
        <span><span class="qty-x">${line.qty}×</span> ${window.AY.escapeHtml(line.name)}</span>
        <span>${window.AY.formatMoney(line.priceCents * line.qty)}</span>
      </div>`).join("");
    const total = window.AY.cartTotal();
    $("#summary-total").textContent = window.AY.formatMoney(total);
    $("#summary-subtotal").textContent = window.AY.formatMoney(total);
    const count = itemCount();
    $("#summary-count").textContent = `${count} ${count === 1 ? "product" : "producten"}`;
    $$("[data-pay-button]").forEach((button) => {
      button.disabled = state.submitting || total === 0;
      const label = button.querySelector("[data-pay-label]");
      if (label) label.textContent = `Betaal ${window.AY.formatMoney(total)}`;
    });
    updateSummaryPickup();
  }

  function updateSummaryPickup() {
    const host = $("#summary-pickup");
    if (!host) return;
    if (state.selectedDay && state.selectedSlot) {
      host.innerHTML = `${window.AY.icon("clock")}<span>Ophalen: <strong>${window.AY.escapeHtml(longLabel(state.selectedDay, state.selectedSlot.time))}</strong><br>${window.AY.escapeHtml(state.menu.shop.street)}, ${window.AY.escapeHtml(state.menu.shop.city)}</span>`;
    } else {
      host.innerHTML = `${window.AY.icon("clock")}<span>Kies hiernaast je ophaaldag en -tijd.</span>`;
    }
  }

  function renderPickup() {
    const daysHost = $("#day-chips");
    const timesHost = $("#time-grid");
    if (!daysHost || !timesHost) return;
    state.days = window.AY.pickupDays(state.menu.shop, 7);
    const available = state.days.filter((day) => day.slots.length);

    if (!available.length) {
      daysHost.innerHTML = "";
      timesHost.innerHTML = '<div class="time-empty">Er zijn de komende dagen geen ophaaltijden beschikbaar. Bel ons om iets af te spreken.</div>';
      $$("[data-pay-button]").forEach((button) => { button.disabled = true; });
      return;
    }

    daysHost.innerHTML = state.days.map((day, index) => `
      <button type="button" class="day-chip${day.slots.length ? "" : " is-disabled"}" data-day-index="${index}" ${day.slots.length ? "" : "disabled"}>
        <strong>${window.AY.escapeHtml(shortDayLabel(day))}</strong>
        <span>${day.dayNumber} ${window.AY.escapeHtml(day.monthShort)}</span>
      </button>`).join("");

    const firstDay = available[0];
    selectDay(firstDay, true);

    daysHost.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-day-index]");
      if (!chip || chip.disabled) return;
      const day = state.days[Number(chip.getAttribute("data-day-index"))];
      if (day) selectDay(day, true);
    });
  }

  function selectDay(day, autoSelectTime) {
    state.selectedDay = day;
    state.selectedSlot = null;
    $$("[data-day-index]").forEach((chip) => {
      const index = Number(chip.getAttribute("data-day-index"));
      chip.classList.toggle("is-active", state.days[index] === day);
    });
    renderTimes(day, autoSelectTime);
    updateSummaryPickup();
  }

  function renderTimes(day, autoSelectTime) {
    const host = $("#time-grid");
    if (!host) return;
    if (!day.slots.length) {
      host.innerHTML = '<div class="time-empty">Geen tijden meer beschikbaar op deze dag. Kies een andere dag.</div>';
      return;
    }
    host.innerHTML = day.slots.map((slot) => `
      <button type="button" class="time-slot" data-time-slot="${window.AY.escapeHtml(slot.iso)}" data-time="${window.AY.escapeHtml(slot.time)}">${window.AY.escapeHtml(slot.time)}</button>`).join("");
    if (autoSelectTime) selectSlot(day.slots[0]);
  }

  function selectSlot(slot) {
    state.selectedSlot = slot;
    $$("[data-time-slot]").forEach((button) => {
      button.classList.toggle("is-active", button.getAttribute("data-time-slot") === slot.iso);
    });
    const hidden = $("#pickup-value");
    if (hidden) hidden.value = slot.iso;
    const field = $("#pickup-field");
    if (field) field.classList.remove("has-error");
    const timeError = $("#pickup-error");
    if (timeError) timeError.style.display = "none";
    updateSummaryPickup();
  }

  function wireTimeGrid() {
    const host = $("#time-grid");
    if (!host) return;
    host.addEventListener("click", (event) => {
      const button = event.target.closest("[data-time-slot]");
      if (!button || !state.selectedDay) return;
      const slot = state.selectedDay.slots.find((entry) => entry.iso === button.getAttribute("data-time-slot"));
      if (slot) selectSlot(slot);
    });
  }

  function clearError(field) {
    if (!field) return;
    field.classList.remove("has-error");
    const input = field.querySelector("input, textarea");
    if (input) input.removeAttribute("aria-invalid");
  }

  function setError(field, message) {
    if (!field) return;
    field.classList.add("has-error");
    const error = field.querySelector(".error-text");
    if (error) error.textContent = message;
    const input = field.querySelector("input, textarea");
    if (input) input.setAttribute("aria-invalid", "true");
  }

  function validate() {
    const form = $("#checkout-form");
    let firstInvalid = null;
    const name = $("#name");
    const phone = $("#phone");
    const email = $("#email");
    const terms = $("#terms");
    const pickupField = $("#pickup-field");

    [name, phone, email].forEach((input) => clearError(input.closest(".field")));
    clearError(terms.closest(".field"));
    if (pickupField) pickupField.classList.remove("has-error");

    if (!name.value.trim() || name.value.trim().length < 2) {
      setError(name.closest(".field"), "Vul je voornaam in.");
      firstInvalid = firstInvalid || name;
    }
    const digits = phone.value.replace(/\D/g, "");
    if (!/^[0-9+()\s.-]+$/.test(phone.value.trim()) || digits.length < 7) {
      setError(phone.closest(".field"), "Vul een geldig telefoonnummer in.");
      firstInvalid = firstInvalid || phone;
    }
    if (email.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.value.trim())) {
      setError(email.closest(".field"), "Vul een geldig e-mailadres in of laat het leeg.");
      firstInvalid = firstInvalid || email;
    }
    if (!state.selectedSlot) {
      if (pickupField) pickupField.classList.add("has-error");
      const timeError = $("#pickup-error");
      if (timeError) timeError.style.display = "block";
      firstInvalid = firstInvalid || $("#day-chips");
    } else {
      const timeError = $("#pickup-error");
      if (timeError) timeError.style.display = "none";
    }
    if (!terms.checked) {
      setError(terms.closest(".field"), "Je moet akkoord gaan met de voorwaarden.");
      firstInvalid = firstInvalid || terms;
    }
    if (firstInvalid) {
      firstInvalid.focus({ preventScroll: true });
      const panel = firstInvalid.closest(".panel") || firstInvalid;
      panel.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
  }

  function showAlert(message) {
    const alert = $("#checkout-error");
    if (!alert) return;
    const text = alert.querySelector("[data-alert-text]");
    if (text) text.textContent = message;
    alert.classList.add("is-visible");
    alert.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function hideAlert() {
    const alert = $("#checkout-error");
    if (alert) alert.classList.remove("is-visible");
  }

  async function submit(event) {
    event.preventDefault();
    if (state.submitting) return;
    hideAlert();
    const cart = window.AY.getCart();
    if (!cart.length) {
      showAlert("Je mandje is leeg. Kies eerst iets uit het menu.");
      return;
    }
    if (!validate()) return;
    if (state.config && state.config.maxOrderCents && window.AY.cartTotal() > state.config.maxOrderCents) {
      showAlert("Het bedrag is te hoog voor een online bestelling. Bel ons even voor een grote bestelling.");
      return;
    }

    state.submitting = true;
    const buttons = $$("[data-pay-button]");
    buttons.forEach((button) => {
      button.disabled = true;
      button.classList.add("is-loading");
      const label = button.querySelector("[data-pay-label]");
      if (label) label.textContent = "Bezig met betalen…";
    });

    const payload = {
      items: cart.map((line) => ({ id: line.id, qty: line.qty })),
      pickup: state.selectedSlot.iso,
      name: $("#name").value.trim(),
      phone: $("#phone").value.trim(),
      email: $("#email").value.trim(),
      notes: $("#notes").value.trim(),
      paymentMethod: ($('input[name="payment"]:checked') || {}).value || "ideal",
      terms: $("#terms").checked,
      company: $("#company") ? $("#company").value : "",
    };

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "De bestelling kon niet worden geplaatst. Probeer het opnieuw.");
      }
      sessionStorage.setItem("aydoner_pending_order", JSON.stringify({
        id: data.orderId,
        token: data.token,
        at: Date.now(),
      }));
      window.location.href = data.checkoutUrl;
    } catch (error) {
      state.submitting = false;
      buttons.forEach((button) => {
        button.disabled = false;
        button.classList.remove("is-loading");
        const total = window.AY.cartTotal();
        const label = button.querySelector("[data-pay-label]");
        if (label) label.textContent = `Betaal ${window.AY.formatMoney(total)}`;
      });
      showAlert(error.message || "Er ging iets mis. Probeer het opnieuw.");
    }
  }

  function toggleEmptyState() {
    const empty = $("#checkout-empty");
    const content = $("#checkout-content");
    const hasItems = window.AY.getCart().length > 0;
    if (empty) empty.hidden = hasItems;
    if (content) content.hidden = !hasItems;
    if (!hasItems) {
      $$("[data-pay-button]").forEach((button) => { button.disabled = true; });
    }
  }

  function onReady(menu, config) {
    if (state.initialized) return;
    state.initialized = true;
    state.menu = menu;
    state.config = config || {};
    toggleEmptyState();
    if (config && config.demo) {
      $$("[data-demo-note]").forEach((el) => el.classList.add("is-visible"));
    }
    const form = $("#checkout-form");
    if (form) form.addEventListener("submit", submit);
    $$("input, textarea").forEach((input) => {
      input.addEventListener("input", () => clearError(input.closest(".field")));
    });
    const terms = $("#terms");
    if (terms) terms.addEventListener("change", () => clearError(terms.closest(".field")));
    if (!window.AY.getCart().length) return;
    renderSummary();
    renderPickup();
    state.pickupRendered = true;
  }

  async function init() {
    wireTimeGrid();
    toggleEmptyState();
    try {
      const menu = await window.AY.loadMenu();
      const config = await window.AY.loadConfig();
      onReady(menu, config);
    } catch (error) {
      showAlert("Het menu kon niet worden geladen. Herlaad de pagina of bel ons.");
    }
  }

  document.addEventListener("shop:ready", (event) => {
    onReady(event.detail.menu, event.detail.config);
  });
  document.addEventListener("cart:updated", () => {
    if (!state.initialized) return;
    toggleEmptyState();
    if (window.AY.getCart().length) {
      renderSummary();
      if (!state.pickupRendered) {
        renderPickup();
        state.pickupRendered = true;
      }
    }
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "aydoner_cart_v1") {
      toggleEmptyState();
      renderSummary();
    }
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
