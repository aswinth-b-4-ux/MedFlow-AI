const API = 'https://medflow-backend-xxxx.onrender.com/api';
let currentHospital = null;
let currentVisit = null;
let selectedDoctorId = null;
let feedbackContext = null;

// ---------- API status check ----------
async function checkApi(){
  const pill = document.getElementById('apiStatus');
  try{
    const res = await fetch(API + '/health');
    if(!res.ok) throw new Error();
    pill.className = 'status-pill ok';
    pill.innerHTML = '<span class="dot"></span><span>Backend connected</span>';
    document.getElementById('navTabs').style.display = 'flex';
    return true;
  }catch(e){
    pill.className = 'status-pill err';
    pill.innerHTML = '<span class="dot"></span><span>Backend not reachable — start it with: node server.js</span>';
    return false;
  }
}

// ---------- Navigation ----------
function showView(name){
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-'+name).classList.add('active');
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active', b.dataset.view===name));
  if(name==='doctor') loadDoctors();
  if(name==='admin') loadAdmin();
}
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click', ()=>showView(b.dataset.view)));
document.querySelectorAll('.portal-card').forEach(c=>c.addEventListener('click', ()=>showView(c.dataset.go)));

// ---------- Patient: load hospitals into dropdown ----------
async function loadHospitals(){
  const res = await fetch(API + '/hospitals');
  const hospitals = await res.json();
  const sel = document.getElementById('fHospital');
  sel.innerHTML = '<option value="">— Select hospital —</option>' + hospitals.map(h=>`<option value="${h.id}">${h.name} (${h.city})</option>`).join('');
  sel.dataset.hospitals = JSON.stringify(hospitals);
  sel.addEventListener('change', ()=>{
    const h = hospitals.find(x=>x.id===sel.value);
    const dept = document.getElementById('fDept');
    dept.innerHTML = h ? h.departments.map(d=>`<option value="${d.name}">${d.name}</option>`).join('') : '';
  });
  sel.dispatchEvent(new Event('change'));
}

document.querySelectorAll('.symptom-chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    chip.classList.toggle('checked');
  });
});

document.getElementById('regForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const symptoms = [...document.querySelectorAll('.symptom-chip.checked')].map(c=>c.dataset.s);
  const payload = {
    hospital: document.getElementById('fHospital').value,
    name: document.getElementById('fName').value,
    age: Number(document.getElementById('fAge').value),
    gender: document.getElementById('fGender').value,
    phone: document.getElementById('fPhone').value,
    department: document.getElementById('fDept').value,
    symptoms,
  };
  if(!payload.hospital || !payload.department){ alert('Select hospital and department'); return; }
  const res = await fetch(API + '/patients/register-visit', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
  const data = await res.json();
  if(!res.ok){ alert(data.message || 'Registration failed'); return; }
  currentVisit = data;
  currentHospital = payload.hospital;
  renderTokenPanel();
  pollPatientStatus();
});

function renderTokenPanel(){
  const v = currentVisit;
  const panel = document.getElementById('tokenPanel');
  panel.innerHTML = `
    <div class="token-hero">
      <div><div style="font-size:10.5px;color:var(--dim);text-transform:uppercase;">Your Token</div><div class="tok">${v.token}</div></div>
      <div style="text-align:right; font-size:11.5px; color:var(--dim);">${v.patient.department}<br>Patient ID: ${v.patient.id.slice(-6).toUpperCase()}</div>
    </div>
    <div style="margin-top:16px;">
      <span class="badge ${v.triage.priority}">${v.triage.priority} PRIORITY</span>
      <div style="margin-top:10px;"><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--dim);"><span>Priority Score</span><span class="font-mono">${v.triage.score}/100</span></div>
      <div class="score-bar"><div class="score-bar-fg" style="width:${v.triage.score}%"></div></div></div>
      ${v.triage.reasons.length ? `<ul style="margin-top:10px; font-size:12px; color:var(--dim); list-style:none;">${v.triage.reasons.map(r=>`<li>✓ ${r}</li>`).join('')}</ul>` : ''}
    </div>
    <div class="predict-box" style="margin-top:16px;">
      <div style="font-size:10.5px;color:var(--dim);text-transform:uppercase;">AI Predicted Waiting Time</div>
      <div class="big" id="predictedWait">${v.waitPrediction.predictedWaitMinutes} min</div>
      <div class="font-mono" style="font-size:11px;color:var(--dim);" id="predictConfidence">confidence ${Math.round(v.waitPrediction.confidence*100)}%</div>
    </div>
    <div style="display:flex; justify-content:space-between; margin-top:14px; font-size:13px; background:#f8fafc; border-radius:10px; padding:12px 14px;">
      <span style="color:var(--dim);">Queue Position</span><span class="font-mono" id="queuePosition">—</span>
    </div>
  `;
}

async function pollPatientStatus(){
  if(!currentVisit) return;
  try{
    const res = await fetch(`${API}/patients/${currentVisit.patient.id}/status`);
    const data = await res.json();
    if(res.ok){
      const posEl = document.getElementById('queuePosition');
      const waitEl = document.getElementById('predictedWait');
      if(posEl) posEl.textContent = `${data.position} of ${data.queueLength}`;
      if(waitEl) waitEl.textContent = `${data.waitPrediction.predictedWaitMinutes} min`;
    }
  }catch(e){}
  setTimeout(pollPatientStatus, 5000);
}

// ---------- Doctor ----------
async function loadDoctors(){
  const hospitals = JSON.parse(document.getElementById('fHospital').dataset.hospitals || '[]');
  const hospitalId = hospitals[0]?.id;
  if(!hospitalId) return;
  const res = await fetch(`${API}/doctors?hospital=${hospitalId}`);
  const doctors = await res.json();
  const list = document.getElementById('doctorList');
  list.innerHTML = doctors.map(d=>`
    <div class="doc-card ${d.id===selectedDoctorId?'selected':''}" data-id="${d.id}">
      <div class="name">${d.name}</div><div class="dept">${d.department}</div>
      <div class="font-mono" style="font-size:10px;color:var(--dim);margin-top:6px;">${d.status} · queue: ${d.queueLength}</div>
    </div>`).join('');
  list.querySelectorAll('.doc-card').forEach(c=>c.addEventListener('click', ()=>{ selectedDoctorId=c.dataset.id; loadDoctors(); loadConsultPanel(); }));
}

async function loadConsultPanel(){
  if(!selectedDoctorId) return;
  const res = await fetch(`${API}/doctors/${selectedDoctorId}/queue`);
  const { doctor, queue } = await res.json();
  const panel = document.getElementById('consultPanel');
  let currentHtml = doctor.currentConsultation
    ? `<div class="card" style="padding:16px; background:#eff6ff; border-color:#bfdbfe; display:flex; justify-content:space-between; align-items:center;">
        <div><div style="font-size:10.5px;color:var(--dim);text-transform:uppercase;">Now Serving</div><div class="font-display" style="font-weight:800;font-size:20px;">In Consultation</div></div>
        <button class="btn btn-primary" id="completeBtn" style="width:auto;">Complete Consultation</button>
      </div>`
    : `<div class="card" style="padding:16px; display:flex; justify-content:space-between; align-items:center;">
        <span style="color:var(--dim); font-size:13px;">No patient in consultation</span>
        <button class="btn btn-primary" id="callNextBtn" style="width:auto;" ${queue.length===0?'disabled':''}>Call Next</button>
      </div>`;
  panel.innerHTML = `
    <h2 class="section">👨‍⚕️ ${doctor.name} — ${doctor.department}</h2>
    <p style="font-size:11.5px;color:var(--dim);margin-bottom:14px;">Status: ${doctor.status} · Queue length: ${queue.length}</p>
    ${currentHtml}
    <h3 style="font-size:12.5px;font-weight:700;margin:16px 0 8px;">Next Patients</h3>
    ${queue.length===0 ? '<div class="empty">Queue empty</div>' : queue.map(q=>`
      <div class="queue-row ${q.priority}"><span>${q.token} — ${q.patientDoc?.name||''}</span><span class="font-mono">${q.priority}</span></div>`).join('')}
    <div id="feedbackSlot"></div>
  `;
  if(doctor.currentConsultation) document.getElementById('completeBtn').addEventListener('click', completeConsultation);
  else if(queue.length>0) document.getElementById('callNextBtn').addEventListener('click', callNext);
}

async function callNext(){
  await fetch(`${API}/doctors/${selectedDoctorId}/call-next`, { method:'POST' });
  loadConsultPanel(); loadDoctors();
}
async function completeConsultation(){
  const res = await fetch(`${API}/doctors/${selectedDoctorId}/complete-consultation`, { method:'POST' });
  const data = await res.json();
  feedbackContext = { patient: data.consultation.patient, doctor: selectedDoctorId };
  await loadConsultPanel(); // wait for re-render to finish before touching #feedbackSlot, or it gets wiped
  loadDoctors();
  const slot = document.getElementById('feedbackSlot');
  let rating = 5;
  slot.innerHTML = `
    <div class="card" style="padding:14px; margin-top:14px; background:#f5f3ff;">
      <h3 style="font-size:12.5px;font-weight:700;margin-bottom:6px;">Collect Patient Feedback</h3>
      <div class="stars" id="starsRow">${[1,2,3,4,5].map(n=>`<span data-v="${n}" class="on">★</span>`).join('')}</div>
      <textarea id="feedbackComment" rows="2" placeholder="Patient comment…"></textarea>
      <button class="btn btn-primary" style="width:auto; margin-top:10px;" id="submitFeedbackBtn">Submit Feedback</button>
    </div>`;
  document.querySelectorAll('#starsRow span').forEach(s=>s.addEventListener('click', ()=>{
    rating = parseInt(s.dataset.v);
    document.querySelectorAll('#starsRow span').forEach(x=>x.classList.toggle('on', parseInt(x.dataset.v)<=rating));
  }));
  document.getElementById('submitFeedbackBtn').addEventListener('click', async ()=>{
    const hospitals = JSON.parse(document.getElementById('fHospital').dataset.hospitals || '[]');
    await fetch(`${API}/feedback`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({
      patient: feedbackContext.patient, doctor: feedbackContext.doctor, hospital: hospitals[0]?.id,
      rating, comment: document.getElementById('feedbackComment').value,
    })});
    slot.innerHTML = '<p style="color:var(--green); font-size:12px; margin-top:10px;">✓ Feedback submitted. Thank you!</p>';
  });
}

// ---------- Admin ----------
async function loadAdmin(){
  const hospitals = JSON.parse(document.getElementById('fHospital').dataset.hospitals || '[]');
  const hospitalId = hospitals[0]?.id;
  if(!hospitalId) return;

  const [twinRes, dashRes] = await Promise.all([
    fetch(`${API}/queue/${hospitalId}/twin`), fetch(`${API}/admin/${hospitalId}/dashboard`),
  ]);
  const twin = await twinRes.json();
  const dash = await dashRes.json();

  document.getElementById('twinGrid').innerHTML = twin.map(d=>{
    const color = d.occupancy>80?'var(--red)':d.occupancy>55?'var(--amber)':'var(--teal)';
    return `<div class="card dept-card">
      <div class="dept-top"><span class="dept-name">${d.department}</span><span class="font-mono" style="font-size:11px;color:var(--dim);">${d.occupancy}%</span></div>
      <div class="dept-wait" style="color:${color};">${d.avgWait} min</div>
      <div class="dept-stats"><span>Queue: ${d.queueLength}</span><span>Doctors: ${d.doctorsTotal}</span></div>
    </div>`;
  }).join('');

  const avgWaitAll = twin.length ? Math.round(twin.reduce((a,d)=>a+d.avgWait,0)/twin.length) : 0;
  document.getElementById('summaryRow').innerHTML = `
    <div class="card summary-card"><div class="lbl">Active Patients</div><div class="val">${dash.activePatients}</div></div>
    <div class="card summary-card"><div class="lbl">Avg Wait (all depts)</div><div class="val">${avgWaitAll} min</div></div>
    <div class="card summary-card"><div class="lbl">Satisfaction</div><div class="val">${dash.avgRating ?? '—'}${dash.avgRating?'/5':''}</div></div>
  `;

  const riskColor = { HIGH:'var(--red)', MEDIUM:'var(--amber)', LOW:'var(--teal)' };
  document.getElementById('congestionFeed').innerHTML = dash.congestion.length ? dash.congestion.map(c=>`
    <div class="alert-item ${c.risk==='HIGH'?'critical':''}">
      <b style="color:${riskColor[c.risk]}">${c.department} — ${c.risk} risk</b><br>
      Expected wait in ~30-60 min: ${c.futureWait} min (${c.futurePatients} patients)
    </div>`).join('') : '<div class="empty">Monitoring departments…</div>';

  document.getElementById('alertFeed').innerHTML = dash.alerts.length ? dash.alerts.map(a=>`
    <div class="alert-item ${a.level==='critical'?'critical':''}"><b>${a.title}</b><br>${a.detail}</div>`).join('') : '<div class="empty">No alerts yet.</div>';

  document.getElementById('feedbackFeed').innerHTML = dash.feedbacks.length ? dash.feedbacks.map(f=>`
    <div class="rec-item">${'★'.repeat(f.rating)}${'☆'.repeat(5-f.rating)} — "${f.comment}"<br>
    <span class="font-mono" style="font-size:10px;color:var(--brand-deep);">Overall: ${f.sentiment.overall} · Doctor: ${f.sentiment.doctorExperience} · Waiting: ${f.sentiment.waitingExperience}</span></div>`).join('') : '<div class="empty">No feedback submitted yet…</div>';
}

setInterval(()=>{ if(document.getElementById('view-admin').classList.contains('active')) loadAdmin(); }, 8000);
setInterval(()=>{ if(document.getElementById('view-doctor').classList.contains('active') && selectedDoctorId) loadDoctors(); }, 8000);

// ---------- Init ----------
(async function init(){
  const ok = await checkApi();
  if(ok) await loadHospitals();
  setInterval(checkApi, 10000);
})();
