/* Weekly schedule timeline (DESIGN_SYSTEM_V3_MIDNIGHT §5).
   OSTimeline.mount(el, { clinic, doctor, editable, onChange })
   clinic/doctor: { 1: [[9, 13], [17, 21]], ... } hours as decimals, 1 = Monday … 7 = Sunday; clinic [] = closed. */
(function () {
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const fmt = h => {
    const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    const ap = hh >= 12 && hh < 24 ? "pm" : "am", h12 = ((hh + 11) % 12) + 1;
    return mm ? `${h12}:${String(mm).padStart(2, "0")} ${ap}` : `${h12} ${ap}`;
  };
  const dur = m => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h && r ? `${h} h ${r} min` : h ? `${h} h` : `${r} min`; };
  const inside = (b, opens) => opens.some(([s, e]) => b[0] >= s && b[1] <= e);
  const valid = b => b[1] > b[0];
  const STEPS = []; for (let t = 6; t <= 23.01; t += 0.25) STEPS.push(+t.toFixed(2));

  function mount(el, opts) {
    const clinic = opts.clinic, doc = JSON.parse(JSON.stringify(opts.doctor));
    let open = null;
    const span = () => {
      let lo = 7, hi = 22;
      for (let d = 1; d <= 7; d++) [...(clinic[d] || []), ...(doc[d] || [])].forEach(([s, e]) => { lo = Math.min(lo, Math.floor(s)); hi = Math.max(hi, Math.ceil(e)); });
      return [lo, hi];
    };
    const problems = () => {
      let outside = 0, invalid = 0;
      for (let d = 1; d <= 7; d++) (doc[d] || []).forEach(b => { if (!valid(b)) invalid++; else if (!inside(b, clinic[d] || [])) outside++; });
      return { outside, invalid };
    };
    function render() {
      const [lo, hi] = span(), W = hi - lo, pct = h => ((h - lo) / W) * 100;
      let week = 0;
      const axis = []; for (let h = lo; h <= hi; h += 2) axis.push(`<span style="left:${pct(h)}%">${fmt(h)}</span>`);
      const hourLines = []; for (let h = lo + 1; h < hi; h++) hourLines.push(`<i style="left:${pct(h)}%"></i>`);
      const rows = [];
      for (let d = 1; d <= 7; d++) {
        const blocks = doc[d] || [], opens = clinic[d] || [];
        const mins = blocks.filter(valid).reduce((a, [s, e]) => a + (e - s) * 60, 0); week += mins;
        const out = blocks.some(b => valid(b) && !inside(b, opens));
        const bad = blocks.some(b => !valid(b));
        const label = `${DAYS[d - 1]}: ${blocks.length ? blocks.map(b => `${fmt(b[0])} to ${fmt(b[1])}`).join(", ") : "off"}${out ? ", outside clinic hours" : ""}`;
        rows.push(`
          <button type="button" class="tl-row ${open === d ? "is-open" : ""}" data-day="${d}" aria-expanded="${open === d}" aria-label="${label}" ${opts.editable ? "" : "disabled"}>
            <span class="tl-day">${SHORT[d - 1]}${out || bad ? '<span class="dot amber"></span>' : ""}</span>
            <span class="tl-track">
              ${hourLines.join("")}
              ${opens.length ? opens.map(([s, e]) => `<span class="tl-open" style="left:${pct(s)}%;width:${pct(e) - pct(s)}%"></span>`).join("") : '<span class="tl-closed">Clinic closed</span>'}
              ${blocks.map(b => !valid(b)
                ? `<span class="tl-bad" style="left:${pct(b[0])}%"></span>`
                : `<span class="tl-block ${inside(b, opens) ? "" : "out"}" style="left:${pct(b[0])}%;width:${pct(b[1]) - pct(b[0])}%"><em>${fmt(b[0])} – ${fmt(b[1])}</em></span>`).join("")}
            </span>
            <span class="tl-total">${blocks.length ? dur(mins) : "Off"}</span>
          </button>
          ${open === d ? editor(d) : ""}`);
      }
      el.innerHTML = `
        <div class="tl">
          <div class="tl-axis"><span></span><span class="tl-axis-track">${axis.join("")}</span><span></span></div>
          ${rows.join("")}
          <div class="tl-foot">
            <span class="tl-legend"><i class="lg-open"></i>Clinic open</span>
            <span class="tl-legend"><i class="lg-doc"></i>Doctor available</span>
            <span class="tl-legend"><i class="lg-out"></i>Outside clinic hours</span>
            <span class="ml-auto label-lg tnum">Week total · ${dur(week)}</span>
          </div>
        </div>`;
      wire();
      opts.onChange && opts.onChange(problems());
    }
    function sel(v, d, i, k) {
      return `<select class="select sm tnum" style="width:120px" data-d="${d}" data-i="${i}" data-k="${k}">${STEPS.map(t => `<option value="${t}" ${Math.abs(t - v) < 0.01 ? "selected" : ""}>${fmt(t)}</option>`).join("")}</select>`;
    }
    function editor(d) {
      const blocks = doc[d] || [], opens = clinic[d] || [];
      return `<div class="tl-editor">
        <p class="title-sm mb-3">${DAYS[d - 1]}${opens.length ? `<span class="body-sm muted font-normal"> · clinic open ${opens.map(([s, e]) => `${fmt(s)} – ${fmt(e)}`).join(", ")}</span>` : '<span class="body-sm muted font-normal"> · clinic closed</span>'}</p>
        <div class="flex flex-col gap-2">
          ${blocks.length ? blocks.map((b, i) => `
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                ${sel(b[0], d, i, 0)}<span class="body-sm muted">to</span>${sel(b[1], d, i, 1)}
                <button type="button" class="icon-btn sm" data-del="${i}" aria-label="Remove block"><span class="ms">delete</span></button>
                ${valid(b) && !inside(b, opens) ? '<span class="badge warning"><span class="dot"></span>Outside the clinic\'s opening hours</span>' : ""}
              </div>
              ${!valid(b) ? '<p class="field-error mt-1"><span class="ms ico-16">error</span>The end time must be after the start time.</p>' : ""}
            </div>`).join("") : '<p class="body-sm muted">Not available on this day.</p>'}
        </div>
        <div class="flex items-center gap-2 flex-wrap mt-4">
          <button type="button" class="btn btn-secondary xs" data-add ${blocks.length >= 6 ? "disabled" : ""}><span class="ms">add</span>Add block (${6 - blocks.length} remaining)</button>
          <span class="vdivider"></span>
          <span class="body-sm muted">Quick fill</span>
          <button type="button" class="btn btn-ghost xs" data-fill="m">Morning 9–1</button>
          <button type="button" class="btn btn-ghost xs" data-fill="e">Evening 5–9</button>
          <button type="button" class="btn btn-ghost xs" data-fill="c" ${opens.length ? "" : "disabled"}>Match clinic hours</button>
          <span class="vdivider"></span>
          <button type="button" class="btn btn-ghost xs" data-copy>Copy to Mon–Fri</button>
          <button type="button" class="btn btn-ghost xs" data-clear style="color:var(--error)">Clear day</button>
          <button type="button" class="btn btn-secondary xs ml-auto" data-done>Done</button>
        </div>
      </div>`;
    }
    function wire() {
      el.querySelectorAll(".tl-row").forEach(r => r.addEventListener("click", () => { const d = +r.dataset.day; open = open === d ? null : d; render(); }));
      const changed = () => { opts.onDirty && opts.onDirty(); render(); };
      el.querySelectorAll("select[data-d]").forEach(s => s.addEventListener("change", () => { doc[s.dataset.d][s.dataset.i][s.dataset.k] = +s.value; changed(); }));
      el.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => { doc[open].splice(+b.dataset.del, 1); changed(); }));
      el.querySelector("[data-add]")?.addEventListener("click", () => { (doc[open] = doc[open] || []).push([14, 16]); changed(); });
      el.querySelectorAll("[data-fill]").forEach(b => b.addEventListener("click", () => {
        doc[open] = b.dataset.fill === "m" ? [[9, 13]] : b.dataset.fill === "e" ? [[17, 21]] : JSON.parse(JSON.stringify(clinic[open])); changed();
      }));
      el.querySelector("[data-copy]")?.addEventListener("click", () => { for (let d = 1; d <= 5; d++) doc[d] = JSON.parse(JSON.stringify(doc[open] || [])); changed(); });
      el.querySelector("[data-clear]")?.addEventListener("click", () => { doc[open] = []; changed(); });
      el.querySelector("[data-done]")?.addEventListener("click", () => { open = null; render(); });
    }
    render();
    return {
      openDay(d) { open = d; render(); },
      reset(next) { Object.keys(doc).forEach(k => delete doc[k]); Object.assign(doc, JSON.parse(JSON.stringify(next))); open = null; render(); },
      firstProblemDay() { for (let d = 1; d <= 7; d++) if ((doc[d] || []).some(b => !valid(b))) return d; return null; },
      problems,
    };
  }
  window.OSTimeline = { mount, fmt };
})();
