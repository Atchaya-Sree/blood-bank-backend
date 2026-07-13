/* ============================================================
   dashboard.js — ADMIN Dashboard controller
   LifeLine Blood Bank
   ------------------------------------------------------------
   Uses the existing api.js (Api / Auth globals — NOT window.api).
   No mock/demo data — every section shows a loading state, then
   either real data or an explicit error/empty state.

   Expects:
     Api.getDashboardSummary()  -> GET /dashboard/summary
     Api.getInventory()         -> GET /inventory
     Api.getRequests()          -> GET /requests
     Auth.getUser()             -> { name / fullName, ... } from localStorage
   ============================================================ */

(function () {
  "use strict";

  /* ---------- utils ---------- */
  function formatDate(d) {
    if (!d) return "—";
    const date = new Date(d);
    if (isNaN(date)) return d;
    return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function urgencyClass(urgency) {
    const u = (urgency || "").toUpperCase();
    if (u === "CRITICAL" || u === "URGENT") return "badge urgent";
    return "badge eligible";
  }

  function statusClass(status) {
    const s = (status || "").toUpperCase();
    if (s === "APPROVED") return "req-status req-status--approved";
    if (s === "REJECTED") return "req-status req-status--rejected";
    return "req-status req-status--pending";
  }

  // Pulls the first matching key from an object — lets us tolerate
  // small naming differences from the backend DTO without breaking.
  function pick(obj, keys, fallback) {
    if (!obj) return fallback;
    for (const k of keys) {
      if (obj[k] !== undefined && obj[k] !== null) return obj[k];
    }
    return fallback;
  }

  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  /* ---------- greet name ---------- */
  function renderGreeting() {
    const el = document.getElementById("greetName");
    if (!el) return;
    try {
      const user = Auth.getUser();
      const name = pick(user, ["fullName", "name", "firstName"], "");
      el.textContent = name ? `, ${String(name).split(" ")[0]}` : "";
    } catch (err) {
      console.warn("[dashboard] Could not read logged-in user:", err);
      el.textContent = "";
    }
  }

  /* ---------- stat grid ---------- */
  function renderStatLoading() {
    const grid = document.getElementById("statGrid");
    if (!grid) return;
    grid.innerHTML = `
      <div class="stat-card"><span class="eyebrow">Loading…</span><div class="value">—</div></div>
      <div class="stat-card"><span class="eyebrow">Loading…</span><div class="value">—</div></div>
      <div class="stat-card"><span class="eyebrow">Loading…</span><div class="value">—</div></div>
      <div class="stat-card"><span class="eyebrow">Loading…</span><div class="value">—</div></div>
    `;
  }

  function renderStatError(message) {
    const grid = document.getElementById("statGrid");
    if (!grid) return;
    grid.innerHTML = `
      <div class="stat-card stat-card--error" style="grid-column:1/-1;">
        <span class="eyebrow">Could not load summary</span>
        <div class="value" style="font-size:1rem;color:var(--primary);">${escapeHtml(message)}</div>
      </div>
    `;
  }

  function renderStats(summary) {
    const grid = document.getElementById("statGrid");
    if (!grid) return;

    const totalUsers = pick(summary, ["totalUsers", "userCount"], null);
    const totalDonors = pick(summary, ["totalDonors", "donorCount"], null);
    const totalRequests = pick(summary, ["totalRequests", "requestCount"], null);
    const totalInventory = pick(summary, ["totalInventory", "inventoryCount", "totalUnits"], null);
    const revenue = pick(summary, ["revenue", "totalRevenue"], null);

    const cards = [
      ["Total users", totalUsers],
      ["Total donors", totalDonors],
      ["Total requests", totalRequests],
      revenue !== null ? ["Revenue", revenue] : ["Total inventory (units)", totalInventory]
    ];

    grid.innerHTML = cards.map(([label, value]) => `
      <div class="stat-card">
        <span class="eyebrow">${escapeHtml(label)}</span>
        <div class="value">${value === null || value === undefined ? "—" : escapeHtml(value)}</div>
      </div>
    `).join("");
  }

  /* ---------- blood inventory (vialGrid) ---------- */
  function renderVialLoading() {
    const grid = document.getElementById("vialGrid");
    if (!grid) return;
    grid.innerHTML = `<p class="text-soft">Loading inventory…</p>`;
  }

  function renderVialError(message) {
    const grid = document.getElementById("vialGrid");
    if (!grid) return;
    grid.innerHTML = `<p class="text-soft">Could not load inventory: ${escapeHtml(message)}</p>`;
  }

  function renderInventory(inventory) {
    const grid = document.getElementById("vialGrid");
    if (!grid) return;

    const list = Array.isArray(inventory) ? inventory : (inventory ? [inventory] : []);

    if (!list.length) {
      grid.innerHTML = `<p class="text-soft">No inventory records found.</p>`;
      return;
    }

    grid.innerHTML = list.map((item) => {
      const bloodType = pick(item, ["bloodType", "bloodGroup"], "—");
      const units = pick(item, ["units", "unitsAvailable"], 0);
      const safeClass = String(bloodType).replace(/[+-]/g, "");
      return `
        <div class="vial-card">
          <span class="type type-${safeClass}">${escapeHtml(bloodType)}</span>
          <span class="units">${escapeHtml(units)} units</span>
        </div>
      `;
    }).join("");
  }

  /* ---------- recent requests table ---------- */
  function renderRequestsLoading() {
    const body = document.getElementById("recentRequestsBody");
    if (!body) return;
    body.innerHTML = `<tr><td colspan="6" class="text-soft">Loading recent requests…</td></tr>`;
  }

  function renderRequestsError(message) {
    const body = document.getElementById("recentRequestsBody");
    if (!body) return;
    body.innerHTML = `<tr><td colspan="6" class="text-soft">Could not load requests: ${escapeHtml(message)}</td></tr>`;
  }

  function renderRequests(requests) {
    const body = document.getElementById("recentRequestsBody");
    if (!body) return;

    const list = Array.isArray(requests) ? requests : [];

    if (!list.length) {
      body.innerHTML = `<tr><td colspan="6" class="text-soft">No blood requests yet.</td></tr>`;
      return;
    }

    // Show most recent first, cap to a reasonable number for the overview panel.
    const sorted = [...list].sort((a, b) => {
      const da = new Date(pick(a, ["date", "createdAt", "requestedAt"], 0));
      const db = new Date(pick(b, ["date", "createdAt", "requestedAt"], 0));
      return db - da;
    });
    const recent = sorted.slice(0, 10);

    body.innerHTML = recent.map((r) => {
      const patientName = pick(r, ["patientName", "patient"], "—");
      const bloodType = pick(r, ["bloodType", "bloodGroup"], "—");
      const units = pick(r, ["units"], "—");
      const urgency = pick(r, ["urgency"], "—");
      const status = pick(r, ["status"], "—");
      const date = pick(r, ["date", "createdAt", "requestedAt"], null);
      const safeClass = String(bloodType).replace(/[+-]/g, "");

      return `
        <tr>
          <td>${escapeHtml(patientName)}</td>
          <td><span class="badge type-${safeClass}">${escapeHtml(bloodType)}</span></td>
          <td class="mono">${escapeHtml(units)}</td>
          <td><span class="${urgencyClass(urgency)}">${escapeHtml(urgency)}</span></td>
          <td><span class="${statusClass(status)}">${escapeHtml(status)}</span></td>
          <td class="mono">${formatDate(date)}</td>
        </tr>
      `;
    }).join("");
  }

  /* ---------- boot ---------- */
  async function init() {
    renderGreeting();

    renderStatLoading();
    renderVialLoading();
    renderRequestsLoading();

    const results = await Promise.allSettled([
      Api.getDashboardSummary(),
      Api.getInventory(),
      Api.getRequests()
    ]);

    const [summaryResult, inventoryResult, requestsResult] = results;

    if (summaryResult.status === "fulfilled") {
      renderStats(summaryResult.value);
    } else {
      console.error("[dashboard] getDashboardSummary failed:", summaryResult.reason);
      renderStatError(summaryResult.reason?.message || "Unknown error");
    }

    if (inventoryResult.status === "fulfilled") {
      renderInventory(inventoryResult.value);
    } else {
      console.error("[dashboard] getInventory failed:", inventoryResult.reason);
      renderVialError(inventoryResult.reason?.message || "Unknown error");
    }

    if (requestsResult.status === "fulfilled") {
      renderRequests(requestsResult.value);
    } else {
      console.error("[dashboard] getRequests failed:", requestsResult.reason);
      renderRequestsError(requestsResult.reason?.message || "Unknown error");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (typeof Auth !== "undefined" && Auth.requireAuth) Auth.requireAuth();
    init();
  });
})();