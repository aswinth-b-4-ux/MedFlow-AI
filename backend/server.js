/**
 * MedFlow AI — Backend (zero-dependency edition, modular)
 *
 * Uses ONLY Node.js built-in modules (http, crypto). No npm install needed —
 * just run: node server.js
 *
 * No database — all data lives in memory (resets when you restart the
 * server). This is intentional for a fast, no-setup hackathon demo.
 *
 * Code is split into small modules:
 *   db.js       in-memory data store
 *   utils.js    id generation + tiny HTTP helpers
 *   ai.js       triage scoring, wait-time/congestion prediction, sentiment
 *   actions.js  registerVisit (shared by routes and the seed script)
 *   seed.js     populates demo data on startup
 *   routes.js   all REST route handlers
 *
 * API shape (same as the original single-file version):
 *   GET  /api/health
 *   GET  /api/hospitals
 *   GET  /api/hospitals/:id
 *   POST /api/patients/register-visit
 *   GET  /api/patients/:id/status
 *   GET  /api/doctors
 *   GET  /api/doctors/:id/queue
 *   POST /api/doctors/:id/call-next
 *   POST /api/doctors/:id/complete-consultation
 *   POST /api/doctors/:id/pause
 *   GET  /api/queue/:hospitalId/twin
 *   POST /api/feedback
 *   GET  /api/admin/:hospitalId/dashboard
 */
const http = require('http');
const { send } = require('./utils');
const handleRequest = require('./routes');
const seed = require('./seed');

const PORT = process.env.PORT || 5000;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  const method = req.method;

  if (method === 'OPTIONS') return send(res, 200, {});

  try {
    const matched = await handleRequest(req, res, path, method);
    if (!matched) send(res, 404, { message: `Route not found: ${path}` });
  } catch (err) {
    console.error(err);
    send(res, err.status || 500, { message: err.message || 'Internal server error' });
  }
});

seed();
server.listen(PORT, () => {
  console.log(`MedFlow AI backend (no database, zero dependencies) running on http://localhost:${PORT}`);
  console.log(`Try it: curl http://localhost:${PORT}/api/health`);
});
