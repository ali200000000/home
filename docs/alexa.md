# Alexa für Mealy einrichten

Die technische Integration liegt in diesem Repository bereit. Sie ist als **private deutsche Alexa Custom Skill** gedacht. Sie fügt ausschließlich Artikel zur Mealy-Einkaufsliste hinzu.

Jede Sprachaktion schreibt in denselben Supabase-Stand wie die Web-App. Die Skill akzeptiert nur korrekt signierte Alexa-Anfragen und OAuth-Token eines Kontos aus `app_members`.

## Einmal in Supabase

1. Führe die aktuelle [`supabase/setup.sql`](../supabase/setup.sql) vollständig im **SQL Editor** deines bestehenden Projekts aus. Das ist sicher wiederholbar und legt die OAuth-Tabellen sowie die atomare Alexa-Listenfunktion an.
2. Notiere dir unter **Project Settings → API** den Project Ref (der Teil vor `.supabase.co`), den Publishable/Anon Key und den Service-Role-Key.
3. Installiere die [Supabase CLI](https://supabase.com/docs/guides/cli), melde dich mit `supabase login` an und verknüpfe das Projekt:

   ```sh
   supabase link --project-ref DEIN_PROJECT_REF
   ```

4. Lege die Server-Geheimnisse an. Erzeuge für `ALEXA_OAUTH_CLIENT_SECRET` einen langen Zufallswert, zum Beispiel mit `openssl rand -base64 48`. Den endgültigen Callback bekommst du beim nächsten Abschnitt aus der Alexa-Konsole.

   ```sh
   supabase secrets set \
     ALEXA_SKILL_ID=amzn1.ask.skill.DEINE_SKILL_ID \
     ALEXA_OAUTH_CLIENT_ID=mealy-alexa \
     ALEXA_OAUTH_CLIENT_SECRET='DEIN_LANGER_ZUFALLSWERT' \
     ALEXA_OAUTH_REDIRECT_URI='DEIN_ALEXA_CALLBACK'
   ```

   `SUPABASE_URL` und der Service-Role-Key sind bei gehosteten Edge Functions normalerweise bereits vorhanden. Falls dein Projekt noch die Legacy-Variablen verwendet, setze zusätzlich `SUPABASE_SERVICE_ROLE_KEY`. Der Schlüssel bleibt ausschließlich bei Supabase; er gehört niemals in GitHub Pages, Vite-Variablen oder Git.

5. Deploye beide Funktionen:

   ```sh
   supabase functions deploy alexa-oauth --no-verify-jwt
   supabase functions deploy alexa-skill --no-verify-jwt
   ```

   Die beiden Funktionen prüfen ihre Berechtigung selbst: OAuth über Login, Client-Secret und PKCE; der Skill über die Alexa-Anfragesignatur plus Zugangstoken. `--no-verify-jwt` ist daher hier erforderlich, nicht eine Lockerung der Berechtigung.

## In der Alexa Developer Console

1. Öffne die [Alexa Developer Console](https://developer.amazon.com/alexa/console/ask), erstelle eine **Custom**-Skill mit der Sprache **German (DE)** und wähle ein privates Entwicklerprojekt.
2. Kopiere die Skill-ID aus dem Skill-Menü. Trage sie oben als `ALEXA_SKILL_ID` ein und führe den `supabase secrets set`-Befehl danach erneut aus.
3. Unter **Build → Interaction Model → JSON Editor** den Inhalt aus [`alexa/skill-package/interactionModels/custom/de-DE.json`](../alexa/skill-package/interactionModels/custom/de-DE.json) einfügen, speichern und **Build Model** wählen. Falls Amazon den Aufrufnamen `mealy` ablehnt, wähle einen eindeutigeren Namen wie `mealy planer` und passe die Beispielphrasen an.
4. Unter **Build → Endpoint** wähle **HTTPS** und trage ein:

   ```text
   https://DEIN_PROJECT_REF.supabase.co/functions/v1/alexa-skill
   ```

   Die Supabase-Domain hat ein öffentlich gültiges TLS-Zertifikat; keine Client-Zertifikate hochladen.
5. Unter **Build → Account Linking** aktiviere Account Linking und wähle **Auth Code Grant** mit aktiviertem **PKCE (S256)**. Setze:

   | Feld | Wert |
   | --- | --- |
   | Authorization URI | `https://DEIN_PROJECT_REF.supabase.co/functions/v1/alexa-oauth/authorize` |
   | Access Token URI | `https://DEIN_PROJECT_REF.supabase.co/functions/v1/alexa-oauth/token` |
   | Client ID | `mealy-alexa` |
   | Client Secret | derselbe lange Zufallswert aus Supabase |
   | Client Authentication Scheme | HTTP Basic (empfohlen) |

   Kopiere die von der Konsole angezeigte **Redirect URI** exakt in `ALEXA_OAUTH_REDIRECT_URI` und speichere die Supabase-Secrets anschließend noch einmal. Der String muss Zeichen für Zeichen übereinstimmen.
6. Unter **Test** den Entwicklungsmodus aktivieren. In der Alexa-App die Entwicklerskill öffnen, **Konten verknüpfen** wählen und dich mit einem Mealy-Haushaltskonto anmelden. Ein nicht in `app_members` eingetragenes Konto wird bewusst abgewiesen.

## Testen

Sage zum Beispiel:

- „Alexa, sag mealy, schreib Hafermilch auf die Einkaufsliste.“

Nach jedem Befehl sollte der neue Stand direkt in der geöffneten Mealy-Web-App erscheinen. Beim ersten Test kann es einige Sekunden dauern, bis Alexa das gerade gebaute Modell verwendet.

## Betrieb und Sicherheit

- Diese Version ist bewusst privat. Für eine Veröffentlichung im Skill Store fordert Amazon zusätzlich Store-Metadaten, Datenschutzangaben und eine Zertifizierungsprüfung.
- OAuth-Codes leben fünf Minuten, Access Tokens 30 Tage und Refresh Tokens ein Jahr. Tokens werden in Supabase nur als SHA-256-Hash gespeichert und bei jeder Aktualisierung rotiert.
- Um eine Verbindung zu widerrufen, lösche die betreffende Zeile aus `public.alexa_oauth_tokens` im Supabase SQL Editor oder entferne das Account Linking in Alexa. Danach kann Alexa die Mealy-Daten nicht mehr lesen oder ändern.
- Der `service_role`-Schlüssel ist der kritische Server-Schlüssel. Nicht in `.env` der Web-App, keine GitHub Action Variable für den Frontend-Build und niemals in einen Screenshot aufnehmen.

Aktuelle Referenzen: [Amazon Account Linking](https://developer.amazon.com/docs/alexaplus/account-linking/account-linking-for-custom-skills), [Amazon Request Verification](https://developer.amazon.com/en-US/docs/alexa/custom-skills/host-a-custom-skill-as-a-web-service.html), [Supabase Edge Functions](https://supabase.com/docs/guides/functions/auth).
