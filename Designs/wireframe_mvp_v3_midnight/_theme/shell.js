/* OneSwasth wireframes v3: Midnight (EXPERIMENT). Shared shell for every screen.
   - Rail: <aside id="rail"></aside> + <body data-role="reception|doctor" data-active="<item id>">
   - Tabs: buttons [data-tab="x"] toggle [data-panel="x"]
   - Dialogs: [data-open="dialog-id"] / [data-close]
   - Preview states: .preview button[data-set="key:value"] sets body.dataset[key];
     elements [data-when="key:v1,v2"] show only when it matches. */

(function () {
  const LOGO_DARK = `<svg width="24" height="24" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M24.5 9.5C21.5 6.5 16.5 6.5 13.5 9.5L7.5 15.5C5.2 17.8 5.2 21.5 7.5 23.8C9.8 26.1 13.5 26.1 15.8 23.8L22.5 17.1" stroke="#818CF8" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M11.5 26.5C14.5 29.5 19.5 29.5 22.5 26.5L28.5 20.5C30.8 18.2 30.8 14.5 28.5 12.2C26.2 9.9 22.5 9.9 20.2 12.2L13.5 18.9" stroke="#C7D2FE" stroke-width="4.2" stroke-linecap="round"/></svg>`;
  const LOGO_LIGHT = `<svg width="24" height="24" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M24.5 9.5C21.5 6.5 16.5 6.5 13.5 9.5L7.5 15.5C5.2 17.8 5.2 21.5 7.5 23.8C9.8 26.1 13.5 26.1 15.8 23.8L22.5 17.1" stroke="#3730A3" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M11.5 26.5C14.5 29.5 19.5 29.5 22.5 26.5L28.5 20.5C30.8 18.2 30.8 14.5 28.5 12.2C26.2 9.9 22.5 9.9 20.2 12.2L13.5 18.9" stroke="#4F46E5" stroke-width="4.2" stroke-linecap="round"/></svg>`;
  window.OS_LOGO = { dark: LOGO_DARK, light: LOGO_LIGHT };

  const CS = "../clinic_owner_clinic_settings/index.html";
  const ROLES = {
    reception: {
      chip: "Reception",
      user: { initials: "PN", name: "Priya Nair", role: "Receptionist", href: "#" },
      sections: [
        { label: "Front desk", items: [
          { id: "dashboard", icon: "space_dashboard", label: "Dashboard", href: "../receptionist_dashboard/index.html" },
          { id: "queue", icon: "format_list_numbered", label: "Queue", href: "../receptionist_queue/index.html", count: 6 },
          { id: "patients", icon: "group", label: "Patients", href: "../receptionist_patient_list/index.html" },
          { id: "appointments", icon: "calendar_today", label: "Appointments", href: "../receptionist_appointments/index.html" },
          { id: "followups", icon: "event_repeat", label: "Follow-ups", href: "../receptionist_follow_ups/index.html", count: 3 },
        ]},
        { label: "Clinic", items: [
          { id: "settings", icon: "tune", label: "Clinic settings", href: CS + "?role=reception#summary" },
        ]},
      ],
    },
    doctor: {
      chip: "Doctor",
      user: { initials: "RK", name: "Dr. Rajesh Kulkarni", role: "Doctor", href: "../doctor_profile_account/index.html" },
      sections: [
        { label: "Today", items: [
          { id: "dashboard", icon: "space_dashboard", label: "Dashboard", href: "../doctor_dashboard/index.html" },
          { id: "queue", icon: "format_list_numbered", label: "My queue", href: "../doctor_my_queue/index.html", count: 4 },
          { id: "appointments", icon: "calendar_today", label: "My appointments", href: "../doctor_my_appointments/index.html" },
        ]},
        { label: "Patients", items: [
          { id: "patients", icon: "person_search", label: "Patient search", href: "../doctor_patient_search/index.html" },
          { id: "followups", icon: "event_repeat", label: "My follow-ups", href: "../doctor_my_follow_ups/index.html", count: 2 },
        ]},
        { label: "Me", items: [
          { id: "availability", icon: "schedule", label: "My availability", href: "../doctor_my_availability/index.html" },
          { id: "profile", icon: "account_circle", label: "Profile and account", href: "../doctor_profile_account/index.html" },
        ]},
      ],
    },
    owner: {
      chip: "Owner",
      user: { initials: "RK", name: "Dr. Rajesh Kulkarni", role: "Owner", href: "../doctor_profile_account/index.html" },
      sections: [
        { label: "Setup", items: [
          { id: "summary", icon: "checklist", label: "Setup summary", href: CS + "#summary" },
          { id: "profile", icon: "storefront", label: "Clinic profile", href: CS + "#profile" },
          { id: "hours", icon: "schedule", label: "Hours and holidays", href: CS + "#hours" },
          { id: "contact", icon: "chat", label: "Contact and reminders", href: CS + "#contact" },
        ]},
        { label: "Staff", items: [
          { id: "doctors", icon: "stethoscope", label: "Doctors", href: CS + "#doctors", count: 2 },
          { id: "receptionists", icon: "badge", label: "Receptionists", href: CS + "#receptionists" },
        ]},
        { label: "Switch", items: [
          { id: "to-doctor", icon: "swap_horiz", label: "My doctor workspace", href: "../doctor_dashboard/index.html" },
        ]},
      ],
    },
  };
  window.OS_ROLES = ROLES;

  function renderRail() {
    const rail = document.getElementById("rail");
    if (!rail) return;
    const role = ROLES[document.body.dataset.role] || ROLES.reception;
    const active = document.body.dataset.active;
    rail.className = "rail plane-dark";
    rail.setAttribute("aria-label", "Main navigation");
    rail.innerHTML = `
      <div class="rail-brand">
        <a href="../index.html" class="flex items-center gap-2">${LOGO_DARK}<span class="wordmark">OneSwasth</span></a>
        <span class="role-chip">${role.chip}</span>
      </div>
      <p class="rail-clinic">Arogya Clinic, Pune</p>
      <nav class="flex flex-col gap-0.5">
        ${role.sections.map(s => `
          <p class="rail-section eyebrow">${s.label}</p>
          ${s.items.map(i => `
            <a class="rail-item" href="${i.href}" ${i.id === active ? 'aria-current="page"' : ""}>
              <span class="ms">${i.icon}</span><span>${i.label}</span>
              ${i.count ? `<span class="count">${i.count}</span>` : ""}
            </a>`).join("")}
        `).join("")}
      </nav>
      <div class="rail-foot">
        <a href="${role.user.href}" class="user-block">
          <span class="monogram">${role.user.initials}</span>
          <span class="min-w-0 flex-1">
            <span class="block title-sm truncate">${role.user.name}</span>
            <span class="block body-sm muted truncate">My profile · ${role.user.role}</span>
          </span>
          <span class="ms ico-18 muted">chevron_right</span>
        </a>
        <a class="rail-item mt-1" href="../auth_login/index.html"><span class="ms">logout</span><span>Sign out</span></a>
      </div>`;
  }

  function mountMobileBar() {
    const ws = document.querySelector(".workspace");
    if (!ws || !document.getElementById("rail")) return;
    const bar = document.createElement("div");
    bar.className = "mobile-bar plane-dark";
    bar.innerHTML = `<button type="button" class="icon-btn" aria-label="Open menu" data-drawer><span class="ms">menu</span></button>
      <span class="flex items-center gap-2">${LOGO_DARK}<span class="wordmark">OneSwasth</span></span>`;
    ws.prepend(bar);
    const scrim = document.createElement("div");
    scrim.className = "drawer-scrim";
    scrim.addEventListener("click", () => document.body.classList.remove("drawer-open"));
    document.body.append(scrim);
    bar.querySelector("[data-drawer]").addEventListener("click", () => document.body.classList.add("drawer-open"));
  }

  /* tabs */
  function selectTab(name) {
    document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
    document.querySelectorAll("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== name; });
  }
  window.selectTab = selectTab;

  /* preview states */
  function applyStates() {
    document.querySelectorAll("[data-when]").forEach(el => {
      const ok = el.dataset.when.split(" ").every(cond => {
        const [key, vals] = cond.split(":");
        return vals.split(",").includes(document.body.dataset[key] || "");
      });
      el.hidden = !ok;
    });
    document.querySelectorAll(".preview [data-set]").forEach(b => {
      const [k, v] = b.dataset.set.split(":");
      b.setAttribute("aria-pressed", String((document.body.dataset[k] || "") === v));
    });
  }
  function setState(key, value) {
    document.body.dataset[key] = value;
    applyStates();
    if (key === "role") renderRail();
    document.dispatchEvent(new CustomEvent("os:state", { detail: { key, value } }));
  }
  window.setState = setState;

  /* toast */
  let toastTimer;
  window.toast = function (msg, { undo = true } = {}) {
    let t = document.getElementById("os-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "os-toast"; t.className = "toast"; t.setAttribute("role", "status");
      document.body.append(t);
    }
    t.innerHTML = `<span class="ms ico-18" style="color:#6EE7B7">check_circle</span><span>${msg}</span>${undo ? '<button type="button" class="btn btn-ghost xs">Undo</button>' : ""}`;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
    t.querySelector("button")?.addEventListener("click", () => { t.hidden = true; });
  };

  document.addEventListener("click", e => {
    const tab = e.target.closest("[data-tab]");
    if (tab) selectTab(tab.dataset.tab);
    // Added in P7: a row's menu, from the <template> that `data-menu` names
    const trigger = e.target.closest("[data-menu]");
    const wasOpen = trigger?.parentElement.querySelector(".menu");
    if (trigger || !e.target.closest(".menu") || e.target.closest(".menu button")) document.querySelectorAll(".menu[data-row]").forEach(m => m.remove());
    if (trigger && !wasOpen) {
      const m = document.createElement("div");
      m.className = "menu"; m.dataset.row = "";
      m.innerHTML = document.getElementById(trigger.dataset.menu).innerHTML;
      trigger.after(m);
      applyStates();
    }
    const open = e.target.closest("[data-open]");
    if (open) { const d = document.getElementById(open.dataset.open); if (d) { d.hidden = false; d.querySelector("input,select,textarea,button:not([data-close])")?.focus(); } }
    const close = e.target.closest("[data-close]");
    if (close) close.closest(".overlay").hidden = true;
    if (e.target.classList?.contains("overlay")) e.target.hidden = true;
    const set = e.target.closest("[data-set]");
    if (set) { const [k, v] = set.dataset.set.split(":"); setState(k, v); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      document.querySelectorAll(".overlay:not([hidden])").forEach(o => { o.hidden = true; });
      document.body.classList.remove("drawer-open");
    }
  });

  window.renderRail = renderRail;
  document.addEventListener("DOMContentLoaded", () => {
    const qp = new URLSearchParams(location.search);
    qp.forEach((v, k) => { if (k in document.body.dataset) document.body.dataset[k] = v; });
    renderRail();
    mountMobileBar();
    const first = document.querySelector('[data-tab][aria-selected="true"]');
    if (first) selectTab(first.dataset.tab);
    applyStates();
  });
})();
