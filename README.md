# mealy

Mobile-first App zum Planen von Mahlzeiten, Verwalten von Rezepten und Führen einer Einkaufsliste. Die Daten lassen sich mit Supabase zwischen angemeldeten Geräten synchronisieren.

## Voraussetzungen

- Node.js 22
- pnpm 11 (`npm install --global pnpm`)

## Lokal starten

```sh
pnpm install
pnpm dev
```

Produktions-Build lokal erzeugen:

```sh
pnpm run build
pnpm preview
```

## Supabase-Datenbank einrichten

1. Erstelle unter [supabase.com](https://supabase.com) ein Projekt und notiere dir die Projekt-URL sowie den **Publishable key**. Diese Informationen findest du in den Projekteinstellungen unter **API Keys**.
2. Bei einem bestehenden Projekt öffne **SQL Editor → New query**, kopiere zuerst [`supabase/setup.sql`](supabase/setup.sql) hinein und führe danach [`supabase/migrations/20261130_households.sql`](supabase/migrations/20261130_households.sql) aus. Die Migration übernimmt den bisherigen gemeinsamen Stand in den Haushalt von `alida.budde@gmail.com`, erzeugt die Haushaltstabellen und sperrt die alte globale Tabelle.
3. In **Authentication → Providers → Email** aktiviere **Allow new users to sign up**. Deaktiviere **Confirm email**, wenn Personen nach dem Einladungslink unmittelbar angemeldet sein sollen. Ist die Bestätigung aktiviert, zeigt die App stattdessen einen Hinweis zum Bestätigen der E-Mail und der erste Login erfolgt danach.
4. Öffne **Authentication → URL Configuration**. Trage die spätere Pages-Adresse als Site URL und Redirect URL ein, zum Beispiel `https://BENUTZER.github.io/REPOSITORY/`; lokal zusätzlich `http://localhost:5173/**`. Die App verwendet für GitHub Pages robuste Query-Links: `?code=XYZ` für neue Konten und `?join=XYZ` für bestehende Konten. Pfade wie `/signup` benötigen bei statischem Hosting zusätzlich eine SPA-Fallback-Konfiguration.
5. Erzeuge im SQL Editor den ersten Code für ein neues, eigenes Konto:

   ```sql
   insert into public.invite_codes default values returning code;
   ```

   Hänge den zurückgegebenen Code an die veröffentlichte App-Adresse an, zum Beispiel `https://BENUTZER.github.io/REPOSITORY/?code=XYZ`.

Danach wird jede Person nur noch über einen Einladungscode registriert. Jede Registrierung ohne Haushaltsbezug erhält einen eigenen Haushalt. Über „Partner einladen“ kann ein bestehender Haushalt geteilt werden; alle Mitglieder sehen und bearbeiten dann dieselben Daten. Supabase-URL und Publishable key sind Client-Konfiguration; **Service-Role-Keys dürfen niemals in diese App oder GitHub Pages**.

### Haushalte testen

1. Erzeuge mit `insert into public.invite_codes default values returning code;` einen Code, öffne den daraus erzeugten `?code=`-Link und registriere Nutzer A. Lege für A ein Rezept an.
2. Melde dich als A an, öffne das Kontomenü und wähle **Partner einladen**. Öffne den Link für ein neues Konto mit Nutzer B. Nach der Registrierung muss B das Rezept von A sehen.
3. Erzeuge im SQL Editor einen weiteren Code ohne `household_id`, registriere Nutzer C damit und prüfe, dass C weder Rezepte noch Wochenplan von A und B sieht.
4. Starte die App nach der Anmeldung neu. Die Sitzung bleibt erhalten und die jeweilige Haushaltsansicht wird direkt geladen.

Rezeptfotos werden im Supabase-Storage-Bucket `recipe-images` abgelegt. Das Setup begrenzt Uploads auf 8 MB und erlaubt nur Bilddateien. Der Bucket ist öffentlich, damit die Bilder auf allen Geräten ohne ablaufende Links angezeigt werden können; lade deshalb keine privaten oder sensiblen Fotos hoch. Wenn du den Bucket noch nicht eingerichtet hast, führe `supabase/setup.sql` erneut im SQL Editor aus.

## GitHub Pages veröffentlichen

Das lokale Repository befindet sich im Projektordner und verwendet den Branch `main`. In GitHub Desktop muss als lokales Repository `/Users/alidabudde/Desktop/app 2.0` geöffnet sein. Der GitHub-Remote ist `https://github.com/ali200000000/home.git`. Den separaten Unterordner `einkauf/` nicht zum App-Repository hinzufügen.

Wenn GitHub Desktop die Änderungen im App-Ordner anzeigt, prüfe sie, committe die App-Dateien und klicke **Push origin**. Falls das Online-Repository noch nicht veröffentlicht wurde, nutze **Publish repository**, nenne es `home`, wähle das Konto `ali200000000` und lasse **Keep this code private** ausgeschaltet.

Danach:

1. Im GitHub-Repository öffne **Settings → Secrets and variables → Actions → Variables** und füge zwei Repository-Variablen hinzu:
   - `VITE_SUPABASE_URL` = Projekt-URL aus Supabase
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = Publishable key aus Supabase
2. Öffne **Settings → Pages** und wähle bei **Build and deployment → Source** die Option **GitHub Actions**.
3. Öffne **Actions**. Der Workflow **Deploy to GitHub Pages** baut und veröffentlicht die App bei jedem Push auf `main`.
4. Nach erfolgreichem Workflow findest du die Adresse unter **Settings → Pages**. Falls du eine Supabase-Redirect-URL vorab eingetragen hast, stelle sicher, dass sie genau mit dieser Adresse übereinstimmt.

Der Workflow ermittelt den Repository-Namen automatisch als Vite-Basispfad. Eine eigene Domain braucht als Basispfad `/`.

## Projektstruktur

- `src/App.tsx` — React-Oberfläche, Anmeldung, Daten laden und speichern
- `src/supabase.ts` — Supabase-Client
- `src/styles.css` — App-Stile
- `supabase/migrations/20261130_households.sql` — Haushalte, Einladungen, RLS und Übernahme der bisherigen Daten
- `.github/workflows/deploy.yml` — GitHub-Pages-Build und Veröffentlichung

Ohne Supabase-Konfiguration startet die App weiterhin im lokalen Browser-Speichermodus. Für Synchronisierung müssen Supabase-Projekt, Haushaltsmigration und die beiden GitHub-Variablen eingerichtet sein.
