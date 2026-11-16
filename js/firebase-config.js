/* =========================================================
   Firebase settings – the online database for visitor photos
   ---------------------------------------------------------
   Until this is filled in, the Photos page says photo sharing
   "isn't switched on yet" and everything else works as normal.

   HOW TO FILL IT IN (see README.md, "Photos – setting up Firebase"):
   Firebase console → ⚙ Project settings → Your apps → the web
   app (</>) → "SDK setup and configuration" → Config.
   Copy the values from there into the matching lines below.

   These values are NOT secret – every website that uses Firebase
   shows them to its visitors. What keeps the photos safe is the
   security rules in firebase/firestore.rules.
   ========================================================= */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCiXqzYexlc87Uj-Gd7BM3iUP44Tg6crQw",
  authDomain: "silage-day.firebaseapp.com",
  projectId: "silage-day",
  storageBucket: "silage-day.firebasestorage.app",
  messagingSenderId: "247558714606",
  appId: "1:247558714606:web:15e7a9e54adf0a08ba2fff"
};

/* App Check – blocks automated spam and scripts (see js/firebase.js and README.md, "App Check").
   Same reCAPTCHA Enterprise site key as the visitor app: both apps are the same
   Firebase web app (same appId). It's public too – fine to commit.
   The key's list of websites must include silage-day-team.web.app and
   silage-day-team.firebaseapp.com, or this app can't reach the database.
   Leave siteKey "" and App Check stays off. */
const APPCHECK_CONFIG = {
  provider: "enterprise",
  siteKey: "6Lcr4yEuAAAAAGqY7Fpbo56K_QKBH0wvPVHB8mxE"  // reCAPTCHA Enterprise, shared with silage-day-visitor
};
