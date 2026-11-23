/* Menupagina */
(function () {
  "use strict";

  const state = { menu: null, query: "" };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function tagMarkup(tags) {
    if (!tags || !tags.length) return "";
    return tags.map((tag) => {
      if (tag === "populair") return '<span class="tag tag--populair">Populair</span>';
      if (tag === "vega") return '<span class="tag tag--vega">Vega</span>';
      if (tag === "pittig") return '<span class="tag tag--pittig">Pittig</span>';
      return `<span class="tag">${window.AY.escapeHtml(tag)}</span>`;
    }).join("");
  }

  function controlMarkup(item) {
    const line = window.AY.getCart().find((entry) => entry.id === item.id);
    if (line && line.qty > 0) {
      return `<div class="qty" aria-label="Aantal ${window.AY.escapeHtml(item.name)}">
        <button type="button" data-qty-minus="${window.AY.escapeHtml(item.id)}" aria-label="Eén minder">${window.AY.icon("minus")}</button>
        <span>${line.qty}</span>
        <button type="button" data-qty-plus="${window.AY.escapeHtml(item.id)}" aria-label="Eén meer">${window.AY.icon("plus")}</button>
      </div>`;
    }
    return `<button class="add-btn" type="button" data-add-item="${window.AY.escapeHtml(item.id)}" aria-label="Voeg ${window.AY.escapeHtml(item.name)} toe aan mandje">${window.AY.icon("plus")}</button>`;
  }

  function render(menu) {
    const main = $("#menu-main");
    if (!main) return;
    main.innerHTML = (menu.categories || []).map((category) => `
      <section class="menu-category" id="cat-${window.AY.escapeHtml(category.id)}" data-category-section>
        <div class="menu-category__head">
          <div>
            <h2>${window.AY.escapeHtml(category.name)}</h2>
            ${category.note ? `<p>${window.AY.escapeHtml(category.note)}</p>` : ""}
          </div>
        </div>
        <div class="menu-list">
          ${category.items.map((item) => `
            <article class="menu-item" data-item data-search="${window.AY.escapeHtml((item.name + " " + (item.desc || "") + " " + category.name).toLowerCase())}">
              <div class="menu-item__top">
                <h3>${window.AY.escapeHtml(item.name)}</h3>
                <span class="price">${window.AY.formatMoney(item.price)}</span>
              </div>
              <p>${window.AY.escapeHtml(item.desc || "")}</p>
              <div class="menu-item__bottom">
                <div class="menu-item__tags">${tagMarkup(item.tags)}</div>
                <div data-item-controls="${window.AY.escapeHtml(item.id)}">${controlMarkup(item)}</div>
              </div>
            </article>`).join("")}
        </div>
      </section>`).join("") + `
      <div class="menu-bottom" data-menu-error hidden>
        <p>Het menu kon niet worden geladen. Herlaad de pagina of bel ons op <a data-shop-phone-link href="tel:+31237502793"><span data-shop-phone>023 750 2793</span></a>.</p>
      </div>`;

    const nav = $("#category-nav");
    if (nav) {
      nav.innerHTML = (menu.categories || []).map((category, index) => `
        <a href="#cat-${window.AY.escapeHtml(category.id)}" data-category-link="${window.AY.escapeHtml(category.id)}" class="${index === 0 ? "is-active" : ""}">${window.AY.escapeHtml(category.name)}</a>
      `).join("");
    }
    refreshControls();
    initScrollSpy();
  }

  function refreshControls() {
    $$("[data-item-controls]").forEach((host) => {
      const id = host.getAttribute("data-item-controls");
      const item = state.menu && state.menu.categories
        .flatMap((category) => category.items)
        .find((entry) => entry.id === id);
      if (item) host.innerHTML = controlMarkup(item);
    });
  }

  function normalize(text) {
    return text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function applyFilter(query) {
    state.query = normalize(query.trim());
    let visible = 0;
    $$("[data-category-section]").forEach((section) => {
      let categoryVisible = 0;
      $$("[data-item]", section).forEach((item) => {
        const haystack = normalize(item.getAttribute("data-search") || "");
        const match = !state.query || haystack.includes(state.query);
        item.hidden = !match;
        if (match) {
          visible += 1;
          categoryVisible += 1;
        }
      });
      section.hidden = categoryVisible === 0;
    });
    const empty = $("#menu-empty");
    if (empty) empty.classList.toggle("is-visible", visible === 0);
    const nav = $("#category-nav");
    if (nav) nav.style.opacity = state.query ? "0.4" : "1";
  }

  function initScrollSpy() {
    const sections = $$("[data-category-section]");
    const links = $$("[data-category-link]");
    if (!sections.length || !links.length) return;
    let ticking = false;

    function update() {
      ticking = false;
      if (state.query) return;
      const offset = 160;
      let active = sections[0];
      sections.forEach((section) => {
        if (section.getBoundingClientRect().top <= offset) active = section;
      });
      links.forEach((link) => {
        const isActive = link.getAttribute("data-category-link") === active.id.replace("cat-", "");
        link.classList.toggle("is-active", isActive);
        if (isActive && window.innerWidth < 760) {
          link.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
        }
      });
    }

    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  function wireSearch() {
    const input = $("#menu-search");
    if (!input) return;
    let timer = null;
    input.addEventListener("input", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => applyFilter(input.value), 90);
    });
    input.addEventListener("search", () => applyFilter(input.value));
  }

  function init() {
    wireSearch();
    document.addEventListener("cart:updated", refreshControls);
    document.addEventListener("shop:ready", (event) => {
      state.menu = event.detail.menu;
      render(state.menu);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
