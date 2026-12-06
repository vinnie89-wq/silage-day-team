/* =========================================================
   Team hub – organisers only
   ---------------------------------------------------------
   Five tabs:
     Dashboard  registrations, payments, photos waiting, news – live
                from Firebase
     Meetings   moved to the organiser app (6 Dec 2026, plan P)
     Actions    moved to the organiser app, with the plan (6 Dec 2026)
     Documents  links to all the plans, grouped by section
     Tools      post news, approve photos, preview the visitor app…

   Firebase collections (organisers only – the security rules are
   kept with the visitor app: silage-day-visitor/firebase/firestore.rules):
     (meetings, actions, gantt and revisions are the organiser app's now)
     teamDocs/{id}  title, note, url, section, access, order
     config/facts   the key facts the visitor app shows – edited on facts.html
   It also READS the visitor app's registrations, checkins,
   pending (photos) and news for the dashboard.

   The document links are typed in through the app
   (or imported once – see "Import" on the Documents tab), so no
   private links are kept in this public code.
   ========================================================= */

const $ = (id) => document.getElementById(id);
const hub = $("hub");
const nav = $("team-nav");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// The show date – from the key facts (config/facts, A1); this is the fallback
let showDayIso = "2027-09-11";
const showDay = () => { const p = showDayIso.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const SECTIONS = ["Running the event", "Site and safety", "Exhibitors and traders", "Sponsors, marketing and money", "Event app", "Other"];
const ACCESS = { open: ["Open", "opens straight from the link"], sign: ["Sign in", "needs a free Claude account"], invite: ["Invite only", "organisers invited by the owner"] };

let fb, user;
let docs = [];
let tab = (location.hash || "#dashboard").slice(1);
let stops = [];

function msg(text) { const m = $("msg"); if (m) { m.hidden = !text; m.textContent = text || ""; } }
const tsMs = (v) => v && v.toMillis ? v.toMillis() : null;
const fmtDate = (ms, opts) => new Date(ms).toLocaleString("en-GB", opts || { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const fmtDay = (ms) => new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const toInput = (ms, withTime) => { if (!ms) return ""; const d = new Date(ms); const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString(); return withTime ? iso.slice(0, 16) : iso.slice(0, 10); };


/* ---------- Signing in ---------- */
async function start() {
  if (!firebaseConfigured()) { msg("Firebase isn't set up yet (js/firebase-config.js)."); $("signin").disabled = true; return; }
  fb = await getFirebase();
  const { A, auth } = fb;
  $("signin").onclick = () => A.signInWithPopup(auth, new A.GoogleAuthProvider())
    .catch((e) => msg(e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment"
      ? "Sign-in couldn't open here. Try opening the Team hub in Safari or Chrome instead of from the Home Screen."
      : "Sign-in didn't work: " + e.message));
  $("signout").onclick = signOut;
  A.onAuthStateChanged(auth, async (u) => {
    stops.forEach((s) => s()); stops = [];
    user = u && !u.isAnonymous ? u : null;
    $("signout").hidden = !user;
    $("who-short").textContent = user ? user.email : "Organisers only";
    if (!user) { nav.hidden = true; return showSignIn(); }
    try {
      // Check this account is on the organisers' list before showing anything
      await fb.F.getDocs(fb.F.query(fb.F.collection(fb.db, "meetings"), fb.F.limit(1)));
    } catch (e) {
      nav.hidden = true;
      return showSignIn("This Google account (" + user.email + ") isn't on the organisers' list. Ask for it to be added to firebase/firestore.rules, or sign out and use another account.");
    }
    nav.hidden = false;
    listen();
    show();
  });
}

function showSignIn(text) {
  hub.innerHTML = '<section class="card" id="signin-card"><h1 class="page-title">Team hub</h1>' +
    '<p>For the Pembrokeshire Silage Day organising team. Sign in with your organiser Google account.</p>' +
    (user ? '' : '<button type="button" class="btn" id="signin">Sign in with Google</button>') +
    '<p class="map-message" id="msg" hidden></p></section>';
  if (!user) $("signin").onclick = () => fb.A.signInWithPopup(fb.auth, new fb.A.GoogleAuthProvider()).catch((e) => msg("Sign-in didn't work: " + e.message));
  if (text) msg(text);
}

async function signOut() {
  await fb.A.signOut(fb.auth);
  // Remove the saved copy of team data from this device (for shared phones/computers)
  try { await fb.F.terminate(fb.db); await fb.F.clearIndexedDbPersistence(fb.db); } catch (e) {}
  location.reload();
}


/* ---------- Live data ---------- */
function listen() {
  const { F, db } = fb;
  stops.push(F.onSnapshot(F.query(F.collection(db, "teamDocs"), F.orderBy("order", "asc"), F.limit(300)), (s) => {
    docs = s.docs.map((d) => ({ id: d.id, ...d.data() })); if (tab === "docs") show();
  }));
}

window.addEventListener("hashchange", () => { tab = (location.hash || "#dashboard").slice(1); show(); window.scrollTo(0, 0); });

function show() {
  if (!user) return;
  if (!["dashboard", "meetings", "actions", "docs", "tools"].includes(tab)) tab = "dashboard";
  nav.querySelectorAll("a").forEach((a) => { if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  ({ dashboard: showDashboard, meetings: showMeetings, actions: showActions, docs: showDocs, tools: showTools })[tab]();
}



/* ---------- Dashboard ---------- */
let stats = null, statsAt = 0, statsLoading = false;
async function loadStats() {
  if (statsLoading) return;
  statsLoading = true;
  const { F, db } = fb;
  const s = { groups: 0, people: 0, adult: 0, child: 0, under5: 0, week: 0, paid: 0, photos: 0, newsLive: 0, newsScheduled: 0, latest: null, errors: [],
    prices: null, expected: 0, taken: 0 };
  const types = {}; // "CODE|n" → ticket type, to price what's been paid
  try {
    // Prices are key facts now (config/facts, G5); config/prices is the old place
    const fa = await F.getDoc(F.doc(db, "config", "facts"));
    if (fa.exists()) { const f = fa.data(); s.prices = { adult: f.adult, child: f.child, show: !!f.showPrices }; if (f.date) showDayIso = f.date; }
    else { const pr = await F.getDoc(F.doc(db, "config", "prices")); if (pr.exists()) s.prices = pr.data(); }
  } catch (e) { s.errors.push("prices"); }
  const priceOf = (type) => !s.prices ? 0 : type === "adult" ? Number(s.prices.adult) || 0 : type === "child" ? Number(s.prices.child) || 0 : 0;
  const weekAgo = Date.now() - 7 * 864e5;
  try {
    const regs = await F.getDocs(F.collection(db, "registrations"));
    regs.forEach((d) => {
      const r = d.data(); s.groups++;
      (r.members || []).forEach((m) => { s.people++; if (s[m.type] !== undefined) s[m.type]++; types[d.id + "|" + m.n] = m.type; s.expected += priceOf(m.type); });
      if (tsMs(r.createdAt) > weekAgo) s.week++;
    });
  } catch (e) { s.errors.push("registrations"); }
  try {
    const ch = await F.getDocs(F.collection(db, "checkins"));
    ch.forEach((d) => { (d.data().paid || []).forEach((n) => { s.paid++; s.taken += priceOf(types[d.id + "|" + n]); }); });
  } catch (e) { s.errors.push("payments"); }
  try {
    const c = await F.getCountFromServer(F.collection(db, "pending"));
    s.photos = c.data().count;
  } catch (e) { s.errors.push("photos"); }
  try {
    const n = await F.getDocs(F.query(F.collection(db, "news"), F.orderBy("publishAt", "desc"), F.limit(50)));
    const now = Date.now();
    n.forEach((d) => {
      const p = d.data(), pub = tsMs(p.publishAt), hide = tsMs(p.hideAt);
      if (pub > now) s.newsScheduled++;
      else if (!hide || hide > now) { s.newsLive++; if (!s.latest) s.latest = p.titleEn || p.titleCy; }
    });
  } catch (e) { s.errors.push("news"); }
  stats = s; statsAt = Date.now(); statsLoading = false;
  if (tab === "dashboard") showDashboard();
}

function showDashboard() {
  if (!stats || Date.now() - statsAt > 60000) loadStats(); // figures refresh at most once a minute
  const s = stats;
  const days = Math.max(0, Math.ceil((showDay() - new Date().setHours(0, 0, 0, 0)) / 864e5));
  const tile = (num, label, link, warn) => '<a class="dash-tile' + (warn ? " warn" : "") + '" href="' + link + '"><b>' + num + '</b><span>' + label + '</span></a>';
  hub.innerHTML =
    '<h1 class="page-title">Dashboard</h1>' +
    '<div class="countdown"><b>' + days + '</b><div>days to go until<br><strong>' + showDay().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + '</strong></div></div>' +
    movedCard("The plan, actions and meetings have moved.") +
    '<section class="card"><h2>🎟️ Tickets</h2>' + (s ?
      '<div class="dash-grid">' + tile(s.groups, "groups registered", "#dashboard") + tile(s.people, "people", "#dashboard") +
        tile(s.week, "new groups this week", "#dashboard") + tile(s.paid, "paid at the gate", "#dashboard") + '</div>' +
      (s.prices ? '<p class="money-line">💷 <b>' + money(s.expected) + '</b> expected at the gate if everyone comes · <b>' + money(s.taken) + '</b> taken so far' +
        (s.prices.show ? '' : ' <span class="muted">(using the proposed prices – not yet shown to visitors)</span>') + '</p>'
        : '<p class="muted">Set ticket prices in <a href="facts.html">Key facts</a> to see expected takings.</p>') +
      '<p class="muted">' + s.adult + (s.adult === 1 ? ' adult' : ' adults') + ' · ' + s.child + (s.child === 1 ? ' child' : ' children') + ' · ' + s.under5 + ' under-5' + (s.under5 === 1 ? '' : 's') + '</p>'
      : '<p class="muted">Loading…</p>') + '</section>' +
    '<section class="card"><h2>📷 Photos and 📣 news</h2>' + (s ?
      '<div class="dash-grid">' + tile(s.photos, "photos waiting", "photos.html", s.photos > 0) +
        tile(s.newsLive, "news posts live", "https://silage-day-organiser.web.app/news") + tile(s.newsScheduled, "scheduled", "https://silage-day-organiser.web.app/news") + '</div>' +
      (s.latest ? '<p class="muted">Latest: ' + esc(s.latest) + '</p>' : '')
      : '<p class="muted">Loading…</p>') + '</section>' +
    (s && s.errors.length ? '<p class="form-error">Couldn\'t load: ' + s.errors.join(", ") + '. Check the security rules include the team hub section.</p>' : '') +
    '<div class="pad-x"><button type="button" class="btn alt" id="refresh">↻ Refresh figures</button></div>';
  $("refresh").onclick = () => { stats = null; statsAt = 0; showDashboard(); };
}

// "meet.google.com/abc" → "https://meet.google.com/abc" (people rarely type the https://)
function fixLink(v) {
  v = (v || "").trim();
  if (!v) return "";
  return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : "https://" + v.replace(/^\/+/, "");
}

function money(n) { return "£" + (Number.isInteger(n) ? n.toLocaleString("en-GB") : n.toFixed(2)); }

/* ---------- Plan, Actions and Meetings: moved ----------
   Retired 6 December 2026 (organiser plan P, step P7): the plan (Gantt
   chart), actions, meetings and revisions are kept in the organiser app
   now, with a Google Sheet "Plan and actions" kept in step. The lists are
   the same in Firebase (gantt, actions, meetings, revisions); nothing was
   deleted. The old code is in Git history. */
const ORG = "https://silage-day-organiser.web.app";
function movedCard(lead) {
  const b = (path, label, alt) => '<a class="btn' + (alt ? ' alt' : '') + '" href="' + ORG + path + '">' + label + '</a>';
  return '<section class="card"><p><b>' + lead + '</b> The plan (the Gantt chart), every action under its objective, meetings and revisions are in the organiser app, and in the Google Sheet "Plan and actions", kept in step with it.</p>' +
    '<div class="meet-links">' + b("/plan", "Open the Plan") + b("/actions", "Actions", true) + b("/meetings", "Meetings", true) + '</div>' +
    '<p class="note">Sign in with your own email. Admins and leads can see them; leads change the status and comments of their own actions.</p></section>';
}
function showMeetings() {
  hub.innerHTML = '<h1 class="page-title">Meetings have moved</h1>' + movedCard("Meetings are now in the organiser app.");
}
function showActions() {
  hub.innerHTML = '<h1 class="page-title">Actions have moved</h1>' + movedCard("Actions are now in the organiser app.");
}

/* ---------- Documents ---------- */
let editingDocs = false;
function showDocs() {
  const bySection = {};
  docs.forEach((d) => (bySection[d.section] ||= []).push(d));
  const order = SECTIONS.concat(Object.keys(bySection).filter((s) => !SECTIONS.includes(s)));
  hub.innerHTML = '<h1 class="page-title">Documents</h1>' +
    '<p class="key">' + Object.entries(ACCESS).map(([k, v]) => '<span><span class="badge ' + k + '">' + v[0] + '</span> ' + v[1] + '</span>').join(" ") + '</p>' +
    (docs.length ? order.filter((s) => bySection[s]).map((s) =>
      '<h2 class="admin-h">' + esc(s) + '</h2><ul class="doc-list">' + bySection[s].map(docItem).join("") + '</ul>').join("")
      : '<section class="card"><p>No documents yet. Use <b>Import</b> below to bring in the list from the old Team hub, or add them one by one.</p></section>') +
    '<div class="pad-x doc-actions"><button type="button" class="btn alt" id="toggle-edit">' + (editingDocs ? "Done editing" : "✏️ Edit list") + '</button>' +
    '<button type="button" class="btn alt" id="add-doc">＋ Add a document</button>' +
    '<button type="button" class="btn alt" id="import-docs">⤓ Import</button></div><div id="doc-form"></div>';
  $("toggle-edit").onclick = () => { editingDocs = !editingDocs; showDocs(); };
  $("add-doc").onclick = () => docForm(null);
  $("import-docs").onclick = importForm;
  hub.querySelectorAll("[data-edit-doc]").forEach((b) => b.onclick = (e) => { e.preventDefault(); docForm(docs.find((d) => d.id === b.dataset.editDoc)); });
}
function docItem(d) {
  const a = ACCESS[d.access] ? d.access : "sign";
  return '<li><a href="' + esc(d.url) + '" target="_blank" rel="noopener"><span><b>' + esc(d.title) + '</b>' + (d.note ? '<small>' + esc(d.note) + '</small>' : '') + '</span>' +
    (editingDocs ? '<button type="button" class="btn alt small" data-edit-doc="' + d.id + '">Edit</button>' : '<span class="badge ' + a + '">' + ACCESS[a][0] + '</span>') + '</a></li>';
}
function docForm(d) {
  $("doc-form").innerHTML = '<form class="card form-card" id="df"><h2>' + (d ? "Edit document" : "Add a document") + '</h2>' +
    '<label class="field" for="d-title">Title</label><input class="input" id="d-title" required maxlength="120" value="' + esc(d ? d.title : "") + '">' +
    '<label class="field" for="d-note">Short description (optional)</label><input class="input" id="d-note" maxlength="200" value="' + esc(d ? d.note : "") + '">' +
    '<label class="field" for="d-url">Link</label><input class="input" id="d-url" type="text" inputmode="url" autocapitalize="off" spellcheck="false" required value="' + esc(d ? d.url : "") + '">' +
    '<label class="field" for="d-section">Section</label><select class="input" id="d-section">' + SECTIONS.map((s) => '<option' + (d && d.section === s ? " selected" : "") + '>' + s + '</option>').join("") + '</select>' +
    '<label class="field" for="d-access">Who can open it</label><select class="input" id="d-access">' + Object.entries(ACCESS).map(([k, v]) => '<option value="' + k + '"' + (d && d.access === k ? " selected" : "") + '>' + v[0] + ' – ' + v[1] + '</option>').join("") + '</select>' +
    '<button type="submit" class="btn">Save</button>' + (d ? '<button type="button" class="btn alt" id="df-del">Remove from list</button>' : '') +
    '<button type="button" class="btn alt" id="df-cancel">Cancel</button></form>';
  $("df").scrollIntoView({ behavior: "smooth" });
  $("df-cancel").onclick = () => { $("doc-form").innerHTML = ""; };
  if (d) $("df-del").onclick = async () => { if (confirm("Remove this document from the list? (The document itself isn't deleted.)")) { await fb.F.deleteDoc(fb.F.doc(fb.db, "teamDocs", d.id)); $("doc-form").innerHTML = ""; } };
  $("df").onsubmit = async (e) => {
    e.preventDefault();
    const { F, db } = fb;
    const data = { title: $("d-title").value.trim(), note: $("d-note").value.trim(), url: fixLink($("d-url").value),
      section: $("d-section").value, access: $("d-access").value };
    if (d) await F.updateDoc(F.doc(db, "teamDocs", d.id), data);
    else await F.addDoc(F.collection(db, "teamDocs"), Object.assign(data, { order: docs.length ? Math.max(...docs.map((x) => x.order || 0)) + 1 : 1 }));
    $("doc-form").innerHTML = "";
  };
}
// One-off import: paste the list (JSON) that came with this update
function importForm() {
  $("doc-form").innerHTML = '<form class="card form-card" id="if"><h2>Import</h2>' +
    '<p>Choose the <b>team-hub-import.json</b> file – or paste its contents in the box. It adds the documents in it to the hub (anything already there is kept, and nothing is added twice). Meetings, actions and plan tasks are kept in the organiser app now, so they’re left out.</p>' +
    '<label class="field" for="imp-file">The file</label><input class="input" id="imp-file" type="file" accept=".json,application/json,text/plain">' +
    '<label class="field" for="imp">…or paste the text</label><textarea class="input" id="imp" rows="6" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea>' +
    '<p class="form-error" id="if-err" hidden></p><button type="submit" class="btn">Import</button>' +
    '<button type="button" class="btn alt" id="if-cancel">Cancel</button></form>';
  $("if-cancel").onclick = () => { $("doc-form").innerHTML = ""; };
  $("if").onsubmit = async (e) => {
    e.preventDefault();
    const err = (t) => { $("if-err").textContent = t; $("if-err").hidden = false; };
    let text = $("imp").value;
    const file = $("imp-file").files[0];
    if (file) text = await file.text();
    // Forgive the usual copy-and-paste damage: curly "smart" quotes, stray text around it
    text = text.replace(/^\uFEFF/, "").replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/[\u2018\u2019]/g, "'");
    const first = text.indexOf("{"), last = text.lastIndexOf("}");
    let data;
    try { data = JSON.parse(text.slice(first, last + 1)); }
    catch (x) { return err(file ? "That file isn't the import file – choose team-hub-import.json." : "That isn't valid import text. Easiest fix: use 'The file' above and choose team-hub-import.json instead of pasting."); }
    const { F, db } = fb;
    const batch = F.writeBatch(db);
    let order = docs.length ? Math.max(...docs.map((x) => x.order || 0)) : 0, n = 0;
    (data.documents || []).forEach((d) => {
      if (!d.title || !d.url || docs.some((x) => x.url === d.url)) return;
      batch.set(F.doc(F.collection(db, "teamDocs")), { title: String(d.title), note: String(d.note || ""), url: String(d.url),
        section: String(d.section || "Other"), access: ACCESS[d.access] ? d.access : "sign", order: ++order }); n++;
    });
    try {
      await batch.commit();
      $("doc-form").innerHTML = '<p class="map-message">Imported ' + n + ' documents. ✓</p>';
    }
    catch (x) { err("That didn't save: " + x.message); }
  };
}


/* ---------- Tools ---------- */
function showTools() {
  const t = (href, icon, title, note) => '<li><a href="' + href + '"' + (href.startsWith("http") ? ' target="_blank" rel="noopener"' : '') + '><span><b>' + icon + ' ' + title + '</b><small>' + note + '</small></span><span aria-hidden="true">→</span></a></li>';
  hub.innerHTML = '<h1 class="page-title">Tools</h1>' +
    '<h2 class="admin-h">Visitor app</h2><ul class="doc-list">' +
      t("facts.html", "📌", "Key facts", "Date, times, venue, charities, entry and raffle prices – from the key assumptions register") +
      t("https://silage-day-organiser.web.app/news", "📣", "News and alerts (organiser app)", "News is written in the organiser app now (admins): posts, urgent alerts and alerts on visitors’ phones") +
      t("raffle.html", "🎁", "Raffle", "Prizes, tickets sold, the draw and the raffle record") +
      t("https://silage-day-organiser.web.app/sponsors", "🤝", "Sponsors (organiser app)", "Sponsors are kept in the organiser app now (admins): the tracker, logos, fields and offers") +
      t("photos.html", "📷", "Approve photos", "Check visitors' photos before they appear") +
      t("https://silage-day-visitor.web.app/map.html?preview=1", "⏱️", "Preview the show day", "The visitor app with a time slider – try it at 14:40") +
      t("https://silage-day-visitor.web.app/", "📱", "Open the visitor app", "As visitors see it") +
    '</ul><h2 class="admin-h">Plan, actions and meetings</h2><ul class="doc-list">' +
      t(ORG + "/plan", "📈", "Plan (organiser app)", "The Gantt chart and critical path: click an objective for its actions") +
      t(ORG + "/actions", "✅", "Actions (organiser app)", "Every action, under its objective") +
      t(ORG + "/meetings", "🗓️", "Meetings (organiser app)", "Next meeting, notes, and the actions agreed") +
    '</ul><h2 class="admin-h">Behind the scenes</h2><ul class="doc-list">' +
      t("https://console.firebase.google.com/project/silage-day/firestore/databases/-default-/data", "🔥", "Firebase database", "Registrations, payments, news and photos – the raw data") +
      t("https://github.com/vinnie89-wq/silage-day-visitor", "🐙", "Visitor app code (GitHub)", "Where changes to the visitor app are made") +
      t("https://github.com/vinnie89-wq/silage-day-team", "🐙", "Team hub code (GitHub)", "Where changes to this app are made") +
    '</ul><p class="pad-x muted">Signed in as ' + esc(user.email) + '.</p>';
}

start();
