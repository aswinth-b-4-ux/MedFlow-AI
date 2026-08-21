const db = require('./db');
const { genId } = require('./utils');
const { registerVisit } = require('./actions');

function seed() {
  const hospital = {
    id: genId(),
    name: 'City General Hospital',
    city: 'Chennai',
    address: '12 Anna Salai, Chennai',
    departments: [
      { name: 'Emergency', code: 'E', avgConsultationMinutes: 6 },
      { name: 'Cardiology', code: 'C', avgConsultationMinutes: 10 },
      { name: 'Orthopedics', code: 'O', avgConsultationMinutes: 14 },
      { name: 'General', code: 'G', avgConsultationMinutes: 7 },
    ],
  };
  db.hospitals.push(hospital);

  const doctorSeeds = [
    { name: 'Dr. Kumar', department: 'Cardiology', avgConsultationMinutes: 9 },
    { name: 'Dr. Sarah', department: 'Cardiology', avgConsultationMinutes: 11 },
    { name: 'Dr. Ravi', department: 'Orthopedics', avgConsultationMinutes: 14 },
    { name: 'Dr. Meera', department: 'General', avgConsultationMinutes: 7 },
    { name: 'Dr. Anand', department: 'Emergency', avgConsultationMinutes: 6 },
  ];
  doctorSeeds.forEach((d) => {
    db.doctors.push({
      id: genId(), hospital: hospital.id, name: d.name, department: d.department,
      avgConsultationMinutes: d.avgConsultationMinutes, status: 'available',
      currentConsultation: null, completedToday: 0,
    });
  });

  // A couple of pre-existing patients so dashboards aren't empty on first load
  registerVisit({ hospital: hospital.id, name: 'Patient 101', age: 45, gender: 'Male', phone: '9000000001', department: 'Cardiology', symptoms: [] });
  registerVisit({ hospital: hospital.id, name: 'Patient 102', age: 30, gender: 'Female', phone: '9000000002', department: 'Cardiology', symptoms: ['Mild Headache'] });
  registerVisit({ hospital: hospital.id, name: 'Patient 103', age: 60, gender: 'Male', phone: '9000000003', department: 'Orthopedics', symptoms: [] });

  console.log('Seeded hospital:', hospital.id, '-', hospital.name);
}

module.exports = seed;
