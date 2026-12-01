/* --------------------------------------------------------------------------
   AY Döner & Kebab — site config
   Edit this file for opening hours and the optional online ordering link.
   No build step: save, commit, deploy.
   -------------------------------------------------------------------------- */

window.AY_CONFIG = {
  phone: "023 750 2793",
  phoneHref: "tel:+31237502793",

  /* Optional: third-party ordering page (for example Sitedish).
     Leave empty ("") to keep every order button on "Bel ons".
     When set, all [data-order-cta] buttons link here and the online-order
     block on the homepage becomes visible. */
  orderUrl: "",
  orderProvider: "",

  /* 0 = Sunday ... 6 = Saturday. Times are local Amsterdam time. */
  hours: {
    0: ["12:00", "20:30"],
    1: ["10:00", "20:30"],
    2: ["10:00", "20:30"],
    3: ["10:00", "20:30"],
    4: ["10:00", "20:30"],
    5: ["10:00", "20:30"],
    6: ["10:00", "20:30"]
  },

  timeZone: "Europe/Amsterdam"
};
