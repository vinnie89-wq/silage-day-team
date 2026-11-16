# Pembrokeshire Silage Day – Team hub

The organising team's app for Pembrokeshire Silage Day (Saturday 11 September 2027).
**Live at:** https://silage-day-team.web.app (Firebase Hosting site `silage-day-team` in the
"Silage Day" Firebase project) – install it on your phone
(Share → Add to Home Screen on iPhone; Install on Android).

It's a separate app from the **visitor app** (https://github.com/vinnie89-wq/silage-day-visitor)
so there's no route from the visitor app into anything for organisers. Both use the same Firebase
project, but the Team hub signs in under its own name ("team"), so organiser sign-ins and saved
team data never mix with the visitor app on the same device.

## Who can use it

Only Google accounts on the organisers' list. Anyone else sees the sign-in screen and nothing else:
all the data is loaded from Firebase after signing in, and the Firebase **security rules** refuse
it to anyone not on the list. The list (and all the rules) live in the visitor app's repository:
`silage-day-visitor/firebase/firestore.rules` → `isOrganiser()`. Add someone's Google email there
and paste/publish the rules in Firebase → Firestore → Rules.

The code contains no private information – no names, contacts or figures. Those are all in Firebase.

## What's in it

| Page | What it does |
|---|---|
| `index.html` | **Dashboard** (with the **Plan**: the critical path and Gantt chart, worked out live by `js/gantt.js` from the `gantt` tasks – tap a task for its dates, what it waits for, its actions; mark it done or change its duration and the plan recalculates), (registrations, payments, next meeting, actions, photos waiting, news), **Meetings**, **Actions** (shared tracker), **Documents** (plan links; Import), **Tools** |
| `news.html` | Post news and urgent alerts in English and Welsh – now or scheduled – with up to 4 photos and a YouTube video. **Translate into Welsh** fills in the Welsh: with a Google Cloud Translation key (set up at the bottom of the page; kept in `teamSecrets`, organisers only) it's automatic, otherwise it opens Google Translate. Machine Welsh should be checked by a Welsh speaker. |
| `photos.html` | Approve or reject visitors' photos before they appear in the visitor app. |
| `facts.html` | **Key facts** – the date, hours, venue, charities, entry prices and raffle details the visitor app shows. Each box carries its ID from the *Key assumptions and details* register (the master copy): change the register first, then here, and every page of the visitor app updates. Saved as `config/facts`. |
| `sponsors.html` | **Sponsors** – tracker (package, field, price, contact, status, notes) and what shows in the visitor app: logo, website, a line, an offer. Each sponsor is Off, Preview only (shown with ?preview=1 – for trying the look with last year's sponsors) or Live. Organisers-only data in `sponsors`; the public part copied to `sponsorsPublic`. |
| `raffle.html` | **Raffle** – show it to visitors, prizes, tickets sold and costs, the draw, and the printable raffle record. Paper tickets on the day only. |

Code: `js/team.js` (the hub), `js/firebase.js` (the shared Firebase connection), `js/firebase-config.js`
(project settings – not secret), `css/style.css` (copied from the visitor app so both look alike) and
`css/team.css`.

Firebase collections used: `meetings`, `actions`, `teamDocs` (hub), `news` (news page),
`pending`, `full`, `gallery` (photos page), `config/facts` (key facts), `config/raffle`, `rafflePrizes`,
`raffleSales`, `raffleCosts`, `raffleDraws` (raffle page), and it reads `registrations` and `checkins` for the dashboard.

## Publishing (Firebase Hosting)

From this folder on the iMac:

    npx firebase-tools deploy --only hosting

Always `--only hosting`. This repo never deploys Firestore rules – they live in, and are
deployed only from, `silage-day-visitor`. (`firebase.json` here has no rules section on purpose.)

## App Check (blocks scripts that aren't this website)

Every request to Firebase carries an invisible reCAPTCHA Enterprise token proving it came
from this website. It uses the **same site key as the visitor app** (both are the same
Firebase web app), set in `js/firebase-config.js`; the code is in `js/firebase.js`.

- The key's list of websites (Google Cloud console → Security → reCAPTCHA → the key) must
  include `silage-day-team.web.app` and `silage-day-team.firebaseapp.com`, or the hub can't
  reach the database.
- Testing: `localhost` on the iMac works as normal. On the home Wi-Fi address (192.168…)
  use a debug token – see the visitor app's README, "App Check". Never commit a debug token.
- Google's badge is hidden (`css/team.css`), so its required wording is added at the bottom
  of each page.
- Enforcement (Firebase → App Check → APIs → Cloud Firestore → Enforce) is project-wide and
  is Rhys's decision.

## Making changes

Same as the visitor app: when you change a CSS or JS file, bump the `?v=` number on every link to it
(e.g. `?v=1` → `?v=2`) so phones load the new version.
