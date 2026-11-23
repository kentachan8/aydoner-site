# Teksten en menu aanpassen

Deze site is statische HTML. Je hebt geen server, database of buildstap nodig: pas een bestand aan, ververs de browser en klaar.

---

## Waar staat welke tekst?

| Wat | Bestand |
|---|---|
| Homepage | `public/index.html` |
| Menu en prijzen | `public/menu/index.html` |
| Contact en veelgestelde vragen | `public/contact/index.html` |
| Privacyverklaring | `public/privacy/index.html` |
| Voorwaarden | `public/voorwaarden/index.html` |
| 404-pagina | `public/404.html` |
| Openingstijden en telefoon (JS) | `public/assets/js/config.js` |
| Kleuren, letters, afstanden | `public/assets/css/style.css` |

De gedeelde header en footer staan in elk HTML-bestand. Pas je bijvoorbeeld het adres aan? Doe dat dan in de footer van alle pagina's, in de contactpagina en in de JSON-LD bovenin de homepage.

---

## Menu aanpassen

Open `public/menu/index.html`. Elk gerecht is een `<li>`:

```html
<li class="menu-item" data-menu-item data-search="kip doner broodje populair">
  <div class="menu-item__head">
    <h3 class="menu-item__name">Kip döner <span class="tag tag--populair">Populair</span></h3>
    <span class="menu-item__price">€ 8,95</span>
  </div>
  <p class="menu-item__desc">Verse kipdöner, sla, tomaat, ui en knoflooksaus.</p>
</li>
```

- **Naam:** tussen `<h3>` en de tag.
- **Prijs:** tussen `<span class="menu-item__price">` en `</span>`.
- **Omschrijving:** tussen `<p class="menu-item__desc">` en `</p>`.
- **Zoeken:** `data-search` moet de naam, omschrijving en tags bevatten, zonder hoofdletters of accenten. Anders vindt de zoeker het gerecht niet.
- **Tag:** `<span class="tag tag--vega">Vega</span>` of `tag--pittig`, `tag--populair`. Laat de tag weg als hij niet nodig is.
- **Nieuw gerecht:** kopieer een bestaand `<li>`-blok en pas alles aan.
- **Gerecht weg:** verwijder het hele `<li>`-blok.

Werk ook het aantal gerechten bij:

- in de menukop staat “33 gerechten”;
- de zoeker telt zelf, maar de vaste tekst moet kloppen.

### Categorieën

Elke categorie is een `<section class="menu-section" id="...">` met een `<h2>`. De knoppenbalk bovenaan linkt naar die id's. Voeg je een categorie toe, maak dan ook een link:

```html
<a href="#nieuwe-categorie" data-menu-nav>Nieuwe categorie</a>
```

---

## Openingstijden

Er zijn twee plekken nodig:

1. **`public/assets/js/config.js`** — voor “Nu open” en “opent om …”.
2. **De zichtbare HTML** — footer, homepage en contactpagina.

De indeling is:

```js
hours: {
  0: ["12:00", "20:30"], // zondag
  1: ["10:00", "20:30"], // maandag
  2: ["10:00", "20:30"],
  3: ["10:00", "20:30"],
  4: ["10:00", "20:30"],
  5: ["10:00", "20:30"],
  6: ["10:00", "20:30"]  // zaterdag
}
```

Gebruik vier cijfers en een dubbele punt. De site rekent in de tijdzone `Europe/Amsterdam`, ook als de bezoeker in het buitenland zit.

---

## Telefoonnummer en adres

Het telefoonnummer staat:

- in `config.js` als `phone` en `phoneHref`;
- in de topbar, footer, contactpagina en JSON-LD;
- in `tel:`-links door de hele site.

Het adres staat in de footer, op de contactpagina, in de homepage-JSON-LD en in de route-links. Als het adres wijzigt, moeten al die plekken mee.

---

## Foto's vervangen

- **Zaak:** `public/assets/img/shop-600.jpg` en `shop-600.webp` (600 px breed, 4:3). Er is ook een 400 px-versie voor mobiel.
- **Eigenaar:** `public/assets/img/shop-owner.jpg` en `.webp` (staand).
- **Social image:** `public/assets/img/og-image.jpg` (1200×630).
- **Logo:** `public/assets/img/logo-mark-red.png` en `public/assets/img/logo-mark-cream.png`.

Houd de bestandsnamen gelijk, dan hoef je geen HTML aan te passen. Comprimeer foto's naar WebP (kwaliteit 80) en houd een JPEG-fallback voor oudere browsers.

---

## SEO

Elke pagina heeft een `<title>`, meta description en canonical. Pas je de titel aan? Houd hem onder ~60 tekens en zet de belangrijkste zoekterm vooraan, bijvoorbeeld:

```html
<title>Döner Hoofddorp | AY Döner & Kebab</title>
```

De homepage bevat JSON-LD met het restaurant, adres, openingstijden en menu. Wijzig je openingstijden of adres? Werk dan ook de JSON-LD bij, anders ziet Google verouderde informatie.

Na een wijziging:

1. werk `lastmod` in `public/sitemap.xml` bij;
2. test de pagina lokaal;
3. deploy;
4. vraag Google Search Console om opnieuw te indexeren.

---

## Publiceren

1. Controleer lokaal via `cd public && python3 -m http.server 8000`.
2. Sleep de map `public/` naar Netlify, of push naar Git als de repository gekoppeld is.
3. Netlify gebruikt `public/` als publish-directory en leest `_headers`, `_redirects` en `netlify.toml`.

Er is geen `npm install`, geen build en geen server.

---

## Bestelpartner toevoegen

De site heeft geen eigen betalingen. Wil de zaak later online laten bestellen, gebruik dan een hosted partner zoals Sitedish. Zet de bestel-URL in `public/assets/js/config.js`:

```js
orderUrl: "https://www.sitedish.nl/jouw-zaak",
orderProvider: "Sitedish"
```

Alle knoppen met `data-order-cta` wijzigen dan automatisch naar “Bestel online”. Zie README.md voor de afweging en tarieven.
