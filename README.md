# AY Döner & Kebab — website

Statische website voor **AY Döner & Kebab** aan het Genderenplein in Hoofddorp. Bezoekers bekijken het menu, openingstijden en contactgegevens en bestellen aan de counter. Er is geen server, database, winkelmandje of betaalflow nodig.

- **Live:** https://www.aydonerhoofddorp.nl
- **Hosting:** Netlify (statische bestanden uit `public/`)
- **Techniek:** HTML, CSS en een klein beetje vanilla JavaScript. Geen framework, geen buildstap, geen npm.

---

## 1. Lokaal bekijken

```bash
cd public
python3 -m http.server 8000
```

Open daarna:

- Homepage: http://localhost:8000/
- Menu: http://localhost:8000/menu/
- Contact: http://localhost:8000/contact/

`python3 -m http.server` is alleen bedoeld om te kijken en te testen. Voor productie gaat de inhoud van `public/` naar Netlify.

---

## 2. Wat zit erin?

| Pagina | Bestand | Doel |
|---|---|---|
| Homepage | `public/index.html` | Wie we zijn, populaire gerechten, openingstijden, route en counter-uitleg |
| Menu | `public/menu/index.html` | Volledig menu met zoeken en categorieën |
| Contact | `public/contact/index.html` | Adres, telefoon, openingstijden en veelgestelde vragen |
| Privacy | `public/privacy/index.html` | Privacyverklaring zonder bestellingen of betaalgegevens |
| Voorwaarden | `public/voorwaarden/index.html` | Voorwaarden voor deze informatieve website |
| 404 | `public/404.html` | Nette foutpagina |

Verder:

- `public/assets/css/style.css` — alle styling
- `public/assets/js/config.js` — telefoonnummer, openingstijden en optionele bestellink
- `public/assets/js/main.js` — openingstijden, mobiel menu, menuzoeker
- `public/assets/fonts/` — lokaal gehoste Bricolage Grotesque en Inter (geen Google Fonts)
- `public/assets/img/` — geoptimaliseerde foto's, logo's en social image
- `public/robots.txt`, `public/sitemap.xml`, `public/site.webmanifest`
- `public/_headers`, `public/_redirects`, `netlify.toml` — Netlify-configuratie
- `maybe/` — de twee niet-gekozen ontwerpen, bewaard voor later

Er is bewust **geen** `server.py`, `.env`, database, admin-dashboard of checkout meer. De oude server- en betaalbestanden zijn verwijderd.

---

## 3. Deployen op Netlify

### Optie A — handmatig

1. Ga naar [app.netlify.com](https://app.netlify.com/) en kies **Add new site → Deploy manually**.
2. Sleep de map `public/` naar Netlify.
3. Klaar. Netlify leest `_headers`, `_redirects` en `site.webmanifest` automatisch.

### Optie B — via Git

1. Koppel deze repository aan Netlify.
2. Build command: **leeg laten**.
3. Publish directory: **`public`**.
4. Deploy.

`netlify.toml` zet de publish-directory al goed. Er is geen buildstap.

> **Cache verversen:** CSS en JavaScript staan in de HTML met `?v=7`. Pas dat nummer in alle HTML-bestanden aan (bijvoorbeeld naar `?v=8`) wanneer je `style.css` of `main.js` wijzigt, anders kunnen bezoekers tot een week een oude versie zien.

### Eigen domein

Koppel `aydonerhoofddorp.nl` en `www.aydonerhoofddorp.nl` in Netlify en zet de DNS-records zoals Netlify aangeeft. Alle canonical-URL's, Open Graph-URL's, `sitemap.xml` en `robots.txt` gaan nu uit van `https://www.aydonerhoofddorp.nl/`. Gebruik je een ander domein? Vervang die URL dan in alle HTML-bestanden, `sitemap.xml` en `robots.txt`.

---

## 4. Menu aanpassen

Het menu staat **statisch** in `public/menu/index.html`. Zo blijft de site snel en werkt hij zonder JavaScript of server.

Een gerecht ziet er zo uit:

```html
<li class="menu-item" data-menu-item data-search="kip doner broodje populair">
  <div class="menu-item__head">
    <h3 class="menu-item__name">Kip döner <span class="tag tag--populair">Populair</span></h3>
    <span class="menu-item__price">€ 8,95</span>
  </div>
  <p class="menu-item__desc">Verse kipdöner, sla, tomaat, ui en knoflooksaus.</p>
</li>
```

Belangrijk:

- `data-search` bepaalt waarop de zoeker matcht. Zet daar de naam, omschrijving en tags in, zonder hoofdletters of accenten.
- Prijzen staan als `€ 8,95` in de HTML. Pas ze aan op de actuele menukaart en houd de counter gelijk.
- Nieuwe categorieën krijgen een `id` en een link in de categorienavigatie (`data-menu-nav`) op de menupagina.
- De tekst “33 gerechten” staat in de menukop en in de zoekresultaat-teller. Werk dat aantal bij als je gerechten toevoegt of verwijdert.
- Verwijder een gerecht? Haal het hele `<li>`-blok weg.

Het oude `data/menu.json` is verwijderd; er is nu één bron: de menupagina zelf.

---

## 5. Openingstijden en telefoonnummer

Er zijn twee plekken:

1. **`public/assets/js/config.js`** — hiermee berekent de site “Nu open” en de eerstvolgende openingstijd.
2. **De zichtbare HTML** — de tijden in de footer, op de homepage en op de contactpagina.

Pas beide aan, anders kan de statusafwijking ontstaan. Het telefoonnummer staat ook in `config.js` en in de `tel:`-links door de hele site.

```js
window.AY_CONFIG = {
  phone: "023 750 2793",
  phoneHref: "tel:+31237502793",
  orderUrl: "",
  orderProvider: "",
  hours: {
    0: ["12:00", "20:30"], // zondag
    1: ["10:00", "20:30"], // maandag
    // …
  },
  timeZone: "Europe/Amsterdam"
};
```

---

## 6. Online bestellen: liever een bestelpartner dan zelf bouwen

Deze website verkoopt niets en verwerkt geen betalingen. Dat is bewust:

- geen betaalgegevens, refunds of fraude-afhandeling;
- geen orderdatabase die onderhouden moet worden;
- geen koelkast- of voorraadlogica;
- de counter blijft de plek waar het eten wordt besteld.

Wil de zaak later toch online laten bestellen, gebruik dan een Nederlandse horecapartner in plaats van een eigen betaalflow. De site heeft daar al een schakelaar voor.

### Aanbevolen: Sitedish

[Sitedish](https://sitedish.nl/) is een Nederlands bestelplatform voor afhaal- en bezorgrestaurants, met iDEAL, creditcard en een eigen bestelpagina. Volgens de openbare tarieven (november 2026): **€ 1 per dag abonnement en € 0,30 per online bestelling**, zonder commissie per order. Controleer de actuele tarieven en voorwaarden voordat je iets afsluit.

**Waarom het past:** geen integratie nodig. Je krijgt een hosted bestelpagina; deze site linkt er alleen naartoe. De keuken ziet bestellingen in het Sitedish-dashboard. Geschikt voor afhalen en eventueel bezorgen.

### Alternatief: Foodticket

[Foodticket](https://www.foodticket.nl/) is een Nederlands kassasysteem met webshop, app en QR-bestellen, vanaf ongeveer **€ 1,50 per dag**. Interessant als de zaak ook een nieuwe kassa wil; voor alleen een bestellink is het meer dan nodig.

### Marketplace-alternatief: Thuisbezorgd

[Thuisbezorgd.nl](https://www.thuisbezorgd.nl/) geeft bereik, maar rekent commissie per order (vaak 13–30%). Gebruik het als extra kanaal, niet als vervanging van de eigen site.

### Bestellink aanzetten

Vraag de partner om de definitieve bestel-URL en zet die in `public/assets/js/config.js`:

```js
orderUrl: "https://www.sitedish.nl/jouw-zaak",
orderProvider: "Sitedish"
```

Daarna:

- veranderen alle knoppen met `data-order-cta` automatisch in “Bestel online”;
- pas je de teksten “Aan de counter” op de homepage en contactpagina aan, zodat ze niet tegenstrijdig worden;
- verschijnt het online-bestelblok op de homepage;
- opent de link in een nieuw tabblad met `rel="noopener"`;
- blijft de counter-uitleg staan.

Zonder `orderUrl` blijven alle knoppen naar bellen wijzen. Er is geen iframe, script of API van de partner nodig.

---

## 7. SEO en metadata

Elke pagina heeft:

- een unieke `<title>` en meta description in het Nederlands;
- een canonical-URL;
- Open Graph- en Twitter-metadata;
- `lang="nl"`, theme-color en een webmanifest;
- JSON-LD: `Restaurant` met adres, openingstijden, keuken, prijsindicatie en `hasMenu`, plus `WebSite`, `WebPage` en `BreadcrumbList` waar relevant;
- een `sitemap.xml` en `robots.txt`;
- een correcte 404-pagina met `noindex`.

De social image staat op `public/assets/img/og-image.jpg` (1200×630). Vervang hem gerust door een scherpere foto, maar houd de bestandsnaam en verhouding gelijk.

Na een wijziging:

1. werk `lastmod` in `public/sitemap.xml` bij;
2. vraag Google Search Console om opnieuw te indexeren;
3. test de structured data met de [Rich Results Test](https://search.google.com/test/rich-results).

---

## 8. Performance

- Geen framework, geen build, geen externe JavaScript of tracking.
- Lettertypen staan lokaal en worden met `font-display: swap` geladen.
- Foto's zijn verkleind en als WebP aangeboden, met JPEG-fallback.
- Boven de vouw worden alleen de twee gebruikte lettertypen en de CSS geladen.
- De menupagina is volledig statisch; zoeken gebeurt in de browser.
- Netlify serveert de site via HTTPS en een CDN. `_headers` regelt caching en basale beveiligingsheaders.

Tips bij het vervangen van foto's: minimaal 1200 px breed, liggend 4:3 voor de zaak, staand voor de eigenaar. Comprimeer naar WebP (kwaliteit ~80) en houd de bestandsnamen gelijk.

---

## 9. Structuur

```
.
├── public/
│   ├── index.html
│   ├── 404.html
│   ├── robots.txt
│   ├── sitemap.xml
│   ├── site.webmanifest
│   ├── _headers
│   ├── _redirects
│   ├── favicon.ico
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── apple-touch-icon.png
│   ├── menu/index.html
│   ├── contact/index.html
│   ├── privacy/index.html
│   ├── voorwaarden/index.html
│   └── assets/
│       ├── css/style.css
│       ├── js/config.js
│       ├── js/main.js
│       ├── fonts/
│       └── img/
├── maybe/
│   ├── variant-2.html
│   ├── variant-3.html
│   └── README.md
├── netlify.toml
├── README.md
├── START-HIER.txt
└── TEKSTEN-AANPASSEN.md
```

---

## 10. Gekozen ontwerp

Het gekozen ontwerp is **Fresh** (voorheen `variant-2`): licht crème, ronde vormen, Bricolage-typografie, echte foto's van de zaak en een warme rode accentkleur. Het is doorontwikkeld tot de huidige homepage.

De andere twee ontwerpen zijn niet verwijderd maar verplaatst naar `maybe/`:

- `maybe/variant-2.html` — Fresh, de basis van het huidige ontwerp
- `maybe/variant-3.html` — Clean, fotovrij met grote typografie

Zie `maybe/README.md` om ze lokaal te bekijken. Ze zijn gearchiveerd en worden niet door Netlify gepubliceerd.

---

## 11. Wat is er verwijderd?

- `server.py` en alle serverlogica (SQLite, Mollie, admin, pickup-slots, rate limiting)
- `.env.example` en alle betaalconfiguratie
- checkout, demo-betaalpagina, bedankpagina en keukendashboard
- winkelmandje en alle `localStorage`-code
- de oude JavaScript-bestanden en server-API's
- de drie oude ontwerpvarianten uit de publieke site (twee staan nu in `maybe/`)

De site is nu een statische menukaart met één duidelijke actie: **kom langs of bel de zaak**.
