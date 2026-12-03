# Retrouve · Montréal et Québec

Retrouve est un babillard communautaire bilingue pour les objets perdus ou trouvés à Montréal et au Québec. Retrouve is a bilingual, peer-to-peer lost and found board for Montréal and Québec.

## Démarrage / Quick start

Install Node.js 22.13 or newer, then from this folder run:

~~~sh
npm start
~~~

Open **http://127.0.0.1:4173**. No package installation, external API keys or LLM account are needed. Run **npm test** for the domain, HTTP and Worker integration suites, and **npm run check** for source syntax checks.

## Démonstration / Demo

1. Open **Trousseau avec ruban rouge** on the board. Open the matching English listing under **Correspondances possibles**. The chips explain which signals the two posts share.
2. Select **EN** in the header, even from a detail or posting screen. The interface changes language and each post keeps its original wording.
3. Publish your own found item using a regular window. In a separate private window, open the board, find the new post and send a claim message. Return to **Messages** in the regular window to reply. Both participants can refresh from the inbox.
4. Open the post in the original window and mark it returned. It moves off the active board and stays available from **My posts**.

Default sample listings are fictional. Images in those listings were generated for this project. Sample users cannot reply. A demo with two browser sessions uses the real posting and messaging API.

The browsing and claim flow draws on familiar patterns documented by [iLost](https://support.ilost.co/en/articles/341042-i-have-lost-something-what-can-i-do) and [Lost Items Community](https://lostitemscommunity.com/). Retrouve has its own visual design.

## Localisation / Location

- **Près de moi / Near me** asks for your browser’s location and sorts listings with an attached location within a 2–50 km radius. Distances are approximate straight-line estimates. Your search location stays in memory in the current tab. Turning off the filter or reloading clears it.
- The posting form can attach a location when you are at the spot where the item was lost or found. The browser and server both snap it to a grid of about one kilometre. The listing includes that grid point and a coarse accuracy band. The post owner can remove it later from the listing.
- Location is optional. City and neighbourhood work independently when permission is denied, accuracy is poor, or the browser cannot provide a fix. Use HTTPS or localhost. No map provider or location API key is needed. The browser’s permission and secure-context requirements are defined in the [W3C Geolocation specification](https://www.w3.org/TR/geolocation/).

## Architecture

- **public/** contains the browser application, HTML, responsive styles, copy dictionaries and demo assets. Author text is escaped before rendering and never sent to a translation service.
- **public/domain/** owns data validation, listing taxonomy, place and vocabulary normalization, search and deterministic match ranking.
- **server/** contains the session-aware HTTP API and the local Node storage adapter. Session identity is kept in an HttpOnly cookie. The board excludes internal identifiers, and only conversation participants can read messages or reply.
- **worker/**, **drizzle/** and **scripts/build-hosted.mjs** adapt the same API to a Cloudflare Worker with D1. Run **node scripts/build-hosted.mjs** to build the Sites deployment artifact. The migration is applied before the Worker is published.
- **test/** covers bilingual matching, false matches, localized text, filters, invalid requests, separate-session messaging and return, durable or concurrent writes, and Worker integration. GitHub Actions runs the suite on Windows and Linux.

The ranker compares an open lost post to open found posts using category, approximate Québec locality or attached locations, event date, and shared terms. It normalizes accents and a small French–English vocabulary. Content in other languages can match on structured fields and shared terms. Suggested matches require human verification.

## Configuration

| Variable | Local Node default |
| --- | --- |
| PORT | 4173 |
| HOST | 127.0.0.1 |
| DATA_FILE | data/board.json |
| DEMO_MODE | 1 (set 0 when initializing a new empty board) |
| PUBLIC_ORIGIN | Request origin. Set the exact HTTPS origin at a reverse proxy. |
| SECURE_COOKIES | 0 on local HTTP. Set 1 with a TLS reverse proxy. |

The local adapter is intended for a single Node process. Demo records and test content stay out of Git. The hosted demo uses separate storage. Access to a browser profile is what lets a returning visitor manage its posts and messages. This version uses browser identities and has no email account recovery, contact notifications or moderation console.
