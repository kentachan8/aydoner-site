# AY Döner & Kebab — nieuwe website met vooraf bestellen

> **Samenwerken via GitHub?** Lees `GITHUB-STAPPENPLAN.md`. Daarin staat stap voor stap hoe je de website op GitHub zet en je vriend toegang geeft.
>
> **Zelf teksten aanpassen?** Lees `TEKSTEN-AANPASSEN.md`.

Een complete, eigen website voor AY Döner & Kebab aan het Genderenplein in Hoofddorp. Klanten kunnen het menu bekijken, een ophaaltijd kiezen, vooraf betalen met iDEAL of creditcard en hun bestelling ophalen. De zaak ziet alle bestellingen binnenkomen in een eigen keukendashboard.

De site draait op **alleen Python 3.11 of nieuwer** — geen Node, geen database-server, geen pip-installaties.

---

## 1. Snel starten

```bash
cd aydoner-site
python3 server.py
```

Open daarna:

- Website: http://localhost:8000
- Admin: http://localhost:8000/admin

Zonder `.env` start de site in **demo-modus**. Betalingen worden dan nagebootst op een aparte demo-betaalpagina. Er wordt niets afgeschreven.

Het admin-wachtwoord wordt bij de eerste start willekeurig aangemaakt en in de terminal getoond. Stel het daarna in via `.env`:

```bash
cp .env.example .env
# pas ADMIN_PASSWORD aan
```

---

## 2. De drie ontwerpen

Er zijn drie homepage-ontwerpen gemaakt, zodat je vriend kan kiezen:

| Ontwerp | URL | Stijl |
|---|---|---|
| 1. Signature | `/` | Donker, warm, met de bestaande foto van de zaak in een fotolijst. |
| 2. Fresh | `/variant-2` | Licht en fris, ronde vormen, Bricolage-typografie, foto's van de zaak. |
| 3. Clean | `/variant-3` | Fotovrij, grote typografie en een illustratie. Met duidelijke fotoplekken als voorbeeld voor later. |

Alle drie gebruiken hetzelfde menu, winkelmandje en betaalproces. De menupagina, checkout en het admin-dashboard zijn gedeeld.

**Een ontwerp de standaard maken:** kopieer het gekozen bestand naar `public/index.html` (maak eerst een kopie van het oude `index.html` als je wil vergelijken) en pas de links in de footer aan. Of vraag een ontwikkelaar om de route `/` naar het gewenste bestand te laten wijzen.

De "Ontwerp: 1 · 2 · 3"-linkjes staan alleen in de footer van de drie homepages. Die kun je verwijderen zodra de keuze is gemaakt.

De twee variantpagina's hebben `noindex` gekregen, zodat zoekmachines niet drie bijna-identieke homepages indexeren. Kies je ontwerp 2 of 3 als definitieve homepage? Verwijder dan de regel `<meta name="robots" content="noindex, follow">` uit dat bestand, vervang de links naar `/variant-2` of `/variant-3` (in het logo en de footer) door `/`, en verwijder de ontwerp-linkjes in de footer. Kopieer het bestand daarna naar `public/index.html`.

---

## 3. Wat zit erin?

- **Volledig menu** met alle producten en prijzen van de huidige menukaart.
- **Winkelmandje** dat bewaard blijft tussen pagina's (localStorage).
- **Ophaalmoment kiezen**: 7 dagen vooruit, rekening houdend met openingstijden, 20 minuten voorbereidingstijd en 15-minutenblokken.
- **Vooraf betalen** via Mollie (iDEAL en creditcard), met een demo-modus om alles zonder account te testen.
- **Bestelbevestiging** met ordernummer, ophaaltijd, betaalstatus, agenda-knop en route.
- **Keukendashboard** op `/admin`: bestellingen per dag, omzet, te bereiden producten, geluidssignaal bij nieuwe betaalde bestellingen, keukenbon printen en afvinken.
- **Beveiliging**: prijzen worden server-side berekend, betaalstatus wordt bij Mollie gecontroleerd, bestellingen hebben een geheime statuslink, rate limiting en een honeypot tegen bots.
- **Privacy en voorwaarden** pagina's, plus een 12-maanden bewaartermijn voor bestelgegevens.
- **Lokale fonts en icons** — geen externe trackers of cookiebanner nodig.
- **Responsive** voor telefoon, tablet en desktop.

---

## 4. Echte betalingen aanzetten (Mollie)

1. Maak een account aan op [mollie.com](https://www.mollie.com) en rond de bedrijfsgegevens af.
2. Zet in het Mollie-dashboard iDEAL en creditcard aan.
3. Kopieer `.env.example` naar `.env`.
4. Vul in:
   ```env
   MOLLIE_API_KEY=test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   PUBLIC_BASE_URL=https://www.aydonerhoofddorp.nl
   ADMIN_PASSWORD=kies-een-sterk-wachtwoord
   ```
5. Zet de site op een server met **HTTPS** (Mollie heeft een publieke webhook-URL nodig). Zie sectie 7.
6. Test met een Mollie **test key** (`test_...`). Gebruik in de Mollie checkout de testbetaalmethode. Bestellingen komen gewoon in het dashboard.
7. Werkt alles? Vervang de test key door de **live key** (`live_...`).

Zonder `MOLLIE_API_KEY` blijft de demo-modus actief. Je kunt die ook geforceerd aanzetten met `DEMO_MODE=1`.

> Let op: de volledige demo-flow is getest, en de server kan met Mollie communiceren. Een geslaagde **echte** testbetaling is niet gedaan, omdat daar een Mollie-account en test key voor nodig zijn. Doorloop stap 6 daarom altijd zelf voordat je op live zet.

### Belangrijk voor de webhook

- `PUBLIC_BASE_URL` moet de echte, publiek bereikbare HTTPS-URL zijn.
- De webhook is `https://jouwdomein.nl/api/webhook/mollie`.
- De betaalstatus wordt ook opgehaald wanneer de klant terugkomt op de bedankpagina. Een webhook-vertraging is dus niet erg.
- Bij een test op localhost kan Mollie de webhook niet bereiken. De terugkeer naar de bedankpagina werkt wel; de status wordt dan direct bij Mollie opgevraagd.

### Terugbetalingen

Terugbetalen doe je in het Mollie-dashboard. De website heeft bewust geen "geld terug"-knop; dat voorkomt fouten en is voor een kleine zaak overzichtelijker.

---

## 5. Menu en prijzen aanpassen

Alle producten staan in **`data/menu.json`**. Dit bestand wordt door zowel de website als de server gebruikt, dus prijzen kunnen niet client-side worden gemanipuleerd.

Belangrijk:

- Prijzen staan in **centen**: `895` = € 8,95.
- Een product heeft een unieke `id`, een `name`, een `desc` en eventueel `tags` (`populair`, `vega`, `pittig`).
- Categorieën hebben een `id` (gebruikt in de URL, bijvoorbeeld `/menu#cat-broodjes`), een `name` en optioneel een `note`.
- Na het aanpassen van het bestand: **server opnieuw starten**.

Controleer de menukaart en beschrijvingen nog even met de eigenaar voordat de site live gaat. De huidige kaart is overgenomen van de bestaande website; sommige omschrijvingen (zoals "met sla, tomaat, ui en saus") zijn standaardformuleringen en kunnen per zaak verschillen.

### Openingstijden en ophaaltijden

In `data/menu.json` onder `shop.week` en `shop.pickup`:

- `leadMinutes`: minimaal aantal minuten tussen bestellen en ophalen (nu 20).
- `slotMinutes`: grootte van de tijdblokken (nu 15).
- `lastSlotBeforeClose`: laatste ophaalmoment valt zoveel minuten voor sluiting (nu 10).

De server controleert de gekozen tijd altijd opnieuw. Een klant kan dus niet buiten de openingstijden bestellen door de pagina aan te passen.

---

## 6. Foto's vervangen

De bestaande foto's zijn klein (300 × 225). Voor ontwerp 1 en 2 worden ze gebruikt, maar op grotere schermen zijn ze niet enorm scherp. Vervang ze als het kan door eigen foto's:

- `public/assets/img/shop.jpg` — de zaak (gebruikt in ontwerp 1 en 2).
- `public/assets/img/shop-owner.jpg` — portret / eigenaar (ontwerp 2).
- `public/assets/img/favicon.png` — het logo-icoon.

Gebruik het liefst foto's van minimaal 1200–1600 px breed, liggend (4:3) voor `shop.jpg` en staand voor `shop-owner.jpg`. Bestandsnamen kun je gewoon overschrijven; de site pakt de nieuwe foto automatisch.

Het logo (de arend) is uit het bestaande logo gehaald en als transparant bestand opgeslagen:

- `logo-mark-cream.png` — voor donkere achtergronden.
- `logo-mark-red.png` — voor lichte achtergronden.

### Ontwerp 3: fotoplekken

Ontwerp 3 heeft bewust geen foto's. De drie kaders met "Foto volgt" zijn bedoeld als voorbeeld. Vervang de inhoud van een `photo-slot` door een afbeelding en zet de class `photo-slot--filled` erbij, bijvoorbeeld:

```html
<div class="photo-slot photo-slot--tall photo-slot--filled">
  <img src="/assets/img/doner.jpg" alt="Broodje döner met sla, tomaat en ui">
</div>
```

De bijbehorende CSS zorgt dat de foto het kader vult. Vergeet de `alt`-tekst niet.

---

## 7. Op een server zetten

De site is één Python-proces met een SQLite-database. Dat is voor een kleine horecazaak ruim voldoende.

### Systeemvereisten

- Python 3.11 of nieuwer.
- Een klein VPS'je of een Python-hostingpakket (bijvoorbeeld een 1-vCPU server, of een platform als Render/Railway).
- Een domein met HTTPS.
- Een **persistente schijf** voor `data/aydoner.db` en `data/menu.json`. Let op: bij veel gratis/platform-hosting is de schijf tijdelijk; koppel daar een persistent volume of gebruik een echte VPS.

### Starten

```bash
HOST=127.0.0.1 PORT=8000 python3 server.py
```

Zet `HOST=0.0.0.0` alleen als je geen reverse proxy gebruikt.

### Voorbeeld met systemd

```ini
[Unit]
Description=AY Doner website
After=network.target

[Service]
WorkingDirectory=/opt/aydoner
ExecStart=/usr/bin/python3 /opt/aydoner/server.py
EnvironmentFile=/opt/aydoner/.env
Restart=always
User=www-data
Group=www-data

[Install]
WantedBy=multi-user.target
```

### Voorbeeld met Caddy (automatisch HTTPS)

```caddyfile
www.aydonerhoofddorp.nl {
    reverse_proxy 127.0.0.1:8000
}
```

Of met nginx:

```nginx
server {
    server_name www.aydonerhoofddorp.nl;
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

Zet in `.env` dan:

```env
HOST=127.0.0.1
TRUST_PROXY=1
PUBLIC_BASE_URL=https://www.aydonerhoofddorp.nl
```

### Rechten en back-ups

Zorg dat de gebruiker waaronder de site draait schrijfrechten heeft op de map `data/` (voor `aydoner.db` en de WAL-bestanden). Bijvoorbeeld:

```bash
sudo chown -R www-data:www-data /opt/aydoner/data
```

Kopieer periodiek `data/aydoner.db` (en `data/menu.json`) naar een veilige plek. De database bevat bestellingen van de afgelopen 12 maanden.

---

## 8. Beheer: /admin

- Login met het wachtwoord uit `.env` (`ADMIN_PASSWORD`).
- Kies een datum, bekijk omzet, te bereiden producten en alle bestellingen.
- **Afgehaald** vinkt een bestelling af. **Ongedaan** zet hem terug.
- **Print** maakt een compacte keukenbon (80 mm).
- **Geluid aan** laat een piep horen bij een nieuwe betaalde bestelling. Zet dit aan op het apparaat in de keuken.
- Het dashboard ververst elke 25 seconden automatisch.

Let op: het dashboard gebruikt één gedeeld wachtwoord. Deel het alleen met mensen die de bestellingen mogen zien. Voor extra beveiliging kun je de site achter een VPN of IP-whitelist zetten, of een aparte beheerder-login laten bouwen.

---

## 9. Bestandsstructuur

```
aydoner-site/
├── server.py               # webserver + API + Mollie + admin
├── data/
│   ├── menu.json           # menu, prijzen, openingstijden
│   └── aydoner.db          # bestellingen (wordt automatisch aangemaakt)
├── public/
│   ├── index.html          # ontwerp 1
│   ├── variant-2.html      # ontwerp 2
│   ├── variant-3.html      # ontwerp 3
│   ├── menu.html           # menupagina
│   ├── checkout.html       # afrekenen
│   ├── bedankt.html        # bestelstatus / bevestiging
│   ├── betaal-demo.html    # demo-betaalpagina
│   ├── admin.html          # keukendashboard
│   ├── privacy.html
│   ├── voorwaarden.html
│   ├── contact.html
│   ├── 404.html
│   ├── robots.txt
│   ├── sitemap.xml
│   ├── css/style.css
│   ├── js/                 # shop, menu, checkout, status, admin
│   └── assets/             # logo, foto's, fonts, icons
└── .env.example
```

---

## 10. Goed om te weten / volgende stappen

Deze website is een werkend concept, geen afgerond product. Voor livegang is dit nog nodig:

1. **Menu en prijzen controleren** met de eigenaar.
2. **Mollie-account** en live key regelen, iDEAL en creditcard aanzetten.
3. **Domein en hosting** regelen, HTTPS aanzetten, `PUBLIC_BASE_URL` instellen en `sitemap.xml`/`robots.txt` naar het definitieve domein bijwerken.
4. **Eigen foto's** toevoegen (nu staan er nog twee kleine bestaande foto's in ontwerp 1 en 2).
5. **Juridische teksten laten checken.** De privacyverklaring en voorwaarden zijn zorgvuldig opgesteld, maar zijn geen formeel juridisch advies.
6. **Testbestellingen doen** met een Mollie test key, inclusief een mislukte betaling en een afgehaalde bestelling.
7. **Admin-wachtwoord** wijzigen en bewaren.
8. Eventueel **e-mailbevestigingen** toevoegen. Nu krijgt de klant de bevestiging op het scherm; er wordt geen e-mail verstuurd. Dat kan later met een dienst als Resend of Postmark.
9. Eventueel **bezorging** toevoegen. Nu is het ophalen alleen.

### Waarom vooraf betalen?

De eigenaar gaf aan bang te zijn voor nepbestellingen die niet worden opgehaald. Daarom is ervoor gekozen om online te laten betalen:

- Een bestelling is pas definitief na een geslaagde betaling.
- De prijs wordt altijd door de server berekend, niet door de browser.
- Per IP-adres geldt een limiet en er is een verborgen honeypotveld.
- De keuken ziet alleen betaalde bestellingen in het dashboard.
- De klant krijgt een geheim ordernummer en een statuslink.

Dit neemt niet iedere vorm van misbruik weg, maar maakt no-shows een stuk onaantrekkelijker.

### Demo-modus

Zonder Mollie-sleutel opent de checkout een demo-betaalpagina. Daar kun je op "Betaal" klikken; de bestelling wordt als betaald gemarkeerd en je ziet de bevestiging. Zo kun je de hele flow testen zonder geld of account. In de demo-modus staat op de checkout en de betaalpagina een duidelijke waarschuwing.

---

## 11. Contactgegevens in de site

De gegevens zijn overgenomen van de bestaande website:

- **AY Döner & Kebab**
- Genderenplein 18, 2134 DP Hoofddorp
- 023 750 2793
- [Google Maps](https://goo.gl/maps/49WUt84tuwn4BjyD6)
- Ma–za 10:00–20:30, zo 12:00–20:30

Klopt er iets niet? Pas het aan in `data/menu.json` (voor de meeste plekken op de site) en in de footer/contactpagina waar nodig. De telefoonlink gebruikt `+31237502793`.
