# GitHub: samenwerken aan de website

Met GitHub kun je samen met je vriend aan de website werken. Jij en je vriend kunnen allebei bestanden aanpassen, en je kunt altijd terug naar een eerdere versie.

> **Wat ik niet voor je kan doen:** je GitHub-account aanmaken en inloggen. Dat moet je zelf doen, omdat daar je e-mail, wachtwoord en eventueel tweestapsverificatie bij horen. De rest heb ik al voorbereid.

## Wat je nodig hebt

- Een gratis GitHub-account
- GitHub Desktop (gratis programma, makkelijker dan de terminal)
- Het GitHub-account van je vriend

## Stap 1 — GitHub-account maken

1. Ga naar **https://github.com/signup**
2. Vul je e-mailadres, een wachtwoord en een gebruikersnaam in.
3. Bevestig je e-mailadres.
4. Bewaar je gebruikersnaam en wachtwoord goed.

## Stap 2 — GitHub Desktop installeren

1. Ga naar **https://desktop.github.com/download/**
2. Download GitHub Desktop voor macOS.
3. Open het bestand en sleep **GitHub Desktop** naar de map **Applications**.
4. Start GitHub Desktop.
5. Kies **Sign in to GitHub.com** en log in met je nieuwe account.

## Stap 3 — De website publiceren

Ik heb de website op deze Mac al klaargezet als Git-repository.

1. Open GitHub Desktop.
2. Kies **File → Add Local Repository…**
3. Kies deze map:

   ```
   /Users/kenta/Documents/Default Project/aydoner-site
   ```

4. GitHub Desktop herkent de repository. Klik op **Publish repository**.
5. Vul in:
   - **Name:** `aydoner-website`
   - **Description:** Website AY Döner & Kebab met online bestellen
   - **Keep this code private:** ✅ aanvinken
6. Klik op **Publish repository**.

De code staat nu op GitHub. Je kunt de repository daarna openen via **https://github.com/jouw-gebruikersnaam/aydoner-website**.

## Stap 4 — Je vriend toegang geven

1. Open je repository op **github.com**.
2. Ga naar **Settings → Collaborators and teams**.
3. Klik op **Add people**.
4. Vul de **GitHub-gebruikersnaam** van je vriend in.
5. Hij krijgt een uitnodiging. Laat hem die accepteren.

Daarna kan hij de website aanpassen.

## Stap 5 — Je vriend laten aanpassen

### Makkelijkst: via de GitHub-website

1. Je vriend opent de repository op GitHub.
2. Hij opent bijvoorbeeld:
   - `public/index.html` voor de homepage
   - `data/menu.json` voor het menu en de prijzen
3. Klik op het **potloodje** rechtsboven het bestand.
4. Pas de tekst aan.
5. Klik onderaan op **Commit changes**.

Hij hoeft dus geen programma te installeren. Voor het menu moet hij wel voorzichtig zijn met de JSON-structuur; de uitleg staat in `TEKSTEN-AANPASSEN.md`.

### Voor gevorderden: met GitHub Desktop

1. Je vriend installeert GitHub Desktop en logt in.
2. Hij kiest **File → Clone repository** en selecteert jullie repository.
3. Hij opent de bestanden lokaal met TextEdit of VS Code.
4. Na het opslaan ziet hij de wijzigingen in GitHub Desktop.
5. Hij schrijft een korte beschrijving en klikt op **Commit to main** en daarna **Push origin**.

## Stap 6 — Jouw lokale website bijwerken

Als je vriend iets op GitHub heeft aangepast, staat dat nog niet automatisch op jouw Mac.

1. Open GitHub Desktop.
2. Klik op **Fetch origin** en daarna op **Pull origin**.
3. HTML-bestanden: ververs de site in je browser.
4. `data/menu.json`: herstart de server.

Hebben jullie allebei lokaal iets aangepast? Haal eerst de nieuwste versie op met **Pull origin** voordat je zelf verder werkt.

## Stap 7 — Later: echt live zetten

GitHub is de opslagplaats van de code, niet automatisch de live website. Voor een permanente website heb je hosting nodig waar Python 3.11 op kan draaien, bijvoorbeeld **Render** of **Railway**.

- **GitHub Pages is niet genoeg**: dat kan geen Python-server draaien, dus dan werken het menu, bestellen en het dashboard niet.
- Koppel je GitHub-repository aan Render of Railway.
- Zet daar dezelfde instellingen als in `.env.example`:
  - `MOLLIE_API_KEY`
  - `PUBLIC_BASE_URL`
  - `ADMIN_PASSWORD`
  - `HOST=0.0.0.0`
- Zorg voor een **persistente schijf** voor de map `data/`.

Vraag mij om hulp bij het opzetten van de hosting; dat is de volgende stap.

## Veiligheidsregels

- Houd de repository **privé**.
- Zet nooit een `.env`-bestand of wachtwoorden in GitHub.
- Zet geen echte klantgegevens in de repository.
- Gebruik voor je vriend een aparte beheertoegang als hij alleen teksten mag aanpassen.
- Maak af en toe een back-up of gebruik de geschiedenis van GitHub om iets terug te draaien.

## Hulp nodig?

Loop je ergens vast? Maak een schermafbeelding van de stap en stuur die naar mij. Dan help ik je verder.
