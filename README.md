# MedFlow AI — No-Database Demo (Run in 10 seconds)

This is the simplified version: **no MongoDB, no npm install, no build step.**
Split into small, readable files — no framework, still zero npm dependencies.

## What's inside

```
medflow-split/
├── backend/
│   ├── server.js     Entry point — creates the HTTP server, starts seed(), listens
│   ├── routes.js      All REST route handlers (matches paths, calls the logic below)
│   ├── actions.js      registerVisit() — shared by routes.js and seed.js
│   ├── ai.js            Triage scoring, wait-time/congestion prediction, sentiment
│   ├── db.js              In-memory data store (just the collections)
│   ├── seed.js             Populates demo data (1 hospital, 5 doctors, 3 patients)
│   └── utils.js             genId(), send(), readBody() helpers
└── frontend/
    ├── index.html    Page structure only, links to style.css and app.js
    ├── style.css       All styling (moved out of the old <style> block)
    └── app.js            All frontend logic (moved out of the old <script> block)
```

Still zero dependencies: the backend files just `require()` each other and
Node's built-in `http`/`crypto` modules — no npm install needed. The frontend
is still plain HTML/CSS/JS, just three files instead of one.

## How to run

**Step 1 — Start the backend** (needs Node.js installed, nothing else):

```bash
cd backend
node server.js
```

You should see:
```
MedFlow AI backend (no database, zero dependencies) running on http://localhost:5000
```
Leave this terminal window open — the backend needs to keep running.

**Step 2 — Open the frontend:**

Just double-click `frontend/index.html`, or open it in your browser via
`File > Open`. That's it — no server needed for the frontend. (Keep
`style.css` and `app.js` in the same folder as `index.html` — the page
loads them by relative path.)

You'll see a green **"● Backend connected"** pill top-right once it's talking
to the backend. If it says "Backend not reachable," make sure Step 1's
terminal is still running.

## What you can demo

1. **Patient Portal** → select the seeded hospital → fill in "Rahul", age 56,
   Cardiology, check "Chest Pain" + "Difficulty Breathing" → Generate Token
   → see **HIGH priority (score 85/100)** with explainable reasons + AI wait
   time prediction.
2. **Doctor Dashboard** → click Dr. Kumar → **Call Next** → **Complete
   Consultation** → leave feedback: *"Doctor was excellent but I waited too
   long"* → sentiment auto-splits into Doctor: POSITIVE / Waiting: NEGATIVE.
3. **Admin Command Center** → Digital Hospital Twin cards per department,
   congestion risk predictions, live alert log, and the feedback you just
   submitted with its sentiment breakdown.

Everything you do in one browser tab is visible from any other tab pointed
at the same backend (open `index.html` twice to simulate multiple users).

## Why no database?

This trades persistence for zero setup time — perfect for a live hackathon
demo where you don't want to depend on internet access to MongoDB Atlas.
Restarting `node server.js` resets everything back to the seeded demo data
(1 hospital, 5 doctors, 3 starter patients).

If you later want real persistence, the full MERN version (with MongoDB,
Express, Socket.IO, JWT auth, and separate login pages) is available as a
separate deliverable — ask and it'll be provided again.
