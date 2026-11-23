# Maybe-ontwerpen

Hier staan de twee ontwerpen die niet zijn gekozen. Ze zijn bewaard voor later, maar maken geen deel uit van de gepubliceerde site.

- `variant-2.html` — **Fresh**: lichte crème achtergrond, ronde vormen, Bricolage-typografie. Dit ontwerp is de basis geworden van de huidige homepage.
- `variant-3.html` — **Clean**: fotovrij, grote typografie en een getekende döner-illustratie.

## Lokaal bekijken

De bestanden zijn geschreven voor de oude structuur (`/css/style.css`, `/assets/...`, `shop.js`). Ze werken niet direct vanuit deze map. Wil je een ontwerp toch bekijken, kopieer het dan tijdelijk naar `public/` en pas de paden aan naar de huidige bestanden:

```bash
cp maybe/variant-3.html public/variant-3.html
# pas in dat bestand /css/style.css aan naar /assets/css/style.css
# en verwijder de oude <script>-tags naar shop.js/menu.js
```

Open daarna `http://localhost:8000/variant-3.html`. Vergeet niet het bestand weer uit `public/` te halen: Netlify publiceert alles in die map.

De huidige site gebruikt het Fresh-ontwerp; de homepage is verder uitgewerkt met nieuwe secties, echte foto's en SEO.
