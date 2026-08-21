const db = require('./db');
const { genId } = require('./utils');
const { scoreTriage, predictWaitTime } = require('./ai');

// ---------------------------------------------------------------------------
// Core actions (shared by route handlers and the seed script)
// ---------------------------------------------------------------------------
function registerVisit({ hospital, name, age, gender, phone, department, symptoms = [] }) {
  const hospitalDoc = db.hospitals.find((h) => h.id === hospital);
  if (!hospitalDoc) throw { status: 404, message: 'Hospital not found' };
  const deptConfig = hospitalDoc.departments.find((d) => d.name === department);
  if (!deptConfig) throw { status: 400, message: 'Department not offered by this hospital' };

  const patient = { id: genId(), hospital, name, age, gender, phone, department, symptoms, createdAt: Date.now() };
  db.patients.push(patient);

  const { score, priority, reasons } = scoreTriage(symptoms, age);
  const seq = db.queue.filter((q) => q.hospital === hospital && q.department === department).length + 1;
  const token = `${deptConfig.code}-${100 + seq}`;

  const queueEntry = { id: genId(), hospital, patient: patient.id, department, token, priority, status: 'WAITING', joinedAt: Date.now() };
  db.queue.push(queueEntry);

  db.alerts.unshift({
    id: genId(), hospital, department, level: 'warning',
    title: `New patient registered: ${token}`,
    detail: `${name} (${department}) triaged as ${priority} priority, score ${score}/100.`,
    createdAt: Date.now(),
  });

  const waitPrediction = predictWaitTime(hospital, department, queueEntry.id);
  return { patient, triage: { score, priority, reasons }, token, queueEntry, waitPrediction };
}

module.exports = { registerVisit };
