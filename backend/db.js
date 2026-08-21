/**
 * In-memory "database". All data lives here and resets when the server restarts.
 * This is intentional for a fast, no-setup hackathon demo — see README.md.
 */
const db = {
  hospitals: [],
  doctors: [],
  patients: [],
  queue: [],       // { id, hospital, patient, department, token, priority, status, joinedAt }
  consultations: [],
  feedbacks: [],
  alerts: [],
};

module.exports = db;
