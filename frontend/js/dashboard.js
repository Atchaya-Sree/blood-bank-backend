/* ============================================================
   my-dashboard.js — Donor / Patient Dashboard controller
   LifeLine Blood Bank
   ------------------------------------------------------------
   This talks to your existing api.js if it exposes an `api`
   object with .get()/.post(). If those calls fail (endpoint not
   built yet, or api.js has a different shape), each section
   falls back to clearly-marked demo data so the page still
   renders correctly during frontend development.

   Wire-up notes for when your backend endpoints are ready:
     GET  /donor/profile        -> profile fields + eligibility
     GET  /donor/inventory      -> { bloodGroup, units } for the
                                    logged-in donor's blood group
     GET  /donor/requests       -> array of this donor's requests
     GET  /donor/history        -> array of this donor's donations
     GET  /donor/notifications  -> array of notification strings
     POST /donor/requests       -> create a new blood request
   ============================================================ */

(function () {
  "use strict";

  const EMERGENCY_CONTACTS = {
    bloodBank: "+91 452 123 4567",
    hospital: "+91 452 765 4321",
    helpline: "1800 123 4567",
    email: "support@lifelineblood.org"
  };

  const MOCK = {
    profile: {
      fullName: "Aditi Sharma",
      email: "aditi.sharma@example.com",
      phone: "+91 98765 43210",
      bloodGroup: "O+",
      age: 27,
      lastDonation: "2025-11-02",
      nextEligible: "2026-08-02"
    },
    inventory: { bloodGroup: "O+", units: 25 },
    requests: [
      { patientName: "Ravi Kumar", bloodType: "O+", units: 2, urgency: "URGENT", status: "PENDING", date: "2026-06-20" },
      { patientName: "Meena Iyer", bloodType: "O+", units: 1, urgency: "ROUTINE", status: "APPROVED", date: "2026-05-11" },
      { patientName: "Suresh Rao", bloodType: "O+", units: 3, urgency: "CRITICAL", status: "REJECTED", date: "2026-04-02" }
    ],
    history: [
      { date: "2025-11-02", bloodGroup: "O+", units: 1 },
      { date: "2025-06-14", bloodGroup: "O+", units: 1 }
    ],
    notifications: [
      "Your blood request has been approved.",
      "You are eligible to donate again.",
      "Blood donation camp on Sunday."
    ]
  };

  /* ---------- tiny helper: try real API, else fall back ---------- */
  async function fetchData(path, fallback) {
    try {
      if (window.api && typeof window.api.get === "function") {
        const res = await window.api.get(path);
        if (res) return res;
      }
    } catch (err) {
      console.warn(`[my-dashboard] Falling back to demo data for ${path}:`, err);
    }
    return fallback;
  }

  async function postData(path, body) {
    if (window.api && typeof window.api.post === "function") {
      return window.api.post(path, body);
    }
    // No live API wired up yet — simulate a successful create.
    console.warn(`[my-dashboard] api.post not available, simulating POST ${path}`);
    return { ok: true, data: { ...body, status: "PENDING", date: new Date().toISOString().slice(0, 10) } };
  }

  /* ---------- utils ---------- */
  function formatDate(d) {
    if (!d) return "—";
    const date = new Date(d);
    if (isNaN(date)) return d;
    return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function daysUntil(dateStr) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr);
    target.setHours(0, 0, 0, 0);
    return Math.round((target - today) / 86400000);
  }

  function computeEligibility(nextEligibleDate) {
    const remaining = daysUntil(nextEligibleDate);
    return { eligible: remaining <= 0, daysRemaining: Math.max(remaining, 0) };
  }

  function showToast(message, type = "success") {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    setTimeout(() => { toast.className = "toast"; }, 3200);
  }

  function statusClass(status) {
    const s = (status || "").toUpperCase();
    if (s === "APPROVED") return "req-status req-status--approved";
    if (s === "REJECTED") return "req-status req-status--rejected";
    return "req-status req-status--pending";
  }

  function urgencyClass(urgency) {
    const u = (urgency || "").toUpperCase();
    if (u === "CRITICAL" || u === "URGENT") return "badge urgent";
    return "badge eligible";
  }

  /* ---------- render: welcome name ---------- */
  function renderGreeting(profile) {
    const el = document.getElementById("greetName");
    if (el) el.textContent = profile.fullName ? `, ${profile.fullName.split(" ")[0]}` : "";
  }

  /* ---------- render: stats (section 11) ---------- */
  function renderStats(profile, requests, history, eligibility) {
    const grid = document.getElementById("statsGrid");
    if (!grid) return;
    grid.innerHTML = `
      <div class="stat-card">
        <span class="eyebrow">My blood group</span>
        <div class="value">${profile.bloodGroup || "—"}</div>
      </div>
      <div class="stat-card">
        <span class="eyebrow">Total donations</span>
        <div class="value">${history.length}</div>
      </div>
      <div class="stat-card">
        <span class="eyebrow">Total requests</span>
        <div class="value">${requests.length}</div>
      </div>
      <div class="stat-card">
        <span class="eyebrow">Eligibility status</span>
        <div class="value" style="font-size:1.1rem;color:${eligibility.eligible ? "var(--success)" : "var(--primary)"}">
          ${eligibility.eligible ? "Eligible" : "Not eligible"}
        </div>
      </div>
    `;
  }

  /* ---------- render: profile (section 1) ---------- */
  function renderProfile(profile) {
    const grid = document.getElementById("profileCards");
    if (!grid) return;
    const eligibility = computeEligibility(profile.nextEligible);
    const fields = [
      ["Full name", profile.fullName],
      ["Email", profile.email],
      ["Phone number", profile.phone],
      ["Blood group", profile.bloodGroup],
      ["Age", profile.age],
      ["Last donation date", formatDate(profile.lastDonation)],
      ["Next eligible donation date", formatDate(profile.nextEligible)],
      ["Eligibility status", eligibility.eligible ? "Eligible" : "Not eligible"]
    ];
    grid.innerHTML = fields.map(([label, value]) => `
      <div class="profile-field">
        <span class="label">${label}</span>
        <span class="value">${value ?? "—"}</span>
      </div>
    `).join("");
  }

  /* ---------- render: eligibility card (section 6) ---------- */
  function renderEligibility(profile) {
    const card = document.getElementById("eligibilityCard");
    if (!card) return;
    const { eligible, daysRemaining } = computeEligibility(profile.nextEligible);
    card.className = `eligibility-card ${eligible ? "is-eligible" : "is-not-eligible"}`;
    card.innerHTML = `
      <span class="status-text">${eligible ? "Eligible to donate" : "Not eligible"}</span>
      <span class="next-date">Next eligible donation date: ${formatDate(profile.nextEligible)}</span>
      ${!eligible && daysRemaining > 0 ? `<span class="days-left">${daysRemaining} day${daysRemaining === 1 ? "" : "s"} remaining</span>` : ""}
    `;
  }

  /* ---------- render: blood availability (section 2) ---------- */
  function renderBloodBag(inventory) {
    const card = document.getElementById("bloodBagCard");
    if (!card) return;
    card.innerHTML = `
      <div class="blood-bag-icon" aria-hidden="true">
        <svg viewBox="0 0 64 80" width="52" height="64">
          <path d="M32 4 L32 18 M20 18 H44 C50 18 54 24 54 32 V58 C54 70 44 76 32 76 C20 76 10 70 10 58 V32 C10 24 14 18 20 18 Z"
                fill="var(--primary-soft)" stroke="var(--primary)" stroke-width="2.5" />
        </svg>
      </div>
      <div class="blood-bag-info">
        <span class="type">${inventory.bloodGroup || "—"}</span>
        <span class="units">${inventory.units ?? 0} units available</span>
      </div>
    `;
  }

  /* ---------- render: my requests (section 3) ---------- */
  function renderRequests(requests) {
    const body = document.getElementById("myRequestsBody");
    if (!body) return;
    if (!requests.length) {
      body.innerHTML = `<tr><td colspan="6" class="text-soft">You haven't made any blood requests yet.</td></tr>`;
      return;
    }
    body.innerHTML = requests.map(r => `
      <tr>
        <td>${r.patientName}</td>
        <td><span class="badge type-${(r.bloodType || "").replace(/[+-]/g, "")}">${r.bloodType}</span></td>
        <td class="mono">${r.units}</td>
        <td><span class="${urgencyClass(r.urgency)}">${r.urgency}</span></td>
        <td><span class="${statusClass(r.status)}">${r.status}</span></td>
        <td class="mono">${formatDate(r.date)}</td>
      </tr>
    `).join("");
  }

  /* ---------- render: donation history (section 5) ---------- */
  function renderHistory(history) {
    const body = document.getElementById("donationHistoryBody");
    if (!body) return;
    if (!history.length) {
      body.innerHTML = `<tr><td colspan="3" class="text-soft">No donation history available.</td></tr>`;
      return;
    }
    body.innerHTML = history.map(h => `
      <tr>
        <td class="mono">${formatDate(h.date)}</td>
        <td><span class="badge type-${(h.bloodGroup || "").replace(/[+-]/g, "")}">${h.bloodGroup}</span></td>
        <td class="mono">${h.units}</td>
      </tr>
    `).join("");
  }

  /* ---------- render: notifications (section 7) ---------- */
  function renderNotifications(notifications) {
    const list = document.getElementById("notifList");
    if (!list) return;
    if (!notifications.length) {
      list.innerHTML = `<li class="notif-empty">No notifications.</li>`;
      return;
    }
    list.innerHTML = notifications.map(n => `<li class="notif-item">✔ ${n}</li>`).join("");
  }

  /* ---------- render: emergency contact (section 8) ---------- */
  function renderContacts() {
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

  /* ---------- section 9: donation certificate ---------- */
  function setupCertificateButton(profile, history) {
    const btn = document.getElementById("downloadCertBtn");
    if (!btn) return;
    btn.addEventListener("click", () => {
      if (!history.length) {
        showToast("Feature coming soon — make your first donation to unlock a certificate.", "error");
        return;
      }
      const totalUnits = history.reduce((sum, h) => sum + (h.units || 0), 0);
      const win = window.open("", "_blank");
      if (!win) {
        showToast("Please allow pop-ups to download your certificate.", "error");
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
            <div class="name">${profile.fullName || "Donor"}</div>
            <p class="details">
              In recognition of ${history.length} generous blood donation${history.length === 1 ? "" : "s"}
              (${totalUnits} unit${totalUnits === 1 ? "" : "s"} total), blood group ${profile.bloodGroup || "—"}.<br/>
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

  /* ---------- request modal ---------- */
  function setupRequestModal(profile) {
    const backdrop = document.getElementById("reqModalBackdrop");
    const openBtn = document.getElementById("openAddRequest");
    const closeBtn = document.getElementById("closeReqModal");
    const cancelBtn = document.getElementById("cancelReqModal");
    const form = document.getElementById("reqForm");
    const msg = document.getElementById("reqFormMsg");
    const saveBtn = document.getElementById("saveReqBtn");

    if (!backdrop || !form) return;

    function open() { backdrop.classList.add("open"); msg.className = "form-msg"; }
    function close() { backdrop.classList.remove("open"); form.reset(); msg.className = "form-msg"; }

    openBtn?.addEventListener("click", open);
    closeBtn?.addEventListener("click", close);
    cancelBtn?.addEventListener("click", close);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const patientName = document.getElementById("patientName").value.trim();
      const bloodType = document.getElementById("reqBloodType").value;
      const units = Number(document.getElementById("reqUnits").value);
      const urgency = document.getElementById("reqUrgency").value;
      const hospital = document.getElementById("reqHospital").value.trim();
      const notes = document.getElementById("reqNotes").value.trim();

      const errors = [];
      if (!patientName) errors.push("Patient name is required.");
      if (!bloodType) errors.push("Blood type is required.");
      if (!units || units < 1) errors.push("Units must be at least 1.");
      if (!urgency) errors.push("Urgency is required.");
      if (!hospital) errors.push("Hospital / ward is required.");

      if (errors.length) {
        msg.className = "form-msg error";
        msg.textContent = errors.join(" ");
        return;
      }

      saveBtn.disabled = true;
      saveBtn.innerHTML = `<span class="spinner"></span> Submitting…`;

      try {
        const payload = { patientName, bloodType, units, urgency, hospital, notes };
        const res = await postData("/donor/requests", payload);
        const newRequest = res?.data || payload;

        state.requests.unshift({
          patientName: newRequest.patientName,
          bloodType: newRequest.bloodType,
          units: newRequest.units,
          urgency: newRequest.urgency,
          status: newRequest.status || "PENDING",
          date: newRequest.date || new Date().toISOString().slice(0, 10)
        });

        renderRequests(state.requests);
        renderStats(profile, state.requests, state.history, computeEligibility(profile.nextEligible));
        close();
        showToast("Blood request submitted successfully.");
      } catch (err) {
        console.error(err);
        msg.className = "form-msg error";
        msg.textContent = "Something went wrong submitting your request. Please try again.";
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "Submit request";
      }
    });
  }

  /* ---------- boot ---------- */
  const state = { requests: [], history: [] };

  async function init() {
    const [profile, inventory, requests, history, notifications] = await Promise.all([
      fetchData("/donor/profile", MOCK.profile),
      fetchData("/donor/inventory", MOCK.inventory),
      fetchData("/donor/requests", MOCK.requests),
      fetchData("/donor/history", MOCK.history),
      fetchData("/donor/notifications", MOCK.notifications)
    ]);

    state.requests = requests;
    state.history = history;

    const eligibility = computeEligibility(profile.nextEligible);

    renderGreeting(profile);
    renderStats(profile, requests, history, eligibility);
    renderProfile(profile);
    renderEligibility(profile);
    renderBloodBag(inventory);
    renderRequests(requests);
    renderHistory(history);
    renderNotifications(notifications);
    renderContacts();
    setupCertificateButton(profile, history);
    setupRequestModal(profile);
  }

  document.addEventListener("DOMContentLoaded", init);
})();