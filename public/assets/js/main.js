/* AY Döner & Kebab — small, dependency-free site script. */
(function () {
  "use strict";

  var config = window.AY_CONFIG || {};
  var dayNames = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  var shortDays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  /* ---------- Helpers ---------- */
  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function normalize(value) {
    return (value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function minutes(time) {
    var parts = time.split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function clock(totalMinutes) {
    var h = Math.floor(totalMinutes / 60) % 24;
    var m = totalMinutes % 60;
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }

  function nowInAmsterdam() {
    var tz = config.timeZone || "Europe/Amsterdam";
    var date = new Date();
    var dayLabel = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(date);
    var timeLabel = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(date);
    return { day: shortDays[dayLabel], minutes: minutes(timeLabel) };
  }

  function nextOpening(day, currentMinutes) {
    for (var offset = 0; offset < 8; offset++) {
      var d = (day + offset) % 7;
      var schedule = config.hours && config.hours[d];
      if (!schedule) continue;
      var open = minutes(schedule[0]);
      var close = minutes(schedule[1]);
      if (offset === 0) {
        if (currentMinutes < open) return { day: d, offset: offset, open: open };
        if (currentMinutes < close) return null;
      } else {
        return { day: d, offset: offset, open: open };
      }
    }
    return null;
  }

  function relativeDay(offset) {
    if (offset === 0) return "vandaag";
    if (offset === 1) return "morgen";
    return dayNames[(nowInAmsterdam().day + offset) % 7];
  }

  /* ---------- Opening status ---------- */
  function renderStatus() {
    var nodes = $$("[data-status-text]");
    if (!nodes.length) return;
    var now = nowInAmsterdam();
    var schedule = config.hours && config.hours[now.day];
    var isOpen = false;
    var text = "";

    if (schedule) {
      var open = minutes(schedule[0]);
      var close = minutes(schedule[1]);
      if (now.minutes >= open && now.minutes < close) {
        isOpen = true;
        text = "Nu open · tot " + schedule[1];
      } else if (now.minutes < open) {
        text = "Gesloten · opent vandaag " + schedule[0];
      }
    }

    if (!isOpen && !text) {
      var next = nextOpening(now.day, now.minutes);
      text = next ? "Gesloten · opent " + relativeDay(next.offset) + " " + clock(next.open) : "Gesloten";
    }

    nodes.forEach(function (node) { node.textContent = text; });

    $$("[data-status-dot]").forEach(function (dot) {
      dot.classList.toggle("is-open", isOpen);
      dot.classList.toggle("is-closed", !isOpen);
    });

    var shortNodes = $$("[data-status-short]");
    shortNodes.forEach(function (node) { node.textContent = isOpen ? "Nu open" : "Gesloten"; });

    $$("[data-day]").forEach(function (row) {
      row.classList.toggle("is-today", Number(row.getAttribute("data-day")) === now.day);
    });
  }

  /* ---------- Optional online ordering ---------- */
  function setupOrdering() {
    var url = (config.orderUrl || "").trim();
    if (!/^https?:\/\//i.test(url)) return;

    $$("[data-order-cta]").forEach(function (link) {
      link.setAttribute("href", url);
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener noreferrer");
      var label = $("[data-order-label]", link);
      if (label) label.textContent = "Bestel online";
      else link.textContent = "Bestel online";
    });

    var provider = (config.orderProvider || "").trim();
    $$("[data-order-provider]").forEach(function (node) {
      node.textContent = provider ? " via " + provider : "";
    });

    $$("[data-order-online]").forEach(function (block) {
      block.hidden = false;
    });
  }

  /* ---------- Mobile navigation ---------- */
  function setupNav() {
    var toggle = $("[data-nav-toggle]");
    var nav = $("#site-nav");
    if (!toggle || !nav) return;

    function close() {
      document.body.classList.remove("nav-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Menu openen");
    }

    toggle.addEventListener("click", function () {
      var open = !document.body.classList.contains("nav-open");
      document.body.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Menu sluiten" : "Menu openen");
      if (open) {
        var first = nav.querySelector("a");
        if (first) first.focus();
      }
    });

    $$("a", nav).forEach(function (link) { link.addEventListener("click", close); });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && document.body.classList.contains("nav-open")) {
        close();
        toggle.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 900) close();
    });
  }

  /* ---------- Header shadow ---------- */
  function setupHeader() {
    var header = $("[data-header]");
    if (!header) return;
    function update() {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  /* ---------- Menu search ---------- */
  function setupMenuSearch() {
    var input = $("[data-menu-search]");
    if (!input) return;
    var sections = $$("[data-menu-section]");
    var items = $$("[data-menu-item]");
    var empty = $("#menu-empty");
    var count = $("#menu-count");
    var total = items.length;

    function apply() {
      var query = normalize(input.value);
      var visible = 0;

      sections.forEach(function (section) {
        var matches = 0;
        $$("[data-menu-item]", section).forEach(function (item) {
          var haystack = item.getAttribute("data-search") || normalize(item.textContent);
          var show = !query || haystack.indexOf(query) !== -1;
          item.hidden = !show;
          if (show) matches++;
        });
        section.hidden = matches === 0;
        visible += matches;
      });

      if (empty) empty.hidden = visible !== 0;
      if (count) {
        count.textContent = query
          ? visible + " van " + total + " gerechten gevonden"
          : "";
      }
    }

    input.addEventListener("input", apply);
    input.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        input.value = "";
        apply();
      }
    });
    apply();
  }

  /* ---------- Menu category scrollspy ---------- */
  function setupMenuNav() {
    var links = $$("[data-menu-nav] a");
    var sections = $$("[data-menu-section]");
    if (!links.length || !sections.length || !("IntersectionObserver" in window)) return;

    var map = {};
    links.forEach(function (link) {
      var id = (link.getAttribute("href") || "").replace("#", "");
      if (id) map[id] = link;
    });

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (link) { link.classList.remove("is-active"); });
        var active = map[entry.target.id];
        if (active) active.classList.add("is-active");
      });
    }, { rootMargin: "-140px 0px -62% 0px", threshold: 0 });

    sections.forEach(function (section) { observer.observe(section); });
  }

  /* ---------- Footer year ---------- */
  function setupYear() {
    $$("[data-year]").forEach(function (node) {
      node.textContent = String(new Date().getFullYear());
    });
  }

  /* ---------- Init ---------- */
  function init() {
    renderStatus();
    window.setInterval(renderStatus, 60000);
    setupOrdering();
    setupNav();
    setupHeader();
    setupMenuSearch();
    setupMenuNav();
    setupYear();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
