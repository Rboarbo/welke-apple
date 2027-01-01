# Welke Apple past bij jou?

Nederlandstalige koophulp voor iPhone, iPad en iPad Air. Eén HTML-bestand: geen server, geen terminal, geen installatie voor gebruikers.

**Live:** https://rboarbo.github.io/welke-apple/ · prijzen worden elke ochtend automatisch ververst ([workflow](https://github.com/Rboarbo/welke-apple/actions/workflows/prijzen.yml)).

## Gebruiken

- **Direct:** dubbelklik `index.html` (Safari, Chrome of Edge). Werkt offline met de meegebouwde prijsmomentopname.
- **Online met dagelijkse prijzen (aanbevolen):** host deze map gratis op GitHub Pages (stappen hieronder). Bezoekers openen gewoon de link; de app haalt bij openen automatisch de nieuwste `prices.json` op.

## Functies

- 77 modellen: alle iPhones vanaf het origineel, reguliere iPad en iPad Air (geen mini/Pro). Zonder iOS/iPadOS 27 wel vergelijkbaar, maar geen koopadvies.
- Profielen (Algemeen, Budget, Lang gebruik, eigen): soort, conditie (nieuw/refurbished/particulier), aantal, budget, opslag, iPad-verbinding, batterij, garantie, scenario, maximale prijsleeftijd en eigen scoregewichten.
- Top 3 en volledige ranglijst op **kosten per resterend groot OS-upgradejaar** (en per maand), met zichtbare scoreopbouw en uitsluitingsredenen.
- Deal Detector (marktmediaan van ≥ 3 andere aanbieders, anders 30-daagse prijshistorie, anders “Onvoldoende marktdata”) plus korting t.o.v. Apple-nieuwprijs.
- Compare My Device, Break-even Calculator, Upgrade Forecast-tijdlijn, Smart Buy Timing (gemeten prijstrend, historisch aankondigingspatroon, kosten van wachten).
- Eigen aanbiedingen (link-herkenning van model/opslag/winkel; prijs vul je zelf in), prijsalerts met deduplicatie, browsermeldingen, export/import.
- Bronstatus per pagina met controledatum; iedere prijs linkt naar de bron.

## Gegevens (gecontroleerd 1 januari 2027)

- Catalogus en jaren: [Apple iPhone](https://support.apple.com/nl-nl/108044), [Apple iPad](https://support.apple.com/nl-nl/108043). Ondersteuning: [iOS 27](https://support.apple.com/nl-nl/guide/iphone/iphe3fa5df43/ios), [iPadOS 27](https://support.apple.com/nl-nl/guide/ipad/ipad213a25b2/ipados). Nieuw sinds de vorige versie: iPhone 18 Pro, 18 Pro Max en iPhone Duo (2026). iPad-introductiejaren staan niet op de Apple-pagina en komen uit Apples aankondigingen.
- Prijzen: 199 echte prijsregels uit 54/54 bronpagina’s van Apple Store NL (nieuw), Apple Refurbished NL (iPad/iPad Air) en refurbed.nl. Voorbeelden: iPhone 17e 256 GB nieuw € 869, iPad (A16) 128 GB Wi‑Fi € 509, iPad Air 11" (M4) 128 GB € 829, iPhone 13 128 GB refurbished (refurbed) € 264,99.
- Back Market weigert automatisch ophalen (HTTP 403); Coolblue, Marktplaats e.d. hebben geen bruikbare vaste feed → handmatig toevoegen.
- refurbed toont de laagste prijs per variant; cosmetische staat/batterij onbekend, en bij iPads staat Wi‑Fi/Cellular niet per variant vermeld (“verbinding onbekend”).

## Rekenmodel (schattingen)

Eindjaar = introductiejaar + 6 / 7 / 8 (voorzichtig / centraal / optimistisch); voor toestellen met iOS/iPadOS 27 minimaal 2027 als *aangenomen* grens. Resterende jaren tot 1 september van dat jaar, fractioneel. Kosten = prijs + verzending; reparatie, restwaarde, inruil, accessoires en abonnementen vallen erbuiten. Apple geeft geen einddatums: alle prognoses zijn schattingen.

## Online zetten met dagelijkse update (eenmalig, via de website van GitHub)

1. Maak op github.com een nieuwe **publieke** repository en upload via *Add file → Upload files* alle bestanden uit deze map (inclusief de map `.github`; toon verborgen bestanden in Finder met ⌘⇧.).
2. *Settings → Pages*: Source = *Deploy from a branch*, branch `main`, map `/ (root)`. Je krijgt een link zoals `https://<naam>.github.io/<repo>/`.
3. *Actions*: sta workflows toe en start **Dagelijkse prijsupdate** één keer met *Run workflow*. Daarna draait hij elke ochtend automatisch, ververst `prices.json`, `history.json` en de momentopname in `index.html`, en test eerst het rekenmodel.
4. Optioneel, alerts als de app dicht is: download in de app **alerts.json** en upload het naar de repository. Bij een treffer maakt de workflow een GitHub-issue aan; GitHub stuurt je daarvan een e-mail.

## Grenzen (eerlijk)

- De dagelijkse updater is op 1 januari 2027 op GitHub gedraaid (54/54 bronpagina’s OK, tests geslaagd, Pages opnieuw gebouwd). Geplande GitHub-workflows kunnen enkele minuten tot uren vertraagd zijn en worden na 60 dagen zonder repository-activiteit gepauzeerd (de dagelijkse commits houden hem actief).
- Wijzigt een winkel zijn pagina-opbouw, dan levert die bron geen prijzen meer op; dat verschijnt als fout in “Bronnen & methode”. Er wordt nooit een prijs geschat of overgenomen.
- Het losse bestand kan zelf geen winkelpagina’s lezen (browserbeveiliging). Na de ingestelde prijsleeftijd (standaard 7 dagen) gebruikt het advies die prijzen niet meer.
- Prijshistorie begint op 1 januari 2027; Deal Detector-historie en prijstrend worden pas na 7 dagelijkse metingen actief.
- Browsermeldingen werken alleen terwijl de pagina open is. De app verstuurt zelf geen e-mail of sms.

## Voor beheerders

`node scripts/update-prices.mjs` ververst de prijzen, `node scripts/test.mjs` test rekenmodel en data (Node 22+). Alleen nodig voor onderhoud; gebruikers hebben dit niet nodig.
