const db = require('./db');
const { genId } = require('./utils');

// ---------------------------------------------------------------------------
// AI logic: triage scoring, wait-time prediction, congestion prediction,
// sentiment analysis. Explainable heuristics (no ML libraries needed).
// ---------------------------------------------------------------------------
const SYMPTOM_WEIGHTS = {
  'Chest Pain': 40, 'Difficulty Breathing': 35, 'Heavy Bleeding': 45,
  'High Fever': 25, 'Severe Injury': 38, 'Mild Headache': 15,
};

function scoreTriage(symptoms = [], age = 0) {
  let score = 0;
  const reasons = [];
  symptoms.forEach((s) => { score += SYMPTOM_WEIGHTS[s] ?? 10; reasons.push(`${s} detected`); });
  if (age > 50) { score += 10; reasons.push('Age-related risk factor (50+)'); }
  score = Math.min(100, score);
  const priority = score >= 60 ? 'HIGH' : score >= 30 ? 'MEDIUM' : 'LOW';
  return { score, priority, reasons };
}

const priorityRank = { HIGH: 0, MEDIUM: 1, LOW: 2 };

function deptQueue(hospitalId, department, statuses = ['WAITING']) {
  return db.queue
    .filter((q) => q.hospital === hospitalId && q.department === department && statuses.includes(q.status))
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.joinedAt - b.joinedAt);
}

function deptDoctors(hospitalId, department) {
  return db.doctors.filter((d) => d.hospital === hospitalId && d.department === department);
}

function predictWaitTime(hospitalId, department, queueEntryId) {
  const waiting = deptQueue(hospitalId, department);
  const patientsAhead = queueEntryId ? Math.max(0, waiting.findIndex((q) => q.id === queueEntryId)) : waiting.length;
  const docs = deptDoctors(hospitalId, department);
  const avgConsultationTime = docs.length ? Math.round(docs.reduce((a, d) => a + d.avgConsultationMinutes, 0) / docs.length) : 10;
  const activeDoctors = Math.max(1, docs.filter((d) => d.status !== 'paused').length);
  const emergencyCount = waiting.filter((q) => q.priority === 'HIGH').length;
  const currentDelay = Math.round(Math.random() * 8);
  const predictedWaitMinutes = Math.max(3, Math.round((patientsAhead * avgConsultationTime) / activeDoctors + emergencyCount * 6 + currentDelay));
  const confidence = Math.round((78 + Math.random() * 15)) / 100;
  return { patientsAhead, avgConsultationTime, emergencyCount, currentDelay, predictedWaitMinutes, confidence };
}

function predictCongestion(hospitalId, department) {
  const waiting = deptQueue(hospitalId, department);
  const docs = deptDoctors(hospitalId, department);
  const avgConsultationTime = docs.length ? Math.round(docs.reduce((a, d) => a + d.avgConsultationMinutes, 0) / docs.length) : 10;
  const activeDoctors = Math.max(1, docs.filter((d) => d.status !== 'paused').length);
  const emergencyCount = waiting.filter((q) => q.priority === 'HIGH').length;
  const currentAvgWait = Math.round((waiting.length * avgConsultationTime) / activeDoctors + emergencyCount * 4);
  const arrivalRate = 1 + Math.random() * 2.5;
  const futurePatients = Math.round(waiting.length + arrivalRate * 3);
  const futureWait = Math.round(currentAvgWait + arrivalRate * 8);
  const risk = futureWait > 60 ? 'HIGH' : futureWait > 40 ? 'MEDIUM' : 'LOW';

  if (risk === 'HIGH') {
    db.alerts.unshift({
      id: genId(), hospital: hospitalId, department, level: 'critical',
      title: `${department} Congestion Predicted`,
      detail: `Department predicted to exceed 60 min waiting time (expected ${futureWait} min, ${futurePatients} patients).`,
      createdAt: Date.now(),
    });
  }
  return { department, currentQueueLength: waiting.length, futurePatients, futureWait, risk };
}

const POS_WORDS = ['excellent', 'helpful', 'great', 'good', 'friendly', 'fast', 'kind', 'satisfied', 'professional', 'clean'];
const NEG_WORDS = ['too long', 'waited', 'slow', 'rude', 'poor', 'bad', 'delay', 'uncomfortable', 'crowded', 'worst'];

function polarity(text) {
  const lower = text.toLowerCase();
  let pos = 0, neg = 0;
  POS_WORDS.forEach((w) => { if (lower.includes(w)) pos++; });
  NEG_WORDS.forEach((w) => { if (lower.includes(w)) neg++; });
  if (pos > neg) return 'POSITIVE';
  if (neg > pos) return 'NEGATIVE';
  return 'NEUTRAL';
}

function analyzeSentiment(comment) {
  if (!comment || !comment.trim()) return { overall: 'NEUTRAL', doctorExperience: 'NEUTRAL', waitingExperience: 'NEUTRAL' };
  const lower = comment.toLowerCase();
  const parts = lower.split(/\bbut\b|\bhowever\b/);
  const doctorExperience = polarity(parts[0] || lower);
  const waitingExperience = parts.length > 1 ? polarity(parts[1]) : (lower.includes('wait') ? polarity(lower) : 'NEUTRAL');
  let overall = 'MIXED';
  if (doctorExperience === waitingExperience) overall = doctorExperience;
  else if (doctorExperience === 'NEUTRAL') overall = waitingExperience;
  else if (waitingExperience === 'NEUTRAL') overall = doctorExperience;
  return { overall, doctorExperience, waitingExperience };
}

module.exports = {
  scoreTriage,
  priorityRank,
  deptQueue,
  deptDoctors,
  predictWaitTime,
  predictCongestion,
  analyzeSentiment,
};
