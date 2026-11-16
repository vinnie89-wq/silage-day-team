/* =========================================================
   One shared connection to Firebase for the whole page
   ---------------------------------------------------------
   TEAM HUB version. It starts Firebase under its own name
   ("team"), so the organisers' Google sign-in and the copy of
   team data saved on a device are kept completely apart from
   the visitor app. (The two now have separate web addresses
   too: silage-day-team.web.app and silage-day-visitor.web.app.)

   It also keeps a copy of what it has read on the phone, so
   things show quickly next time and work better with poor
   signal – and costs fewer database "reads".

     getFirebase()   → { app, auth, db, A, F }
                       A = sign-in tools, F = database tools
     signInVisitor() → makes sure this phone is signed in
                       (anonymously – no details needed)

   APP CHECK: when APPCHECK_CONFIG.siteKey in js/firebase-config.js
   is filled in, every request to Firebase carries an invisible
   reCAPTCHA token proving it came from this website, not a script.
   Turning it on here does NOT block anything by itself: blocking
   ("enforce") is a switch in the Firebase console and applies to
   the WHOLE project. See README.md, "App Check".
   ========================================================= */

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
let firebasePromise = null;

function firebaseConfigured() {
  return typeof FIREBASE_CONFIG !== "undefined" && !!FIREBASE_CONFIG.apiKey && !!FIREBASE_CONFIG.projectId;
}

function getFirebase() {
  if (!firebaseConfigured()) return Promise.reject(new Error("Firebase isn't set up yet"));
  if (!firebasePromise) {
    firebasePromise = Promise.all([
      import(FIREBASE_SDK + "firebase-app.js"),
      import(FIREBASE_SDK + "firebase-auth.js"),
      import(FIREBASE_SDK + "firebase-firestore.js")
    ]).then(function (mods) {
      const appMod = mods[0], A = mods[1], F = mods[2];
      const app = appMod.initializeApp(FIREBASE_CONFIG, "team");
      // App Check must start before anything talks to the database
      return startAppCheck(app).then(function () { return [app, A, F]; });
    }).then(function (parts) {
      const app = parts[0], A = parts[1], F = parts[2];
      let db;
      try {
        // Keep a copy on the phone, shared safely between open tabs
        db = F.initializeFirestore(app, {
          localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() })
        });
      } catch (e) {
        db = F.getFirestore(app); // older browsers: no saved copy, works the same online
      }
      return { app: app, auth: A.getAuth(app), db: db, A: A, F: F };
    });
    firebasePromise.catch(function () { firebasePromise = null; }); // try again next time if it failed
  }
  return firebasePromise;
}

// Starts App Check if a site key is set (see the note at the top).
// If it can't load (e.g. no signal), the hub carries on without it.
function startAppCheck(app) {
  const cfg = typeof APPCHECK_CONFIG !== "undefined" ? APPCHECK_CONFIG : null;
  if (!cfg || !cfg.siteKey) return Promise.resolve();
  // localhost is on the reCAPTCHA key's list of websites, so it works as normal.
  // The home Wi-Fi address (192.168…, for testing on the iPhone) isn't, so use a
  // "debug token" there instead. The first time, the browser's console prints
  // one: add it in Firebase console → App Check → Apps → ⋮ → Manage debug
  // tokens. Never put that token in the code or in Git.
  if (/^(192\.168|10)\./.test(location.hostname)) {
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }
  return import(FIREBASE_SDK + "firebase-app-check.js").then(function (AC) {
    const Provider = cfg.provider === "v3" ? AC.ReCaptchaV3Provider : AC.ReCaptchaEnterpriseProvider;
    AC.initializeAppCheck(app, { provider: new Provider(cfg.siteKey), isTokenAutoRefreshEnabled: true });
    showRecaptchaNote();
  }).catch(function (e) { console.warn("App Check didn't start", e); });
}

// Google's floating reCAPTCHA badge is hidden (css/team.css), so Google
// requires this line on the page instead.
function showRecaptchaNote() {
  if (document.querySelector(".recaptcha-note")) return;
  const p = document.createElement("p");
  p.className = "recaptcha-note";
  p.innerHTML = 'This site is protected by reCAPTCHA and the Google ' +
    '<a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacy Policy</a> and ' +
    '<a href="https://policies.google.com/terms" target="_blank" rel="noopener">Terms of Service</a> apply.';
  // After <main>, not inside it: the hub redraws <main> when you change view.
  const main = document.querySelector("main");
  if (main) main.after(p); else document.body.appendChild(p);
}

// Visitors are signed in "anonymously": no account or details, it just
// lets the security rules tell this phone apart from others.
async function signInVisitor() {
  const fb = await getFirebase();
  if (fb.auth.authStateReady) await fb.auth.authStateReady();
  if (!fb.auth.currentUser) await fb.A.signInAnonymously(fb.auth);
  return fb;
}
