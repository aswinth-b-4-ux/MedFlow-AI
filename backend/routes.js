const db = require('./db');
const { genId, send, readBody } = require('./utils');
const { deptQueue, deptDoctors, predictWaitTime, predictCongestion, analyzeSentiment } = require('./ai');
const { registerVisit } = require('./actions');

/**
 * Handles a single HTTP request. Returns true if a route matched (and a
 * response was sent), false otherwise (caller should send a 404).
 */
async function handleRequest(req, res, path, method) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let m;

  // ---- health ----
  if (path === '/api/health' && method === 'GET') {
    send(res, 200, { status: 'ok', service: 'medflow-ai-backend (no-db edition)' });
    return true;
  }

  // ---- hospitals ----
  if (path === '/api/hospitals' && method === 'GET') {
    send(res, 200, db.hospitals);
    return true;
  }
  if ((m = path.match(/^\/api\/hospitals\/([^/]+)$/)) && method === 'GET') {
    const hospital = db.hospitals.find((h) => h.id === m[1]);
    if (!hospital) { send(res, 404, { message: 'Hospital not found' }); return true; }
    send(res, 200, hospital);
    return true;
  }

  // ---- doctors ----
  if (path === '/api/doctors' && method === 'GET') {
    const hospitalId = url.searchParams.get('hospital');
    const list = hospitalId ? db.doctors.filter((d) => d.hospital === hospitalId) : db.doctors;
    const withQueue = list.map((d) => ({ ...d, queueLength: deptQueue(d.hospital, d.department).length }));
    send(res, 200, withQueue);
    return true;
  }
  if ((m = path.match(/^\/api\/doctors\/([^/]+)\/queue$/)) && method === 'GET') {
    const doctor = db.doctors.find((d) => d.id === m[1]);
    if (!doctor) { send(res, 404, { message: 'Doctor not found' }); return true; }
    const queue = deptQueue(doctor.hospital, doctor.department).map((q) => ({
      ...q, patientDoc: db.patients.find((p) => p.id === q.patient),
    }));
    send(res, 200, { doctor, queue });
    return true;
  }
  if ((m = path.match(/^\/api\/doctors\/([^/]+)\/call-next$/)) && method === 'POST') {
    const doctor = db.doctors.find((d) => d.id === m[1]);
    if (!doctor) { send(res, 404, { message: 'Doctor not found' }); return true; }
    if (doctor.currentConsultation) { send(res, 400, { message: 'Doctor already has a patient in consultation' }); return true; }
    const waiting = deptQueue(doctor.hospital, doctor.department);
    if (waiting.length === 0) { send(res, 400, { message: 'Queue is empty' }); return true; }
    const next = waiting[0];
    next.status = 'IN_CONSULTATION';
    next.calledAt = Date.now();
    const consultation = { id: genId(), queueEntry: next.id, patient: next.patient, doctor: doctor.id, startedAt: Date.now() };
    db.consultations.push(consultation);
    doctor.status = 'busy';
    doctor.currentConsultation = consultation.id;
    send(res, 200, { doctor, queueEntry: next, consultation });
    return true;
  }
  if ((m = path.match(/^\/api\/doctors\/([^/]+)\/complete-consultation$/)) && method === 'POST') {
    const doctor = db.doctors.find((d) => d.id === m[1]);
    if (!doctor || !doctor.currentConsultation) { send(res, 400, { message: 'No active consultation' }); return true; }
    const consultation = db.consultations.find((c) => c.id === doctor.currentConsultation);
    consultation.completedAt = Date.now();
    consultation.durationMinutes = Math.round((consultation.completedAt - consultation.startedAt) / 60000);
    const qEntry = db.queue.find((q) => q.id === consultation.queueEntry);
    if (qEntry) qEntry.status = 'COMPLETED';
    doctor.status = 'available';
    doctor.currentConsultation = null;
    doctor.completedToday += 1;
    send(res, 200, { doctor, consultation });
    return true;
  }
  if ((m = path.match(/^\/api\/doctors\/([^/]+)\/pause$/)) && method === 'POST') {
    const doctor = db.doctors.find((d) => d.id === m[1]);
    if (!doctor) { send(res, 404, { message: 'Doctor not found' }); return true; }
    const body = await readBody(req);
    doctor.status = body.paused ? 'paused' : (doctor.currentConsultation ? 'busy' : 'available');
    send(res, 200, doctor);
    return true;
  }

  // ---- patients ----
  if (path === '/api/patients/register-visit' && method === 'POST') {
    const body = await readBody(req);
    const result = registerVisit(body);
    send(res, 201, result);
    return true;
  }
  if ((m = path.match(/^\/api\/patients\/([^/]+)\/status$/)) && method === 'GET') {
    const patientId = m[1];
    const queueEntry = [...db.queue].reverse().find((q) => q.patient === patientId);
    if (!queueEntry) { send(res, 404, { message: 'No active queue entry found' }); return true; }
    const waiting = deptQueue(queueEntry.hospital, queueEntry.department);
    const position = waiting.findIndex((q) => q.id === queueEntry.id) + 1;
    const waitPrediction = predictWaitTime(queueEntry.hospital, queueEntry.department, queueEntry.id);
    send(res, 200, { queueEntry, position: position || waiting.length, queueLength: waiting.length, waitPrediction });
    return true;
  }

  // ---- queue / digital twin ----
  if ((m = path.match(/^\/api\/queue\/([^/]+)\/twin$/)) && method === 'GET') {
    const hospitalId = m[1];
    const departments = [...new Set(db.doctors.filter((d) => d.hospital === hospitalId).map((d) => d.department))];
    const snapshot = departments.map((dept) => {
      const waiting = deptQueue(hospitalId, dept);
      const docs = deptDoctors(hospitalId, dept);
      const activeDoctors = docs.filter((d) => d.status !== 'paused').length;
      const avgConsult = docs.length ? Math.round(docs.reduce((a, d) => a + d.avgConsultationMinutes, 0) / docs.length) : 10;
      const emergencyCount = waiting.filter((q) => q.priority === 'HIGH').length;
      const avgWait = Math.round((waiting.length * avgConsult) / Math.max(1, activeDoctors) + emergencyCount * 4);
      const occupancy = Math.min(100, Math.round((waiting.length / 12) * 100));
      return { department: dept, queueLength: waiting.length, doctorsTotal: docs.length, activeDoctors, avgWait, occupancy, emergencyCount };
    });
    send(res, 200, snapshot);
    return true;
  }

  // ---- feedback ----
  if (path === '/api/feedback' && method === 'POST') {
    const body = await readBody(req);
    const sentiment = analyzeSentiment(body.comment);
    const feedback = { id: genId(), ...body, sentiment, createdAt: Date.now() };
    db.feedbacks.push(feedback);
    send(res, 201, feedback);
    return true;
  }

  // ---- admin dashboard ----
  if ((m = path.match(/^\/api\/admin\/([^/]+)\/dashboard$/)) && method === 'GET') {
    const hospitalId = m[1];
    const doctors = db.doctors.filter((d) => d.hospital === hospitalId);
    const departments = [...new Set(doctors.map((d) => d.department))];
    const congestion = departments.map((dept) => predictCongestion(hospitalId, dept));
    const alerts = db.alerts.filter((a) => a.hospital === hospitalId).slice(0, 20);
    const activePatients = db.queue.filter((q) => q.hospital === hospitalId && q.status !== 'COMPLETED').length;
    const feedbacks = db.feedbacks.filter((f) => f.hospital === hospitalId);
    const avgRating = feedbacks.length ? +(feedbacks.reduce((a, f) => a + f.rating, 0) / feedbacks.length).toFixed(1) : null;
    const sentimentBreakdown = { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0, MIXED: 0 };
    feedbacks.forEach((f) => { if (f.sentiment?.overall) sentimentBreakdown[f.sentiment.overall]++; });
    send(res, 200, { doctors, congestion, alerts, activePatients, avgRating, feedbacks: feedbacks.slice(-10).reverse(), sentimentBreakdown });
    return true;
  }

  return false; // no route matched
}

module.exports = handleRequest;
