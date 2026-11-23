/* Demo-betaalpagina (alleen zonder Mollie-sleutel) */
(function () {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const orderId = params.get("order");
  const token = params.get("token");
  const $ = (sel) => document.querySelector(sel);
  const money = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
  let order = null;

  function formatMoney(cents) {
    return money.format((Number(cents) || 0) / 100).replace(/\u00a0/g, " ");
  }

  function showError(message) {
    const error = $("#demo-error");
    if (error) {
      error.hidden = false;
      error.classList.add("is-visible");
      error.textContent = message;
    }
    const pay = $("#demo-pay");
    if (pay) pay.disabled = true;
  }

  async function load() {
    if (!orderId || !token) {
      showError("Deze betaallink is niet compleet.");
      return;
    }
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`, {
        headers: { Accept: "application/json" },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Bestelling niet gevonden.");
      if (!data.demo) {
        showError("Deze demo-betaalpagina is niet beschikbaar.");
        return;
      }
      order = data.order;
      if (order.status === "paid" || order.status === "picked_up") {
        window.location.replace(`/bedankt?order=${encodeURIComponent(orderId)}&token=${encodeURIComponent(token)}`);
        return;
      }
      if (order.status !== "open") {
        showError("Deze bestelling kan niet meer worden betaald.");
        return;
      }
      const amount = $("#demo-amount");
      if (amount) amount.textContent = formatMoney(order.totalCents);
      const description = $("#demo-desc");
      if (description) description.textContent = `AY Döner bestelling ${order.id}`;
      const isCard = order.paymentMethod === "creditcard";
      const method = $("#demo-method");
      if (method) method.textContent = isCard ? "Creditcard · Demo" : "iDEAL · Demo";
      const bank = $("#demo-bank");
      if (bank) bank.textContent = isCard ? "Creditcard · Demo" : "iDEAL · ABN AMRO";
      const pay = $("#demo-pay");
      if (pay) {
        pay.disabled = false;
        pay.textContent = `Betaal ${formatMoney(order.totalCents)}`;
      }
      const cancel = $("#demo-cancel");
      if (cancel) cancel.href = "/bestellen";
    } catch (error) {
      showError(error.message || "Kon de bestelling niet laden.");
    }
  }

  async function pay() {
    const button = $("#demo-pay");
    if (!button || !order) return;
    button.disabled = true;
    button.textContent = "Bezig…";
    try {
      const response = await fetch("/api/mock/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ orderId: order.id, token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "De demo-betaling is mislukt.");
      window.location.href = `/bedankt?order=${encodeURIComponent(order.id)}&token=${encodeURIComponent(token)}`;
    } catch (error) {
      button.disabled = false;
      button.textContent = `Betaal ${formatMoney(order.totalCents)}`;
      showError(error.message || "De demo-betaling is mislukt.");
    }
  }

  function init() {
    const button = $("#demo-pay");
    if (button) button.addEventListener("click", pay);
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
