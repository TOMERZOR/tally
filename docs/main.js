// Tally site. A small scroll runtime written for this page: every [data-act]
// gets --p, how far the reader is through it (0..1). The first screen draws a
// real edit from demo-data.js, with the scroll position as its playhead.
(() => {
  const D = window.TALLY_DEMO;
  const $ = (s, el = document) => el.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`; // a clock, not a counter
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) document.documentElement.classList.add("still");

  const acts = [...document.querySelectorAll("[data-act]")];
  const hooks = new Map();

  /* ── the edit: scroll is the playhead ───────────────────────────────── */
  if (D && $("#e-timeline")) {
    const cv = $("#e-timeline"), g = cv.getContext("2d");
    const rows = [["Host mic", "s1"], ["Guest mic", "s2"], ["Host cam", "cam1"], ["Guest cam", "cam2"], ["Wide", "cam3"]];
    const shots = D.paces.balanced;
    const css = getComputedStyle(document.documentElement);
    const C = { ink: css.getPropertyValue("--ink").trim(), red: css.getPropertyValue("--red").trim(), muted: css.getPropertyValue("--muted").trim(), track: "#d3d3ce", bar: "#8a8a84" };
    // source time -> program time: everything before t that was cut is gone
    const removedBefore = (t) => D.cuts.reduce((a, [s, e]) => a + clamp(t, s, e) - s, 0);
    const X = (t, e) => (t - removedBefore(t) * e) / D.raw; // 0..1 of the lane width
    const STATUS = [
      $("#edit-status").textContent, // the pitch, as written in the page
      "First it listens: who is speaking, on which mic.",
      "Then the dead air goes. Every cut can be put back.",
      "Then it directs. Red is the camera on air.",
    ];
    let last = { cam: "", status: 0, said: "", len: "", cuts: -1, shots: -1 };

    const draw = (p) => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const voices = ease(clamp(p / 0.16));
      const mark = ease(clamp((p - 0.18) / 0.1)); // cuts show up in red
      const close = ease(clamp((p - 0.3) / 0.22)); // then close
      const direct = clamp((p - 0.56) / 0.44); // then the cameras
      const shotsIn = ease(clamp(direct * 5));
      const play = direct * D.duration;
      const padL = w < 560 ? 74 : 104, padR = 16, padY = 12;
      const lane = (h - padY * 2) / rows.length, bh = Math.min(16, lane * 0.56), W = w - padL - padR;
      g.font = `500 ${w < 560 ? 11 : 13}px "Instrument Sans", system-ui, sans-serif`;
      g.textBaseline = "middle";
      const rr = (x, y, ww, hh, r = 3) => { if (ww <= 0) return; g.beginPath(); g.roundRect(x, y, Math.max(1.5, ww), hh, r); g.fill(); };
      const end = padL + X(D.raw, close) * W;
      let live = null;
      rows.forEach(([label, id], i) => {
        const y = padY + lane * i + (lane - bh) / 2;
        g.fillStyle = C.muted; g.globalAlpha = 1; g.fillText(label, 14, y + bh / 2 + 0.5);
        g.fillStyle = C.track; rr(padL, y, end - padL, bh, 4);
        if (id[0] === "s") {
          g.fillStyle = C.bar; g.globalAlpha = voices;
          for (const [a, b] of D.turns[id]) rr(padL + X(a, close) * W, y, (X(b, close) - X(a, close)) * W, bh);
        } else {
          g.fillStyle = C.bar; g.globalAlpha = (1 - shotsIn) * 0.55;
          rr(padL, y, end - padL, bh, 4); // raw: this camera rolled the whole time
          g.globalAlpha = shotsIn;
          for (const s of shots) {
            if (s[2] !== id) continue;
            const on = direct > 0 && play >= s[0] && play < s[1];
            if (on) live = s;
            g.fillStyle = on ? C.red : C.bar;
            rr(padL + (s[0] / D.raw) * W, y, ((s[1] - s[0]) / D.raw) * W - 1.5, bh);
          }
        }
        // what gets removed, in red, shrinking to nothing
        if (mark > 0 && close < 1) {
          g.fillStyle = C.red; g.globalAlpha = mark * (id[0] === "s" ? 1 : 0.5);
          for (const [a, b] of D.cuts) { const x0 = padL + X(a, close) * W, x1 = padL + X(b, close) * W; if (x1 - x0 > 0.4) g.fillRect(x0, y, x1 - x0, bh); }
        }
      });
      g.globalAlpha = 1;
      if (direct > 0) { g.fillStyle = C.ink; g.fillRect(padL + (play / D.raw) * W - 1, padY - 4, 2, h - padY * 2 + 8); }

      // the rest of the stage follows the same position
      const status = p < 0.05 ? 0 : p < 0.18 ? 1 : p < 0.56 ? 2 : 3;
      if (status !== last.status) { last.status = status; $("#edit-status").textContent = STATUS[status]; }
      const cam = live ? live[2] : "cam3";
      if (cam !== last.cam) { last.cam = cam; for (const id of Object.keys(D.cams)) $(`#e-${id}`).classList.toggle("on", id === cam); $("#e-cam-name").textContent = D.cams[cam]; }
      let said = "";
      if (direct > 0) {
        const spoken = D.words.filter((x) => x[0] <= play);
        const tail = [];
        for (let i = spoken.length - 1; i >= 0 && tail.length < 5; i--) { if (tail.length && (/[.?!]$/.test(spoken[i][1]) || spoken[i][2] !== tail[0][2])) break; tail.unshift(spoken[i]); }
        if (spoken.length && play - spoken.at(-1)[0] < 1.8) said = tail.map((x) => x[1]).join(" ");
      }
      if (said !== last.said) { last.said = said; $("#e-said").textContent = said; }
      const len = fmt(D.raw - (D.raw - D.duration) * close);
      if (len !== last.len) { last.len = len; $("#e-len").textContent = len; }
      const cuts = Math.round(mark * D.cuts.length);
      if (cuts !== last.cuts) { last.cuts = cuts; $("#e-cuts").textContent = cuts; }
      const sw = direct > 0 ? shots.filter((s) => s[0] > 0 && s[0] <= play).length : 0;
      if (sw !== last.shots) { last.shots = sw; $("#e-shots").textContent = sw; }
    };
    hooks.set($(".take"), draw);
    addEventListener("resize", () => draw(reduced ? 1 : +getComputedStyle($(".take")).getPropertyValue("--p") || 0));
    document.fonts?.ready.then(() => draw(reduced ? 1 : 0));

    // the same cut, as it shows in the Premiere panel (figures from the same data)
    if ($("#pk-len")) { $("#pk-len").textContent = fmt(D.duration); $("#pk-cuts").textContent = D.cuts.length; $("#pk-sw").textContent = shots.length - 1; }
    const pl = $("#panel-lanes");
    if (pl) for (const [id, label] of Object.entries(D.cams)) {
      // built node by node, never from an HTML string, so the page runs under a strict content policy
      const row = document.createElement("div"), name = document.createElement("span"), lane = document.createElement("div");
      row.className = "pl";
      name.textContent = label;
      const piece = (grow, cls) => { const i = document.createElement("i"); if (cls) i.className = cls; i.style.flexGrow = grow; lane.append(i); };
      let t = 0;
      for (const s of shots) { if (s[2] !== id) continue; if (s[0] > t) piece(s[0] - t); piece(s[1] - s[0], s[0] === 0 ? "on live" : "on"); t = s[1]; }
      if (D.duration > t) piece(D.duration - t);
      row.append(name, lane);
      pl.append(row);
    }
  }

  /* ── the runtime ────────────────────────────────────────────────────── */
  let queued = false;
  const update = () => {
    queued = false;
    const vh = innerHeight;
    for (const act of acts) {
      const r = act.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) continue;
      const span = r.height - vh;
      const p = reduced ? 1 : span > 40 ? clamp(-r.top / span) : clamp((vh - r.top) / (vh + r.height));
      act.style.setProperty("--p", p.toFixed(4));
      hooks.get(act)?.(p);
    }
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.__tallyUpdate = update; // lets a test harness step the page without waiting for a frame
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", request);
  update();

  /* ── reels play only while they are on screen ───────────────────────── */
  const vio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && !reduced) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: 0.35 });
  document.querySelectorAll("video").forEach((v) => vio.observe(v));

  /* ── the sections that do not move get ordinary entrances ───────────── */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15 });
  document.querySelectorAll(".reels > *, .how-copy > *, .versus tbody tr, .dl-copy > *, .faq h2, .faq details").forEach((el, i) => { el.classList.add("rise"); el.style.setProperty("--d", `${(i % 4) * 70}ms`); io.observe(el); });
})();
