# Teksten aanpassen

De website is geen WordPress-achtig systeem met een tekst-editor. Je past de teksten aan in de bestanden zelf. Dat klinkt technisch, maar voor gewone teksten is het vooral: het juiste bestand openen, de tekst zoeken en vervangen.

> **Belangrijk:** bewerk altijd de map `aydoner-site` — dat is de map waar de server uit draait. Dus niet de uitgepakte kopie in `aydoner-share`.

## 1. Eerst even veilig

Maak voordat je iets aanpast een kopie van de hele map `aydoner-site`. bijvoorbeeld:

```bash
cp -R aydoner-site aydoner-site-backup
```

Gaat er iets mis? Zet de backup terug.

## 2. Welk bestand?

| Wat je wilt aanpassen | Bestand |
|---|---|
| Homepage ontwerp 1 (Signature) | `public/index.html` |
| Homepage ontwerp 2 (Fresh) | `public/variant-2.html` |
| Homepage ontwerp 3 (Clean) | `public/variant-3.html` |
| Menupagina | `public/menu.html` |
| Afrekenpagina | `public/checkout.html` |
| Contactpagina | `public/contact.html` |
| Privacyverklaring | `public/privacy.html` |
| Voorwaarden | `public/voorwaarden.html` |
| Keukendashboard | `public/admin.html` |
| Menu, prijzen, openingstijden, adres en telefoon | `data/menu.json` |

De footer staat in meerdere HTML-bestanden. Pas je de footer aan? Doe dat dan in het bestand van het ontwerp dat jullie kiezen (en eventueel in `menu.html`, `contact.html`, enz.).

## 3. Een tekst op een pagina aanpassen

1. Open de map `aydoner-site/public`.
2. Rechtermuisknop op bijvoorbeeld `index.html` → **Openen met** → **TextEdit** of **Visual Studio Code**.  
   Dubbelklikken opent de pagina in de browser; dat is niet de bedoeling.
3. Zoek met **Cmd + F** naar een stukje tekst dat je op de site ziet, bijvoorbeeld `Voor het`.
4. Pas alleen de tekst tussen de tags aan. Laat de tags, aanhalingstekens en `class`-namen staan.

Voorbeeld in `index.html`:

```html
<h1 class="hero-title">Voor het<br><span class="accent">heerlijkste</span><br>eten.</h1>
```

Wil je daar “Het lekkerste eten van Hoofddorp” van maken? Dan wordt het bijvoorbeeld:

```html
<h1 class="hero-title">Het lekkerste<br><span class="accent">eten</span><br>van Hoofddorp.</h1>
```

De `<br>` is een regelafbreking. De `<span class="accent">` maakt een woord rood. Die mag je laten staan.

5. Sla op met **Cmd + S**.
6. Ververs de website in je browser met **Cmd + Shift + R**.

## 4. Menu, prijzen en openingstijden

Open `data/menu.json` in TextEdit of VS Code. Dit is geen HTML maar JSON. Elk product ziet er zo uit:

```json
{
  "id": "broodje-kip-doner",
  "name": "Broodje Kip Döner",
  "desc": "Zacht broodje met kipdöner, sla, tomaat, ui en saus.",
  "price": 895
}
```

- `name` is de naam op de menukaart.
- `desc` is de korte omschrijving.
- `price` is de prijs in **centen**: `895` = € 8,95.
- Laat komma's, aanhalingstekens en accolades staan.

Controleer daarna of het bestand nog geldig is:

```bash
python3 -m json.tool data/menu.json
```

Krijg je geen foutmelding? Dan is het goed. **Herstart daarna de server** (zie stap 6), anders blijft de oude menukaart in het geheugen staan.

De openingstijden staan op twee plekken:

- In `data/menu.json` onder `shop.week`: dit bepaalt de online openingstijden en de ophaaltijden.
- In de zichtbare tabellen op de homepages, contactpagina en in de footer: zoek in de HTML-bestanden naar bijvoorbeeld `10:00` en pas die regels ook aan.

Het adres en telefoonnummer staan in `data/menu.json` onder `shop`. Een deel van de site vult die automatisch in. De vaste teksten in de topbar en footer kun je met de zoekfunctie vinden en aanpassen.

## 5. Veelgemaakte fouten

- **Niet** de CSS (`style.css`) of JavaScript-bestanden aanpassen voor gewone teksten.
- Geen `<` of `>` weghalen.
- Een `&` in HTML schrijf je als `&amp;`.
- Geen `class="..."`, `id="..."` of `href="..."` veranderen als je alleen tekst wilt aanpassen.
- Na het aanpassen van `menu.json` de server herstarten.
- Bewerk de map `aydoner-site`, niet de uitgepakte zip.

## 6. Server opnieuw starten

Als de server al draait: stop hem met **Ctrl + C** in de terminal en start opnieuw:

```bash
cd aydoner-site
python3 server.py
```

Daarna is de site weer bereikbaar op `http://localhost:8000`. Staat de tijdelijke demo-link aan? Die blijft werken zolang de tunnel en de server draaien.

## 7. Hulp nodig?

Wil je liever dat ik het aanpas? Stuur dan:

- de huidige tekst;
- de nieuwe tekst;
- op welke pagina of welk ontwerp het staat.

Dan pas ik het voor je aan. Als je wilt, kan ik later ook een eenvoudige tekstbeheerder maken, zodat je teksten in een formulier kunt aanpassen zonder bestanden te openen.
