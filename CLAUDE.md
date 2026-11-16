# Pembrokeshire Silage Day – Team hub (organisers only)

## What this repo is

- The organisers' Team hub. Live at https://silage-day-team.web.app (Firebase Hosting site `silage-day-team` in the "Silage Day" Firebase project, `silage-day`).
- The visitor app is a separate repo (`silage-day-visitor`, live at https://silage-day-visitor.web.app). Nothing from this hub goes into the visitor app.
- See README.md for what each page does and which Firebase collections it uses.

## Firebase (important)

- Website deploys always use `npx firebase-tools deploy --only hosting`. Never run a plain `firebase deploy`.
- **Never deploy Firestore rules from this repo.** Rules live in, and are deployed only from, `silage-day-visitor/firebase/firestore.rules`. If the hub needs a rule change, propose it for that repo instead. `firebase.json` here deliberately has no `firestore` section.
- Ask before changing any Firebase or Google Cloud setting (sites, authorised domains, App Check, API keys, billing).

## App Check

- Planned (stage 2): reCAPTCHA Enterprise App Check, the same way as `silage-day-visitor`, using the same site key. Console step first: add `silage-day-team.web.app` and `silage-day-team.firebaseapp.com` to the key's websites, or the hub can't reach the database.
- Do not switch on enforcement until Rhys agrees.

## How to work with Rhys

- Rhys is learning to code. Explain each step in plain English: what you are about to do and why.
- Plan first for anything new and wait for his approval. Then work in small stages, testing each one.
- Never commit keys, passwords, `.env` files or real people's data. Organiser names, contacts and figures belong in Firebase, not the code.
- When you change a CSS or JS file, bump its `?v=` number on every page that links to it.
- After each change, tell Rhys how to check it: on the iMac in a browser, and on his iPhone.
