const currentUser = Auth.getUser() || {};
document.getElementById('greetName').textContent = currentUser.fullName ? `, ${currentUser.fullName.split(' ')[0]}` : '';

const MIN_DAYS_BETWEEN_DONATIONS = 56;
const LOW_THRESHOLD = 10;
const CRITICAL_THRESHOLD = 4;
const MAX_VIAL_UNITS = 50;

const EMERGENCY_CONTACTS = {
  bloodBank: '+91 452 123 4567',
  hospital: '+91 452 765 4321',
  helpline: '1800 123 4567',
  email: 'support@lifelineblood.org'
};

// ---- Toast helper (only define if nav.js / elsewhere hasn't already) ----
if (typeof window.showToast !== 'function') {
  window.showToast = function (message, type = 'success') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    setTimeout(() => { toast.className = 'toast'; }, 3200);
  };
}

function statusForUnits(units){
  if (units <= CRITICAL_THRESHOLD) return { cls:'critical', label:'Critical' };
  if (units <= LOW_THRESHOLD) return { cls:'low', label:'Low' };
  return { cls:'ok', label:'Healthy' };
}

function urgencyBadge(urgency){
  const u = (urgency || '').toUpperCase();
  if (u === 'CRITICAL' || u === 'URGENT') return `<span class="badge urgent">${urgency}</span>`;
  return `<span class="badge pending">${urgency || 'Routine'}</span>`;
}
function statusBadge(status){
  const s = (status || '').toLowerCase();
  return `<span class="badge ${s}">${status}</span>`;
}

function daysUntilEligible(lastDonationDate){
  if (!lastDonationDate) return 0;
  const last = new Date(lastDonationDate);
  const nextEligible = new Date(last.getTime() + MIN_DAYS_BETWEEN_DONATIONS * 86400000);
  const diffDays = Math.ceil((nextEligible - new Date()) / 86400000);
  return Math.max(0, diffDays);
}

function nextEligibleDate(lastDonationDate){
  if (!lastDonationDate) return null;
  const last = new Date(lastDonationDate);
  return new Date(last.getTime() + MIN_DAYS_BETWEEN_DONATIONS * 86400000);
}

function formatDate(d){
  if (!d) return '—';
  const date = new Date(d);
  if (isNaN(date)) return d;
  return date.toLocaleDateString();
}

/* ---------- Safe helper for optional/not-yet-built API endpoints ---------- */
function safeApiCall(fn, fallback){
  if (typeof fn === 'function'){
    return fn().catch(() => fallback);
  }
  return Promise.resolve(fallback);
}

/* ---------- Statistics cards (#statsGrid) ---------- */
function renderStats(donor, requests, history){
  const grid = document.getElementById('statsGrid');
  if (!grid) return;

  const bloodType = (donor && donor.bloodType) || currentUser.bloodType || '—';
  const eligible = !!(donor && donor.eligible);

  grid.innerHTML = `
    <div class="stat-card">
      <span class="eyebrow">My blood group</span>
      <div class="value">${bloodType}</div>
    </div>
    <div class="stat-card">
      <span class="eyebrow">Total donations</span>
      <div class="value">${(history || []).length}</div>
    </div>
    <div class="stat-card">
      <span class="eyebrow">Total requests</span>
      <div class="value">${(requests || []).length}</div>
    </div>
    <div class="stat-card">
      <span class="eyebrow">Eligibility status</span>
      <div class="value" style="font-size:1.1rem;color:${eligible ? 'var(--success)' : 'var(--primary)'}">
        ${eligible ? 'Eligible' : 'Not eligible'}
      </div>
    </div>
  `;
}

/* ---------- Full donor profile (#profileCards) ---------- */
function renderProfileCards(donor){
  const grid = document.getElementById('profileCards');
  if (!grid) return;

  const d = donor || {};
  const eligible = !!d.eligible;
  const nextDate = nextEligibleDate(d.lastDonationDate);

  const fields = [
    ['Full name', currentUser.fullName || d.fullName],
    ['Email', currentUser.email || d.email],
    ['Phone number', currentUser.phone || d.phone],
    ['Blood group', d.bloodType || currentUser.bloodType],
    ['Age', d.age || currentUser.age],
    ['Last donation date', formatDate(d.lastDonationDate)],
    ['Next eligible donation date', nextDate ? formatDate(nextDate) : '—'],
    ['Eligibility status', eligible ? 'Eligible' : 'Not eligible']
  ];

  grid.innerHTML = fields.map(([label, value]) => `
    <div class="profile-field">
      <span class="label">${label}</span>
      <span class="value">${value ?? '—'}</span>
    </div>
  `).join('');
}

/* ---------- Eligibility card (#eligibilityCard) ---------- */
function renderEligibilityCard(donor){
  const card = document.getElementById('eligibilityCard');
  if (!card) return;

  const d = donor || {};
  const eligible = !!d.eligible;
  const daysLeft = daysUntilEligible(d.lastDonationDate);
  const nextDate = nextEligibleDate(d.lastDonationDate);

  card.className = `eligibility-card ${eligible ? 'is-eligible' : 'is-not-eligible'}`;
  card.innerHTML = `
    <span class="status-text">${eligible ? 'Eligible to donate' : 'Not eligible'}</span>
    <span class="next-date">Next eligible donation date: ${nextDate ? formatDate(nextDate) : '—'}</span>
    ${(!eligible && daysLeft > 0) ? `<span class="days-left">${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining</span>` : ''}
  `;
}

/* ---------- Blood availability card (#bloodBagCard) ---------- */
function renderBloodBagCard(bloodType, inventory){
  const card = document.getElementById('bloodBagCard');
  if (!card) return;

  const item = (inventory || []).find(i => i.bloodType === bloodType);
  const units = item ? item.units : 0;
  const status = statusForUnits(units);

  card.innerHTML = `
    <div class="blood-bag-icon" aria-hidden="true">
      <svg viewBox="0 0 64 80" width="52" height="64">
        <path d="M32 4 L32 18 M20 18 H44 C50 18 54 24 54 32 V58 C54 70 44 76 32 76 C20 76 10 70 10 58 V32 C10 24 14 18 20 18 Z"
              fill="var(--primary-soft)" stroke="var(--primary)" stroke-width="2.5" />
      </svg>
    </div>
    <div class="blood-bag-info">
      <span class="type">${bloodType || '—'}</span>
      <span class="units">${units} units available</span>
      <span class="status ${status.cls}">${status.label}</span>
    </div>
  `;
}

/* ---------- My requests (#myRequestsBody) — unchanged behaviour ---------- */
function renderMyRequests(requests){
  const body = document.getElementById('myRequestsBody');
  if (!body) return;
  if (!requests || requests.length === 0){
    body.innerHTML = `<tr><td colspan="6" class="text-soft">You haven't submitted any requests yet.</td></tr>`;
    return;
  }
  const sorted = [...requests].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  body.innerHTML = sorted.map(r => `
    <tr>
      <td>${r.patientName}</td>
      <td><span class="badge type-${r.bloodType[0]}">${r.bloodType}</span></td>
      <td class="mono">${r.units}</td>
      <td>${urgencyBadge(r.urgency)}</td>
      <td>${statusBadge(r.status)}</td>
      <td class="mono">${new Date(r.createdAt).toLocaleDateString()}</td>
    </tr>`).join('');
}

/* ---------- Donation history (#donationHistoryBody) ---------- */
function renderDonationHistory(history){
  const body = document.getElementById('donationHistoryBody');
  if (!body) return;
  if (!history || history.length === 0){
    body.innerHTML = `<tr><td colspan="3" class="text-soft">No donation history available.</td></tr>`;
    return;
  }
  const sorted = [...history].sort((a,b) => new Date(b.date) - new Date(a.date));
  body.innerHTML = sorted.map(h => `
    <tr>
      <td class="mono">${formatDate(h.date)}</td>
      <td><span class="badge type-${(h.bloodType || h.bloodGroup || '')[0]}">${h.bloodType || h.bloodGroup}</span></td>
      <td class="mono">${h.units}</td>
    </tr>`).join('');
}

/* ---------- Notifications (#notifList) ---------- */
function renderNotifications(notifications){
  const list = document.getElementById('notifList');
  if (!list) return;
  if (!notifications || notifications.length === 0){
    list.innerHTML = `<li class="notif-empty">No notifications.</li>`;
    return;
  }
  list.innerHTML = notifications.map(n => {
    const text = typeof n === 'string' ? n : (n.message || '');
    return `<li class="notif-item">✔ ${text}</li>`;
  }).join('');
}

/* ---------- Emergency contact (#contactBank etc.) ---------- */
function renderEmergencyContacts(){
  const map = {
    contactBank: EMERGENCY_CONTACTS.bloodBank,
    contactHospital: EMERGENCY_CONTACTS.hospital,
    contactHelpline: EMERGENCY_CONTACTS.helpline,
    contactEmail: EMERGENCY_CONTACTS.email
  };
  Object.entries(map).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  });
}

/* ---------- Donation certificate (#downloadCertBtn) ---------- */
function setupCertificateButton(donor, history){
  const btn = document.getElementById('downloadCertBtn');
  if (!btn) return;

  btn.addEventListener('click', () => {
    const donationHistory = history || [];
    if (donationHistory.length === 0){
      showToast('Feature coming soon — make your first donation to unlock a certificate.', 'error');
      return;
    }

    const totalUnits = donationHistory.reduce((sum, h) => sum + (Number(h.units) || 0), 0);
    const fullName = currentUser.fullName || (donor && donor.fullName) || 'Donor';
    const bloodType = (donor && donor.bloodType) || currentUser.bloodType || '—';

    const win = window.open('', '_blank');
    if (!win){
      showToast('Please allow pop-ups to download your certificate.', 'error');
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html><head><title>Donation Certificate</title>
      <style>
        body{font-family:Georgia,serif;text-align:center;padding:60px;color:#1B2430;}
        .cert{border:8px solid #A61C3C;padding:50px;max-width:700px;margin:0 auto;}
        h1{font-size:2rem;color:#A61C3C;margin-bottom:0;}
        .sub{letter-spacing:2px;text-transform:uppercase;font-size:0.8rem;color:#8B93A0;margin-bottom:30px;}
        .name{font-size:1.6rem;margin:24px 0;font-weight:bold;border-bottom:2px solid #C9A227;display:inline-block;padding-bottom:6px;}
        .details{margin-top:30px;font-size:1rem;color:#5B6472;}
        .sign{margin-top:60px;font-size:0.9rem;color:#8B93A0;}
      </style></head>
      <body>
        <div class="cert">
          <div class="sub">LifeLine Blood Bank</div>
          <h1>Certificate of Appreciation</h1>
          <p class="sub">Awarded to</p>
          <div class="name">${fullName}</div>
          <p class="details">
            In recognition of ${donationHistory.length} generous blood donation${donationHistory.length === 1 ? '' : 's'}
            (${totalUnits} unit${totalUnits === 1 ? '' : 's'} total), blood group ${bloodType}.<br/>
            Your contribution has helped save lives.
          </p>
          <div class="sign">Issued on ${formatDate(new Date())}</div>
        </div>
        <script>window.onload = () => window.print();<\/script>
      </body></html>
    `);
    win.document.close();
  });
}

/* ---------- Main load ---------- */
let lastDonor = null;
let lastRequests = [];
let lastHistory = [];

async function loadMyDashboard(){
  let donor = null;
  let inventory = [];

  try{
    const results = await Promise.all([
      Api.getMyDonorProfile().catch(() => null),
      Api.getInventory().catch(() => [])
    ]);
    donor = results[0];
    inventory = results[1];
    lastDonor = donor;

    if (donor){
      renderProfileCards(donor);
      renderEligibilityCard(donor);
      renderBloodBagCard(donor.bloodType, inventory);
    } else {
      const profileCards = document.getElementById('profileCards');
      if (profileCards){
        profileCards.innerHTML =
          `<div class="profile-field"><span class="label">Profile</span><span class="value">No donor profile on file yet.</span></div>`;
      }
      renderEligibilityCard(null);
      renderBloodBagCard(currentUser.bloodType, inventory);
    }
  }catch(err){
    showToast(err.message || 'Could not load your profile.', 'error');
  }

  try{
    const myRequests = await Api.getMyRequests();
    lastRequests = myRequests || [];
    renderMyRequests(myRequests);
  }catch(err){
    showToast(err.message || 'Could not load your requests.', 'error');
    const body = document.getElementById('myRequestsBody');
    if (body){
      body.innerHTML = `<tr><td colspan="6" class="text-soft">Could not load your requests.</td></tr>`;
    }
  }

  try{
    const history = await safeApiCall(
      typeof Api.getMyDonationHistory === 'function' ? Api.getMyDonationHistory : null,
      []
    );
    lastHistory = history || [];
    renderDonationHistory(history);
  }catch(err){
    const body = document.getElementById('donationHistoryBody');
    if (body){
      body.innerHTML = `<tr><td colspan="3" class="text-soft">Could not load donation history.</td></tr>`;
    }
  }

  try{
    const notifications = await safeApiCall(
      typeof Api.getMyNotifications === 'function' ? Api.getMyNotifications : null,
      []
    );
    renderNotifications(notifications);
  }catch(err){
    const list = document.getElementById('notifList');
    if (list){
      list.innerHTML = `<li class="notif-empty">Could not load notifications.</li>`;
    }
  }

  renderEmergencyContacts();
  setupCertificateButton(lastDonor, lastHistory);
  renderStats(lastDonor, lastRequests, lastHistory);
}

// ---- New request modal (unchanged behaviour, now with null checks) ----
const backdrop = document.getElementById('reqModalBackdrop');
const form = document.getElementById('reqForm');
const formMsg = document.getElementById('reqFormMsg');
const saveBtn = document.getElementById('saveReqBtn');
const openAddRequestBtn = document.getElementById('openAddRequest');
const closeReqModalBtn = document.getElementById('closeReqModal');
const cancelReqModalBtn = document.getElementById('cancelReqModal');

function openModal(){ if (backdrop) backdrop.classList.add('open'); }
function closeModal(){
  if (backdrop) backdrop.classList.remove('open');
  if (form) form.reset();
  if (formMsg) formMsg.className = 'form-msg';
}

if (openAddRequestBtn) openAddRequestBtn.addEventListener('click', openModal);
if (closeReqModalBtn) closeReqModalBtn.addEventListener('click', closeModal);
if (cancelReqModalBtn) cancelReqModalBtn.addEventListener('click', closeModal);
if (backdrop) backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

if (form){
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (formMsg) formMsg.className = 'form-msg';

    const payload = {
      patientName: document.getElementById('patientName').value.trim(),
      bloodType: document.getElementById('reqBloodType').value,
      units: parseInt(document.getElementById('reqUnits').value, 10),
      urgency: document.getElementById('reqUrgency').value,
      hospitalWard: document.getElementById('reqHospital').value.trim(),
      notes: document.getElementById('reqNotes').value.trim()
    };

    if (saveBtn){
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<span class="spinner"></span> Submitting…';
    }

    try{
      await Api.createRequest(payload);
      closeModal();
      const myRequests = await Api.getMyRequests();
      lastRequests = myRequests || [];
      renderMyRequests(myRequests);
      renderStats(lastDonor, lastRequests, lastHistory);
      showToast('Request submitted', 'success');
    }catch(err){
      if (formMsg){
        formMsg.className = 'form-msg error';
        formMsg.textContent = err.message || 'Could not submit request.';
      }
    }finally{
      if (saveBtn){
        saveBtn.disabled = false;
        saveBtn.textContent = 'Submit request';
      }
    }
  });
}

loadMyDashboard();