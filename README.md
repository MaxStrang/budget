# Måndagsplanen

Budget och sparmål, måndag för måndag. Statisk sida, inget byggsteg.

## 1. Lägg upp på GitHub Pages

1. Skapa ett publikt repo, till exempel `budget`.
2. Ladda upp alla filer från den här mappen direkt i roten.
3. Gå till **Settings > Pages**. Välj **Deploy from a branch**, `main`, `/ (root)` och spara.
4. Efter någon minut finns sidan på `https://DITT-NAMN.github.io/budget/`.

## 2. Lösenordet

Första gången väljer du ett lösenord. Budgeten krypteras med det (PBKDF2 + AES-256-GCM) och sparas bara
på enheten. Inget skickas till GitHub eller någon annan.

- Glömt lösenord går inte att återställa.
- Enheter synkas inte. Flytta budgeten med **Konto > Spara säkerhetskopia** och **Läs in säkerhetskopia**
  på inloggningssidan. Kopian är också krypterad.
- Rensar du webbläsarens data eller tar bort appen försvinner budgeten. Spara en kopia ibland.

## 3. Lägg på hemskärmen

- iPhone: öppna sidan i Safari, **Dela > Lägg till på hemskärmen**.
- Android: öppna sidan i Chrome, **⋮ > Lägg till på startskärmen**.

Gör det innan du fyller i något. På iPhone delar hemskärmsappen inte data med Safari.

## Så räknar appen

- En löneperiod går från lönedag till dagen före nästa, och har 4 eller 5 måndagar.
- Kvar = lön − fasta utgifter − sparande alla måndagar − veckobudget × antal måndagar.
- Fritt per vecka = kvar ÷ antal måndagar.
- Ett mål får aldrig mer än det som fattas. När det är klart frigörs pengarna.

## Filer

`calc.js` uträkningar, `app.js` gränssnitt, `style.css` utseende, `lock.js` lösenord och kryptering,
 `sw.js` offlinestöd.
