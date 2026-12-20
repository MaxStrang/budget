# Måndagsplanen

Budget och sparmål, måndag för måndag. Statisk sida, inget byggsteg.

## 1. Lägg upp på GitHub Pages

1. Skapa ett publikt repo, till exempel `budget`.
2. Ladda upp alla filer från den här mappen direkt i roten.
3. Gå till **Settings > Pages**. Välj **Deploy from a branch**, `main`, `/ (root)` och spara.
4. Efter någon minut finns sidan på `https://DITT-NAMN.github.io/budget/`.

Nu fungerar appen, men utan inloggning. Allt sparas bara på enheten.

## 2. Slå på inloggning (Firebase, gratisnivån räcker)

1. Skapa ett projekt på https://console.firebase.google.com (Analytics behövs inte).
2. **Authentication > Sign-in method**: slå på **Email/Password**.
3. **Firestore Database**: skapa en databas i *production mode*, gärna en region i Europa.
4. Fliken **Rules** i Firestore: ersätt allt med innehållet i `firestore.rules` och tryck **Publish**.
   Reglerna gör att varje konto bara kommer åt sin egen budget. Hoppa inte över det här steget.
5. **Project settings > Your apps**: lägg till en webbapp och kopiera `firebaseConfig`.
6. Byt ut `null` i `config.js` mot värdena och ladda upp filen igen. Behåll ordet `export`.
7. Öppna sidan och välj **Skapa konto**. Det du redan fyllt i på enheten följer med.
8. Valfritt: stäng av nya konton under **Authentication > Settings > User actions** när ditt är skapat.

`apiKey` i `config.js` är ingen hemlighet, den syns för alla i en webbapp. Det är reglerna i
steg 4 som skyddar datan. GitHub kan ändå skicka en varning om nyckeln.

## 3. Lägg på hemskärmen

- iPhone: öppna sidan i Safari, **Dela > Lägg till på hemskärmen**.
- Android: öppna sidan i Chrome, **⋮ > Lägg till på startskärmen**.

Slå på inloggningen först. På iPhone delar hemskärmsappen inte data med Safari.

## Så räknar appen

- En löneperiod går från lönedag till dagen före nästa, och har 4 eller 5 måndagar.
- Kvar = lön − fasta utgifter − sparande alla måndagar − veckobudget × antal måndagar.
- Fritt per vecka = kvar ÷ antal måndagar.
- Ett mål får aldrig mer än det som fattas. När det är klart frigörs pengarna.

## Filer

`calc.js` uträkningar, `app.js` gränssnitt, `style.css` utseende, `config.js` Firebase-inställningar,
`firebase.js` färdigbyggt Firebase-bibliotek, `sw.js` offlinestöd.
