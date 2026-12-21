const state = {
  presets: [],
  pages: [],
  drafts: [],
  settings: {},
  accounts: { youtube: {}, instagram: {}, facebook: {} },
  dailyReport: null,
  analyticsHistory: [],
  rawUploads: [],
  myVoices: [],
  voiceStudioVoices: [],
  aiVoices: [],
  audioMoods: [],
  voiceMode: "ai",
  selectedVoiceId: "hi-IN-MadhurNeural",
  instaTodayCount: 0,
  ffmpeg: { installed: false },
  activePresetId: "aviation",
  activePageId: "page-aviation",
  activeDraftId: null,
  pilotFilter: "All",
  snipTimer: null,
  snipSceneIdx: 0,
  snipRatio: "16:9"
};

const VIEW_META = {
  command: {
    title: "Command Center",
    sub: "Every page has its own AI brain — Aviation, True Crime, Finance, Tech & custom niches on autopilot."
  },
  pulse: {
    title: "Pulse · Daily Analytics & Fix Coach",
    sub: "Unified daily analysis for YouTube, Instagram & Facebook — exact breakdown of what to fix today."
  },
  kestrel: {
    title: "Kestrel · Live Trend Radar",
    sub: "Real-time outlier signals from YouTube, Google News & Reddit tailored to your selected niche preset."
  },
  quill: {
    title: "Quill · Script & Preset Studio",
    sub: "Generate high-retention hooks, scene-by-scene scripts, carousels & SEO packs in Hinglish or English."
  },
  snip: {
    title: "Snip · 16:9 & 9:16 Video Studio",
    sub: "Upload raw videos, preview 16:9 YouTube (Unlimited) & 9:16 Instagram (<3 min), and render real MP4s locally."
  },
  pilot: {
    title: "Pilot · Approval Queue & Scheduler",
    sub: "You're the talent. Nothing posts until you approve or schedule it."
  },
  presets: {
    title: "Presets, Pages & API Keys",
    sub: "Create unlimited custom niche presets (Space, Cars, Cricket, History, etc.) and manage your AI keys."
  }
};

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2800);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function getPreset(id) {
  return state.presets.find((p) => p.id === id) || state.presets[0];
}

function switchView(view) {
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  document.getElementById("view-title").textContent = VIEW_META[view].title;
  document.getElementById("view-subtitle").textContent = VIEW_META[view].sub;

  if (view === "kestrel") loadRadar(state.activePresetId, false);
  if (view === "pulse") renderPulse();
  if (view === "snip") renderSnip();
  if (view === "pilot") renderPilot();
}
window.switchView = switchView;

function selectPreset(presetId) {
  state.activePresetId = presetId;
  const preset = getPreset(presetId);
  if (!preset) return;

  document.getElementById("topbar-preset-icon").textContent = preset.icon;
  document.getElementById("topbar-preset-name").textContent = preset.name;
  document.getElementById("quill-preset").value = preset.id;
  document.getElementById("quill-format").value = preset.defaultFormat || "YouTube Shorts";
  document.getElementById("quill-lang").value = preset.defaultLanguage || "Hinglish";
  renderQuillPresetHelpers();
  renderRadarPills();
}

async function bootstrap() {
  const data = await api("/api/bootstrap");
  state.presets = data.presets;
  state.pages = data.pages;
  state.drafts = data.drafts;
  state.settings = data.settings;
  state.accounts = data.accounts || { youtube: {}, instagram: {}, facebook: {} };
  state.dailyReport = data.dailyReport || null;
  state.analyticsHistory = data.analyticsHistory || [];
  state.rawUploads = data.rawUploads || [];
  state.myVoices = data.myVoices || [];
  state.voiceStudioVoices = data.voiceStudioVoices || [];
  state.aiVoices = data.aiVoices || [];
  state.audioMoods = data.audioMoods || [];
  state.instaTodayCount = data.instaTodayCount || 0;
  state.ffmpeg = data.ffmpeg;
  if (state.drafts.length && !state.activeDraftId) {
    state.activeDraftId = state.drafts[0].id;
  }

  renderAll();
  selectPreset(state.activePresetId);
}

function renderAll() {
  renderSidebarPages();
  renderStats();
  renderBrainNetwork();
  renderCommandPresets();
  renderSelectOptions();
  renderRadarPills();
  renderPilot();
  renderSnip();
  renderSettingsState();
  renderAccountsState();
  renderRawUploads();
  renderVoiceOptions();
  renderPulse();
}

function renderPulse() {
  const rep = state.dailyReport;
  if (!rep) return;
  document.getElementById("pulse-date-label").textContent = rep.dateLabel || "TODAY";
  document.getElementById("pulse-overall-score").textContent = `${rep.overallScore}/100`;
  document.getElementById("nav-pulse-badge").textContent = `${rep.overallScore}%`;

  const yt = rep.platforms.youtube;
  const ig = rep.platforms.instagram;
  const fb = rep.platforms.facebook;

  document.getElementById("pulse-platform-cards").innerHTML = `
    <div class="pulse-plat-card">
      <div class="pulse-plat-top">
        <strong>▶ YouTube (${escapeHtml(yt.handle)})</strong>
        <span class="pulse-plat-score" style="color:${yt.score >= 80 ? "#10b981" : "#f59e0b"};">${yt.score}/100</span>
      </div>
      <div class="muted">${yt.followers.toLocaleString()} Subs · ${yt.views7d.toLocaleString()} views (7d)</div>
      <div style="font-size:12.5px;">CTR: <strong>${yt.ctr}%</strong> · Retention: <strong>${yt.avgRetention}%</strong></div>
    </div>
    <div class="pulse-plat-card">
      <div class="pulse-plat-top">
        <strong>📸 Instagram (${escapeHtml(ig.handle)})</strong>
        <span class="pulse-plat-score" style="color:${ig.score >= 80 ? "#10b981" : "#f59e0b"};">${ig.score}/100</span>
      </div>
      <div class="muted">${ig.followers.toLocaleString()} Followers · ${ig.reach7d.toLocaleString()} reach (7d)</div>
      <div style="font-size:12.5px;">Avg Reel: <strong>${ig.avgReelViews.toLocaleString()}</strong> · Saves: <strong>${ig.saveRate}%</strong></div>
    </div>
    <div class="pulse-plat-card">
      <div class="pulse-plat-top">
        <strong>📘 Facebook (${escapeHtml(fb.handle)})</strong>
        <span class="pulse-plat-score" style="color:${fb.score >= 80 ? "#10b981" : "#f59e0b"};">${fb.score}/100</span>
      </div>
      <div class="muted">${fb.followers.toLocaleString()} Followers · ${fb.views3s7d.toLocaleString()} 3s views</div>
      <div style="font-size:12.5px;">1-Min Hold: <strong>${fb.holdRatio}%</strong> · Shares: <strong>${fb.shares7d}</strong></div>
    </div>
  `;

  const fixEl = document.getElementById("pulse-fix-list");
  fixEl.innerHTML = (rep.fixes || [])
    .map(
      (f) => `
      <div class="fix-card ${f.priority}">
        <div class="fix-meta">
          <strong>${f.platform}</strong>
          <span class="prio-pill ${f.priority}">${f.priority}</span>
        </div>
        <div style="font-size:14px;font-weight:700;">${escapeHtml(f.title)}</div>
        <div class="muted" style="line-height:1.45;">${escapeHtml(f.fix)}</div>
        <div>
          <button class="btn secondary sm fix-go-quill" data-preset="${f.actionPreset}" data-format="${f.actionFormat}">✍️ Fix in Quill Studio</button>
        </div>
      </div>`
    )
    .join("");

  fixEl.querySelectorAll(".fix-go-quill").forEach((b) =>
    b.addEventListener("click", () => {
      selectPreset(b.dataset.preset);
      document.getElementById("quill-format").value = b.dataset.format;
      switchView("quill");
      toast(`Opened Quill Studio to fix ${b.dataset.format}!`);
    })
  );

  // Sync form inputs
  document.getElementById("m-yt-subs").value = yt.followers;
  document.getElementById("m-yt-views").value = yt.views7d;
  document.getElementById("m-yt-ctr").value = yt.ctr;
  document.getElementById("m-yt-ret").value = yt.avgRetention;
  document.getElementById("m-ig-fol").value = ig.followers;
  document.getElementById("m-ig-reach").value = ig.reach7d;
  document.getElementById("m-ig-views").value = ig.avgReelViews;
  document.getElementById("m-ig-save").value = ig.saveRate;
  document.getElementById("m-fb-fol").value = fb.followers;
  document.getElementById("m-fb-3s").value = fb.views3s7d;
  document.getElementById("m-fb-1m").value = fb.views1m7d;
  document.getElementById("m-fb-shares").value = fb.shares7d;
}

function renderVoiceOptions(selectValue = null) {
  if (selectValue) state.selectedVoiceId = selectValue;

  const aiSel = document.getElementById("snip-ai-voice-select");
  if (aiSel && state.aiVoices.length) {
    aiSel.innerHTML = state.aiVoices
      .map((v) => `<option value="${v.id}">[${v.lang}] ${v.name} — ${v.style}</option>`)
      .join("");
    if (state.aiVoices.some((v) => v.id === state.selectedVoiceId)) {
      aiSel.value = state.selectedVoiceId;
    }
    const chosen = state.aiVoices.find((v) => v.id === aiSel.value);
    const descEl = document.getElementById("ai-voice-desc");
    if (descEl && chosen) descEl.textContent = `${chosen.lang} · ${chosen.style}`;
  }

  const moodSel = document.getElementById("snip-audio-mood");
  if (moodSel && state.audioMoods.length && !moodSel.options.length) {
    moodSel.innerHTML = state.audioMoods
      .map((m) => `<option value="${m.id}">${m.name} — ${m.desc}</option>`)
      .join("");
  }

  const customList = document.getElementById("custom-voice-list");
  if (customList) {
    const items = [];
    state.myVoices.forEach((v) => {
      const val = `myvoice:${v.id}`;
      const isAct = state.selectedVoiceId === val;
      items.push(`
        <div class="custom-voice-item ${isAct ? "active" : ""}">
          <span>🎤 <strong>${escapeHtml(v.label || v.originalName)}</strong> (${v.sizeKB} KB)</span>
          <div style="display:flex;gap:6px;">
            <button class="btn ghost sm cv-play" data-url="${v.publicUrl}">▶</button>
            <button class="btn ${isAct ? "success" : "secondary"} sm cv-use" data-val="${val}" data-name="${escapeHtml(v.label || v.originalName)}">${isAct ? "✓ Active" : "Use"}</button>
            <button class="btn danger sm cv-del" data-id="${v.id}">✕</button>
          </div>
        </div>`);
    });
    state.voiceStudioVoices.forEach((vs) => {
      const id = vs.id || vs.voice_id || vs.name;
      const name = vs.name || id;
      const val = `voicestudio:${id}`;
      const isAct = state.selectedVoiceId === val;
      items.push(`
        <div class="custom-voice-item ${isAct ? "active" : ""}">
          <span>🧬 <strong>VoiceStudio: ${escapeHtml(name)}</strong></span>
          <button class="btn ${isAct ? "success" : "secondary"} sm cv-use" data-val="${val}" data-name="VoiceStudio: ${escapeHtml(name)}">${isAct ? "✓ Active" : "Use"}</button>
        </div>`);
    });
    customList.innerHTML = items.length
      ? items.join("")
      : `<div class="muted" style="font-size:12px;margin-top:6px;">No custom voices saved yet — click Record or Upload above to add yours or any other voice!</div>`;

    customList.querySelectorAll(".cv-play").forEach((b) =>
      b.addEventListener("click", () => {
        const a = document.getElementById("my-voice-audio");
        a.src = b.dataset.url;
        a.style.display = "block";
        a.play().catch(() => {});
      })
    );
    customList.querySelectorAll(".cv-use").forEach((b) =>
      b.addEventListener("click", () => {
        state.selectedVoiceId = b.dataset.val;
        renderVoiceOptions();
        updateActiveVoiceSummary();
        toast(`Selected custom voice: ${b.dataset.name}`);
      })
    );
    customList.querySelectorAll(".cv-del").forEach((b) =>
      b.addEventListener("click", async () => {
        await api(`/api/voices/${b.dataset.id}`, { method: "DELETE" });
        state.myVoices = state.myVoices.filter((v) => v.id !== b.dataset.id);
        if (state.selectedVoiceId === `myvoice:${b.dataset.id}`) {
          state.selectedVoiceId = "hi-IN-MadhurNeural";
        }
        renderVoiceOptions();
        updateActiveVoiceSummary();
        toast("Custom voice deleted");
      })
    );
  }

  const vsBadge = document.getElementById("voicestudio-badge");
  if (vsBadge) {
    vsBadge.textContent = state.voiceStudioVoices.length
      ? `VoiceStudio: Connected (${state.voiceStudioVoices.length})`
      : `${state.aiVoices.length} AI Voices · ${state.myVoices.length} Custom`;
    vsBadge.classList.toggle("set", true);
  }
  updateActiveVoiceSummary();
}

function updateActiveVoiceSummary() {
  const el = document.getElementById("active-voice-summary");
  if (!el) return;
  if (state.selectedVoiceId.startsWith("myvoice:")) {
    const id = state.selectedVoiceId.replace("myvoice:", "");
    const found = state.myVoices.find((v) => v.id === id);
    el.textContent = `🎤 My/Custom Voice: ${found?.label || found?.originalName || "Custom"}`;
  } else if (state.selectedVoiceId.startsWith("voicestudio:")) {
    el.textContent = `🧬 VoiceStudio Clone: ${state.selectedVoiceId.replace("voicestudio:", "")}`;
  } else {
    const ai = state.aiVoices.find((v) => v.id === state.selectedVoiceId);
    el.textContent = ai ? `🤖 AI Voice: ${ai.name} (${ai.lang})` : state.selectedVoiceId;
  }
}

function renderAccountsState() {
  const yt = state.accounts?.youtube || {};
  const ig = state.accounts?.instagram || {};
  const fb = state.accounts?.facebook || {};
  const bYt = document.getElementById("badge-yt");
  const bIg = document.getElementById("badge-ig");
  const bFb = document.getElementById("badge-fb");
  bYt.textContent = yt.connected ? `▶ YT: ${yt.handle || yt.name}` : "▶ YT: Link";
  bYt.classList.toggle("linked", Boolean(yt.connected));
  bIg.textContent = ig.connected ? `📸 IG: ${ig.handle || ig.name}` : "📸 IG: Link";
  bIg.classList.toggle("linked", Boolean(ig.connected));
  if (bFb) {
    bFb.textContent = fb.connected ? `📘 FB: ${fb.handle || fb.name}` : "📘 FB: Link";
    bFb.classList.toggle("linked", Boolean(fb.connected));
  }

  document.getElementById("acc-yt-name").value = yt.name || "";
  document.getElementById("acc-yt-handle").value = yt.handle || "";
  document.getElementById("acc-ig-name").value = ig.name || "";
  document.getElementById("acc-ig-handle").value = ig.handle || "";
  if (document.getElementById("acc-fb-name")) {
    document.getElementById("acc-fb-name").value = fb.name || "";
    document.getElementById("acc-fb-handle").value = fb.handle || "";
  }

  const meter = document.getElementById("ig-today-meter");
  const limit = state.settings?.instaDailyLimit || 1;
  meter.textContent = `IG Today: ${state.instaTodayCount} / ${limit} Safe Limit`;
  meter.classList.toggle("full", state.instaTodayCount >= limit);
}

function renderRawUploads() {
  const el = document.getElementById("raw-uploads-list");
  if (!state.rawUploads.length) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = state.rawUploads
    .slice(0, 5)
    .map(
      (r) => `
      <div class="raw-item">
        <span>🎞️ <strong>${escapeHtml(r.originalName)}</strong> (${r.sizeMB} MB)</span>
        <div style="display:flex;gap:6px;">
          <button class="btn secondary sm raw-use-btn" data-path="${encodeURIComponent(r.fullPath)}" data-url="${r.publicUrl}">Use & Play</button>
        </div>
      </div>`
    )
    .join("");
  el.querySelectorAll(".raw-use-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.getElementById("snip-input-path").value = decodeURIComponent(b.dataset.path);
      const video = document.getElementById("snip-real-video");
      video.src = b.dataset.url;
      video.play().catch(() => {});
      document.getElementById("snip-video-meta").textContent = `Loaded raw upload: ${decodeURIComponent(b.dataset.path)}`;
      toast("Raw video loaded into Snip!");
    });
  });
}

function renderStats() {
  const pending = state.drafts.filter((d) => d.status === "Needs Approval").length;
  const scheduled = state.drafts.filter((d) => d.status === "Scheduled").length;
  document.getElementById("stat-pages").textContent = state.pages.length;
  document.getElementById("stat-presets").textContent = state.presets.length;
  document.getElementById("stat-pending").textContent = pending;
  document.getElementById("stat-scheduled").textContent = scheduled;
  document.getElementById("nav-approval-badge").textContent = pending;
  document.getElementById("sidebar-page-count").textContent = state.pages.length;

  const ffPill = document.getElementById("ffmpeg-pill");
  if (state.ffmpeg?.installed) {
    ffPill.classList.add("ok");
    ffPill.innerHTML = `<span class="dot"></span><span>ffmpeg Local Engine Ready</span>`;
  } else {
    ffPill.innerHTML = `<span class="dot"></span><span>ffmpeg Not Detected</span>`;
  }
}

function renderSidebarPages() {
  const el = document.getElementById("sidebar-pages");
  el.innerHTML = state.pages
    .map((pg) => {
      const p = getPreset(pg.presetId);
      const isActive = pg.id === state.activePageId;
      return `
        <div class="page-mini ${isActive ? "active" : ""}" data-page-id="${pg.id}">
          <div class="page-mini-icon">${p?.icon || "🎬"}</div>
          <div>
            <div class="page-mini-name">${pg.name}</div>
            <div class="page-mini-sub">${pg.platform} · ${p?.shortName || ""}</div>
          </div>
        </div>`;
    })
    .join("");

  el.querySelectorAll(".page-mini").forEach((node) => {
    node.addEventListener("click", () => {
      const pg = state.pages.find((x) => x.id === node.dataset.pageId);
      if (!pg) return;
      state.activePageId = pg.id;
      selectPreset(pg.presetId);
      document.getElementById("quill-page").value = pg.name;
      renderSidebarPages();
      renderBrainNetwork();
      toast(`Switched active brain to ${pg.name}`);
    });
  });
}

function renderBrainNetwork() {
  const container = document.getElementById("brain-network");
  const cx = 250, cy = 195, r = 132;
  const count = state.pages.length || 1;

  const lines = [];
  const nodes = [];

  state.pages.forEach((pg, i) => {
    const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    const preset = getPreset(pg.presetId);
    const color = pg.platform === "YouTube" ? "#f43f5e" : "#a855f7";
    const active = pg.id === state.activePageId;

    lines.push(
      `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${active ? "#38bdf8" : "rgba(255,255,255,0.16)"}" stroke-width="${active ? 2.5 : 1.4}" stroke-dasharray="${active ? "" : "4 4"}" />`
    );

    nodes.push(`
      <g class="brain-node" data-page-id="${pg.id}" style="cursor:pointer;">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${active ? 30 : 25}" fill="#141720" stroke="${active ? "#38bdf8" : color}" stroke-width="${active ? 3 : 2}" />
        <text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}" text-anchor="middle" font-size="16">${preset?.icon || "🎬"}</text>
        <text x="${x.toFixed(1)}" y="${(y + 42).toFixed(1)}" text-anchor="middle" fill="#f4f6fb" font-size="11" font-weight="700">${pg.name}</text>
        <text x="${x.toFixed(1)}" y="${(y + 55).toFixed(1)}" text-anchor="middle" fill="#949cb2" font-size="9.5">${pg.avgViews} avg · ${pg.platform}</text>
      </g>
    `);
  });

  container.innerHTML = `
    <svg viewBox="0 0 500 390">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 6" />
      <circle cx="${cx}" cy="${cy}" r="64" fill="rgba(56,189,248,0.07)" stroke="rgba(56,189,248,0.25)" />
      ${lines.join("")}
      <g>
        <circle cx="${cx}" cy="${cy}" r="42" fill="#0d1320" stroke="#38bdf8" stroke-width="2.5" />
        <text x="${cx}" y="${cy - 3}" text-anchor="middle" fill="#38bdf8" font-size="12" font-weight="800">GAURAV</text>
        <text x="${cx}" y="${cy + 13}" text-anchor="middle" fill="#cbd5e1" font-size="10">AI STUDIO</text>
      </g>
      ${nodes.join("")}
    </svg>
  `;

  container.querySelectorAll(".brain-node").forEach((g) => {
    g.addEventListener("click", () => {
      const pg = state.pages.find((x) => x.id === g.dataset.pageId);
      if (!pg) return;
      state.activePageId = pg.id;
      selectPreset(pg.presetId);
      document.getElementById("quill-page").value = pg.name;
      renderSidebarPages();
      renderBrainNetwork();
      toast(`Focused ${pg.name} (${getPreset(pg.presetId)?.shortName})`);
    });
  });
}

function renderCommandPresets() {
  const el = document.getElementById("command-presets");
  el.innerHTML = state.presets
    .map(
      (p) => `
      <div class="preset-card" data-preset="${p.id}">
        <div class="preset-card-top">
          <div class="preset-card-icon" style="background:${p.accentSoft};border:1px solid ${p.accent}55;">${p.icon}</div>
          <span class="tag-chip" style="background:${p.accentSoft};color:${p.accent};">${p.defaultFormat}</span>
        </div>
        <div class="preset-card-title">${p.name}</div>
        <div class="preset-card-desc">${p.tagline}</div>
        <div class="preset-card-actions">
          <button class="btn secondary sm btn-radar" data-preset="${p.id}">📡 Radar</button>
          <button class="btn primary sm btn-write" data-preset="${p.id}">✍️ Write Video</button>
        </div>
      </div>`
    )
    .join("");

  el.querySelectorAll(".btn-radar").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      selectPreset(b.dataset.preset);
      switchView("kestrel");
    })
  );
  el.querySelectorAll(".btn-write").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      selectPreset(b.dataset.preset);
      switchView("quill");
    })
  );
}

function renderSelectOptions() {
  const presetOpts = state.presets.map((p) => `<option value="${p.id}">${p.icon} ${p.name}</option>`).join("");
  document.getElementById("quill-preset").innerHTML = presetOpts;
  document.getElementById("np-preset").innerHTML = presetOpts;

  const pageOpts = state.pages.map((pg) => `<option value="${pg.name}">${pg.name} (${pg.platform})</option>`).join("");
  document.getElementById("quill-page").innerHTML = pageOpts;

  document.getElementById("quill-preset").value = state.activePresetId;
  renderQuillPresetHelpers();
}

function renderQuillPresetHelpers() {
  const p = getPreset(document.getElementById("quill-preset").value || state.activePresetId);
  if (!p) return;

  const chips = document.getElementById("quill-sample-chips");
  chips.innerHTML = (p.sampleTopics || [])
    .map((t) => `<button type="button" class="sample-chip">${t}</button>`)
    .join("");
  chips.querySelectorAll(".sample-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("quill-topic").value = btn.textContent;
    });
  });

  document.getElementById("quill-preset-dna").innerHTML = `
    <div><strong>Pacing:</strong> ${p.pacing}</div>
    <div><strong>Audio Mood:</strong> ${p.musicMood}</div>
    <div><strong>Visual DNA:</strong> ${(p.visualRules || [])[0] || "Custom B-roll"}</div>
  `;
}

// ---------- KESTREL RADAR ----------
function renderRadarPills() {
  const el = document.getElementById("radar-preset-pills");
  el.innerHTML = state.presets
    .map(
      (p) => `<button class="pill ${p.id === state.activePresetId ? "active" : ""}" data-preset="${p.id}">${p.icon} ${p.shortName}</button>`
    )
    .join("");
  el.querySelectorAll(".pill").forEach((b) =>
    b.addEventListener("click", () => {
      selectPreset(b.dataset.preset);
      loadRadar(b.dataset.preset, false);
    })
  );
}

async function loadRadar(presetId, refresh = false) {
  const list = document.getElementById("radar-list");
  list.innerHTML = `<div class="empty-state">Scanning live YouTube, Google News & Reddit signals for <strong>${getPreset(presetId)?.name}</strong>...</div>`;
  try {
    const data = await api(`/api/radar?presetId=${encodeURIComponent(presetId)}&refresh=${refresh ? "1" : "0"}`);
    document.getElementById("cnt-yt").textContent = data.counts?.YouTube ?? 0;
    document.getElementById("cnt-news").textContent = data.counts?.News ?? 0;
    document.getElementById("cnt-reddit").textContent = data.counts?.Reddit ?? 0;
    document.getElementById("cnt-total").textContent = data.counts?.Total ?? 0;

    list.innerHTML = (data.items || [])
      .map(
        (item) => `
        <div class="radar-card">
          ${item.thumbnail ? `<img class="radar-thumb" src="${item.thumbnail}" alt="" loading="lazy" />` : ""}
          <div class="radar-body">
            <div class="radar-meta">
              <span class="source-tag ${item.source}">${item.source} · ${item.sourceDetail}</span>
              <span class="score-badge">🔥 ${item.outlierScore}</span>
            </div>
            <div class="radar-title">${escapeHtml(item.title)}</div>
            <div class="radar-metric">${escapeHtml(item.metricLabel)} · ${item.ageHours}h ago</div>
            <div class="radar-actions">
              <button class="btn primary sm use-topic-btn" data-title="${encodeURIComponent(item.title)}" data-preset="${presetId}">✨ Write Script</button>
              ${item.url && item.url !== "#" ? `<a class="btn ghost sm" href="${item.url}" target="_blank" rel="noreferrer">Open ↗</a>` : ""}
            </div>
          </div>
        </div>`
      )
      .join("");

    list.querySelectorAll(".use-topic-btn").forEach((b) => {
      b.addEventListener("click", () => {
        selectPreset(b.dataset.preset);
        document.getElementById("quill-topic").value = decodeURIComponent(b.dataset.title);
        switchView("quill");
        toast("Loaded trending topic into Quill Studio!");
      });
    });
  } catch (err) {
    list.innerHTML = `<div class="empty-state">Could not load radar: ${escapeHtml(err.message)}</div>`;
  }
}

// ---------- QUILL OUTPUT ----------
function renderQuillDraft(draft) {
  state.activeDraftId = draft.id;
  const out = document.getElementById("quill-output");
  out.innerHTML = `
    <div class="output-stack">
      <div class="chief-banner">
        <div>
          <div style="font-size:12px;color:#6ee7b7;font-weight:700;">CHIEF QUALITY CHECK · ${draft.chief.verdict}</div>
          <h3 style="margin-top:4px;">${draft.presetIcon} ${escapeHtml(draft.title)}</h3>
          <div class="muted" style="margin-top:2px;">Engine: ${draft.engine} · ${draft.format} · ${draft.language} · ~${draft.chief.estDurationSec}s (${draft.chief.wordCount} words)</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px;">
          <div class="chief-score-ring">${draft.chief.totalScore}/100</div>
          <button class="btn primary sm" id="out-preview-snip">🎬 Preview in Snip</button>
          <button class="btn success sm" id="out-approve-btn">✅ Approve</button>
          <a class="btn secondary sm" href="/api/srt/${draft.id}" download>⬇ .SRT</a>
        </div>
        <div class="chief-checks" style="width:100%;">
          ${draft.chief.checks
            .map(
              (c) => `<div class="chief-check-item"><strong>${c.pass ? "✅" : "⚠️"} ${c.name}</strong><div class="muted">${c.note}</div></div>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>3 Viral Hook Options</h3>
            <p class="muted">Thumbnail Text: <strong style="color:#facc15;">${escapeHtml(draft.thumbnailText || "")}</strong>${draft.thumbnailLayout ? `<br/><span>${escapeHtml(draft.thumbnailLayout)}</span>` : ""}</p>
          </div>
        </div>
        <div class="hooks-list">
          ${(draft.hooks || [])
            .map(
              (h) => `
              <div class="hook-row">
                <div>
                  <div class="hook-style">${escapeHtml(h.style)}</div>
                  <div>${escapeHtml(h.line)}</div>
                </div>
                <span class="score-badge">${h.score}/100</span>
              </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Scene-by-Scene Script, Visuals & SFX</h3>
            <p class="muted">Tailored to ${escapeHtml(draft.presetName)} visual DNA</p>
          </div>
        </div>
        <div class="scene-table">
          ${(draft.scenes || [])
            .map(
              (s) => `
              <div class="scene-row">
                <div>
                  <div class="scene-time">${escapeHtml(s.time)}</div>
                  <span class="scene-beat">${escapeHtml(s.beat)}</span>
                </div>
                <div>
                  <div class="scene-spoken">${escapeHtml(s.spoken)}</div>
                  <div class="scene-cues">
                    <span class="cue-pill">🎥 ${escapeHtml(s.visual)}</span>
                    <span class="cue-pill">🔊 ${escapeHtml(s.sfx)}</span>
                    <span class="cue-pill">💬 ${escapeHtml(s.caption)}</span>
                  </div>
                </div>
              </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Instagram 6-Slide Carousel Version</h3>
        </div>
        <div class="carousel-grid">
          ${(draft.carouselSlides || [])
            .map(
              (sl) => `
              <div class="slide-card">
                <div class="slide-num">SLIDE 0${sl.slide}</div>
                <div class="slide-head">${escapeHtml(sl.headline)}</div>
                <div class="slide-body">${escapeHtml(sl.body)}</div>
              </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <h3>Post Caption & SEO Tags</h3>
        <pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;color:#cbd5e1;margin-top:8px;">${escapeHtml(draft.captionPost || "")}</pre>
        <div class="tag-row">
          ${(draft.tags || []).map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`).join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("out-preview-snip").addEventListener("click", () => {
    state.activeDraftId = draft.id;
    switchView("snip");
  });
  document.getElementById("out-approve-btn").addEventListener("click", async () => {
    await updateDraftStatus(draft.id, "Approved");
    toast("Draft approved in Pilot queue!");
  });
}

// ---------- SNIP 9:16 PREVIEW & FFMPEG ----------
function renderSnip() {
  const select = document.getElementById("snip-draft-select");
  select.innerHTML = state.drafts
    .map((d) => `<option value="${d.id}">${d.presetIcon} ${d.title.slice(0, 38)}</option>`)
    .join("");
  if (state.activeDraftId) select.value = state.activeDraftId;

  const draft = state.drafts.find((d) => d.id === select.value) || state.drafts[0];
  if (!draft) return;
  state.activeDraftId = draft.id;

  const styleSelect = document.getElementById("snip-style-select");
  styleSelect.value = draft.captionStyle || "kinetic-yellow";
  state.snipRatio = draft.format === "YouTube Long-Form" || draft.aspectRatio === "16:9" ? "16:9" : "9:16";
  document.getElementById("snip-export-ratio").value = state.snipRatio;
  document.querySelectorAll("#snip-ratio-toggle .pill").forEach((b) =>
    b.classList.toggle("active", b.dataset.ratio === state.snipRatio)
  );
  applyPhoneStyle(styleSelect.value);

  document.getElementById("phone-niche-badge").textContent = `${draft.presetIcon} ${draft.presetName.toUpperCase()} · ${state.snipRatio}`;
  renderCutSheet(draft, 0);
  showSnipScene(draft, 0);
}

function applyPhoneStyle(style) {
  const frame = document.getElementById("phone-frame");
  const ratioCls = state.snipRatio === "16:9" ? "ratio-16x9" : "ratio-9x16";
  frame.className = `phone-frame ${ratioCls} style-${style}`;
}

function renderCutSheet(draft, activeIdx) {
  const el = document.getElementById("snip-cut-sheet");
  el.innerHTML = (draft.scenes || [])
    .map(
      (s, idx) => `
      <div class="cut-item ${idx === activeIdx ? "active" : ""}" data-idx="${idx}">
        <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
          <strong style="color:#38bdf8;">${s.time} · ${s.beat}</strong>
          <span class="muted">${escapeHtml(s.caption)}</span>
        </div>
        <div class="muted">${escapeHtml(s.spoken)}</div>
      </div>`
    )
    .join("");

  el.querySelectorAll(".cut-item").forEach((node) => {
    node.addEventListener("click", () => {
      stopSnipPlayback();
      showSnipScene(draft, Number(node.dataset.idx));
    });
  });
}

function showSnipScene(draft, idx) {
  const scenes = draft.scenes || [];
  if (!scenes.length) return;
  const s = scenes[idx % scenes.length];
  state.snipSceneIdx = idx % scenes.length;
  document.getElementById("phone-timer").textContent = s.time;
  document.getElementById("phone-visual-text").textContent = `${s.visual} · SFX: ${s.sfx}`;
  document.getElementById("phone-caption-text").textContent = s.caption || s.spoken;
  const pct = Math.round(((state.snipSceneIdx + 1) / scenes.length) * 100);
  document.getElementById("phone-progress-bar").style.width = `${pct}%`;
  renderCutSheet(draft, state.snipSceneIdx);
}

function stopSnipPlayback() {
  if (state.snipTimer) {
    clearInterval(state.snipTimer);
    state.snipTimer = null;
  }
  document.getElementById("phone-waveform").classList.remove("playing");
  document.getElementById("snip-play-btn").textContent = "▶ Play Preview";
}

function toggleSnipPlayback() {
  const draft = state.drafts.find((d) => d.id === state.activeDraftId);
  if (!draft) return;
  if (state.snipTimer) {
    stopSnipPlayback();
    return;
  }
  document.getElementById("phone-waveform").classList.add("playing");
  document.getElementById("snip-play-btn").textContent = "⏸ Pause";
  showSnipScene(draft, state.snipSceneIdx);
  state.snipTimer = setInterval(() => {
    state.snipSceneIdx = (state.snipSceneIdx + 1) % draft.scenes.length;
    showSnipScene(draft, state.snipSceneIdx);
  }, 2600);
}

// ---------- PILOT APPROVALS ----------
function renderPilot() {
  const list = document.getElementById("pilot-list");
  const filtered =
    state.pilotFilter === "All"
      ? state.drafts
      : state.drafts.filter((d) => d.status === state.pilotFilter);

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">No drafts in "${state.pilotFilter}". Generate a video in Quill Studio!</div>`;
    return;
  }

  list.innerHTML = filtered
    .map((d) => {
      const statusCls = d.status.split(" ")[0];
      const schedText = d.scheduledFor ? `Scheduled: ${new Date(d.scheduledFor).toLocaleString()}` : "Not scheduled yet";
      return `
        <div class="pilot-card">
          <div class="radar-meta">
            <span>${d.presetIcon} <strong>${escapeHtml(d.pageName)}</strong> · ${d.format}</span>
            <span class="status-chip ${statusCls}">${d.status}</span>
          </div>
          <div class="radar-title">${escapeHtml(d.title)}</div>
          <div class="muted" style="font-size:12.5px;">"${escapeHtml(d.hooks?.[0]?.line || "")}"</div>
          <div class="radar-meta">
            <span class="score-badge">Chief: ${d.chief?.totalScore || 90}/100</span>
            <span class="muted">${schedText}</span>
          </div>
          <div class="radar-actions">
            ${d.status !== "Approved" ? `<button class="btn success sm p-approve" data-id="${d.id}">✅ Approve</button>` : ""}
            <button class="btn primary sm p-sched" data-id="${d.id}">🗓️ Schedule +4h</button>
            <button class="btn secondary sm p-snip" data-id="${d.id}">🎬 Preview</button>
            <button class="btn danger sm p-del" data-id="${d.id}">✕</button>
          </div>
        </div>`;
    })
    .join("");

  list.querySelectorAll(".p-approve").forEach((b) =>
    b.addEventListener("click", () => updateDraftStatus(b.dataset.id, "Approved"))
  );
  list.querySelectorAll(".p-sched").forEach((b) =>
    b.addEventListener("click", () =>
      updateDraftStatus(b.dataset.id, "Scheduled", new Date(Date.now() + 3600000 * 4).toISOString())
    )
  );
  list.querySelectorAll(".p-snip").forEach((b) =>
    b.addEventListener("click", () => {
      state.activeDraftId = b.dataset.id;
      switchView("snip");
    })
  );
  list.querySelectorAll(".p-del").forEach((b) =>
    b.addEventListener("click", async () => {
      await api(`/api/drafts/${b.dataset.id}`, { method: "DELETE" });
      state.drafts = state.drafts.filter((d) => d.id !== b.dataset.id);
      renderStats();
      renderPilot();
      toast("Draft rejected & removed");
    })
  );
}

async function updateDraftStatus(id, status, scheduledFor, autoNextSafeDay = false) {
  try {
    const res = await fetch(`/api/drafts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, ...(scheduledFor ? { scheduledFor } : {}), autoNextSafeDay })
    });
    const data = await res.json();
    if (res.status === 409 && data.guardrailBlocked) {
      // Automatically queue to next safe day to protect Instagram account
      toast("🛡️ IG 1 Reel/Day Limit! Auto-scheduling to next safe day...");
      return updateDraftStatus(id, status, scheduledFor, true);
    }
    if (!res.ok) throw new Error(data.error || "Update failed");
    const idx = state.drafts.findIndex((d) => d.id === id);
    if (idx >= 0) state.drafts[idx] = data;
    if (data.instaTodayCount !== undefined) state.instaTodayCount = data.instaTodayCount;
    renderStats();
    renderAccountsState();
    renderPilot();
    toast(autoNextSafeDay ? `🛡️ Safe-scheduled IG Reel for ${new Date(data.scheduledFor).toLocaleDateString()}!` : `Draft marked as ${status}`);
  } catch (err) {
    toast(`⚠️ ${err.message}`);
  }
}

function renderSettingsState() {
  const setBadge = (id, isSet) => {
    const el = document.getElementById(id);
    el.textContent = isSet ? "Configured ✓" : "Optional";
    el.classList.toggle("set", Boolean(isSet));
  };
  setBadge("key-gemini-state", state.settings.hasGeminiKey);
  setBadge("key-openai-state", state.settings.hasOpenaiKey);
  setBadge("key-yt-state", state.settings.hasYoutubeKey);
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------- EVENT LISTENERS ----------
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

document.getElementById("quick-generate-btn").addEventListener("click", () => switchView("quill"));
document.getElementById("refresh-radar-btn").addEventListener("click", () => loadRadar(state.activePresetId, true));
document.getElementById("quill-preset").addEventListener("change", (e) => selectPreset(e.target.value));

document.getElementById("quill-generate-btn").addEventListener("click", async () => {
  const btn = document.getElementById("quill-generate-btn");
  btn.disabled = true;
  btn.textContent = "⏳ Quill & Chief are crafting your viral package...";
  try {
    const draft = await api("/api/generate", {
      method: "POST",
      body: JSON.stringify({
        presetId: document.getElementById("quill-preset").value,
        pageName: document.getElementById("quill-page").value,
        language: document.getElementById("quill-lang").value,
        format: document.getElementById("quill-format").value,
        topic: document.getElementById("quill-topic").value
      })
    });
    state.drafts.unshift(draft);
    renderStats();
    renderQuillDraft(draft);
    toast(`Generated "${draft.title}" (Chief Score: ${draft.chief.totalScore}/100)`);
  } catch (err) {
    toast(`Error: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ Generate Complete Viral Package";
  }
});

document.getElementById("snip-draft-select").addEventListener("change", (e) => {
  stopSnipPlayback();
  state.activeDraftId = e.target.value;
  renderSnip();
});
document.getElementById("snip-style-select").addEventListener("change", (e) => applyPhoneStyle(e.target.value));
document.querySelectorAll("#snip-ratio-toggle .pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.snipRatio = btn.dataset.ratio;
    document.querySelectorAll("#snip-ratio-toggle .pill").forEach((b) => b.classList.toggle("active", b === btn));
    document.getElementById("snip-export-ratio").value = state.snipRatio;
    applyPhoneStyle(document.getElementById("snip-style-select").value);
    const draft = state.drafts.find((d) => d.id === state.activeDraftId);
    if (draft) {
      document.getElementById("phone-niche-badge").textContent = `${draft.presetIcon} ${draft.presetName.toUpperCase()} · ${state.snipRatio}`;
    }
  });
});
document.getElementById("snip-play-btn").addEventListener("click", toggleSnipPlayback);
document.getElementById("snip-srt-btn").addEventListener("click", () => {
  if (!state.activeDraftId) return;
  window.location.href = `/api/srt/${state.activeDraftId}`;
});

document.getElementById("snip-export-btn").addEventListener("click", async () => {
  const statusEl = document.getElementById("snip-export-status");
  const inputPath = document.getElementById("snip-input-path").value.trim();
  if (!inputPath) {
    statusEl.style.color = "#f59e0b";
    statusEl.textContent = "Please enter a local video file path first (e.g., C:\\Videos\\clip.mp4).";
    return;
  }
  const ratio = document.getElementById("snip-export-ratio").value;
  const platform = document.getElementById("snip-export-platform").value;
  const fullLength = document.getElementById("snip-full-length").checked;
  statusEl.style.color = "#38bdf8";
  statusEl.textContent = `Rendering ${ratio === "16:9" ? "1920×1080 (16:9 YouTube)" : "1080×1920 (9:16 Reel)"} + -14 LUFS audio with ffmpeg...`;
  try {
    const res = await api("/api/snip/export", {
      method: "POST",
      body: JSON.stringify({
        inputPath,
        startSec: document.getElementById("snip-start-sec").value,
        durationSec: document.getElementById("snip-dur-sec").value,
        fullLength,
        aspectRatio: ratio,
        platform,
        draftId: state.activeDraftId
      })
    });
    statusEl.style.color = "#10b981";
    statusEl.textContent = `✅ Exported (${res.aspectRatio}${res.cappedForInstagram ? " · Capped under 3m for IG" : ""}) to: ${res.outputPath}`;
    const video = document.getElementById("snip-real-video");
    video.src = res.publicUrl;
    video.play().catch(() => {});
    document.getElementById("snip-video-meta").textContent = `Playing exported file: ${res.fileName}`;
    toast(`${res.aspectRatio} video rendered locally!`);
  } catch (err) {
    statusEl.style.color = "#f43f5e";
    statusEl.textContent = `❌ ${err.message}`;
  }
});

// Raw video drag-and-drop / upload
const dropzone = document.getElementById("raw-dropzone");
const fileInput = document.getElementById("raw-file-input");
dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  if (e.dataTransfer.files[0]) uploadRawVideoFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener("change", () => {
  if (fileInput.files[0]) uploadRawVideoFile(fileInput.files[0]);
});

async function uploadRawVideoFile(file) {
  toast(`Uploading ${file.name}...`);
  try {
    const res = await fetch("/api/upload-raw", {
      method: "POST",
      headers: { "X-Filename": file.name, "Content-Type": "application/octet-stream" },
      body: file
    });
    const item = await res.json();
    if (!res.ok) throw new Error(item.error || "Upload failed");
    state.rawUploads.unshift(item);
    renderRawUploads();
    document.getElementById("snip-input-path").value = item.fullPath;
    const video = document.getElementById("snip-real-video");
    video.src = item.publicUrl;
    document.getElementById("snip-video-meta").textContent = `Uploaded raw video: ${item.originalName} (${item.sizeMB} MB)`;
    toast(`Uploaded ${item.originalName} — ready to render!`);
  } catch (err) {
    toast(`Upload error: ${err.message}`);
  }
}

document.getElementById("snip-full-length").addEventListener("change", (e) => {
  document.getElementById("snip-trim-row").style.opacity = e.target.checked ? "0.55" : "1";
});

async function triggerSampleRender(aspectRatio, niche, title) {
  const meta = document.getElementById("snip-video-meta");
  const voice = state.selectedVoiceId || "hi-IN-MadhurNeural";
  const audioMood = document.getElementById("snip-audio-mood")?.value || "thriller-dark";
  meta.textContent = `Rendering zero-shake ${aspectRatio} MP4 (${voice} · ${audioMood})...`;
  try {
    const res = await api("/api/snip/generate-sample", {
      method: "POST",
      body: JSON.stringify({ aspectRatio, niche, title, voice, audioMood })
    });
    const video = document.getElementById("snip-real-video");
    video.muted = false;
    video.volume = 1.0;
    video.src = res.publicUrl;
    video.load();
    video.play().catch(() => {});
    const dl = document.getElementById("snip-download-mp4");
    if (dl) {
      dl.href = res.publicUrl;
      dl.download = res.fileName;
      dl.style.display = "inline-flex";
    }
    meta.textContent = `✅ Live Sample Rendered (${res.aspectRatio} · 48kHz Stereo · ${audioMood}): ${res.fileName}`;
    toast(`Rendered playable ${res.aspectRatio} sample with 48kHz Stereo Audio!`);
  } catch (err) {
    meta.textContent = `❌ ${err.message}`;
  }
}

// Voice Mode Tabs (AI Voices vs My/Custom Voices)
document.querySelectorAll("#voice-mode-tabs .pill").forEach((tab) => {
  tab.addEventListener("click", () => {
    state.voiceMode = tab.dataset.vmode;
    document.querySelectorAll("#voice-mode-tabs .pill").forEach((t) => t.classList.toggle("active", t === tab));
    document.getElementById("voice-panel-ai").classList.toggle("active", state.voiceMode === "ai");
    document.getElementById("voice-panel-custom").classList.toggle("active", state.voiceMode === "custom");
    if (state.voiceMode === "ai") {
      const aiVal = document.getElementById("snip-ai-voice-select")?.value;
      if (aiVal) {
        state.selectedVoiceId = aiVal;
        updateActiveVoiceSummary();
      }
    }
  });
});

document.getElementById("snip-ai-voice-select").addEventListener("change", (e) => {
  state.selectedVoiceId = e.target.value;
  const chosen = state.aiVoices.find((v) => v.id === e.target.value);
  const descEl = document.getElementById("ai-voice-desc");
  if (descEl && chosen) descEl.textContent = `${chosen.lang} · ${chosen.style}`;
  updateActiveVoiceSummary();
});

document.getElementById("ai-voice-test-btn").addEventListener("click", async () => {
  const btn = document.getElementById("ai-voice-test-btn");
  const voiceId = document.getElementById("snip-ai-voice-select").value;
  btn.disabled = true;
  btn.textContent = "⏳ Loading sample...";
  try {
    const res = await api("/api/voice/preview", {
      method: "POST",
      body: JSON.stringify({ voice: voiceId })
    });
    const audioEl = document.getElementById("ai-voice-audition");
    audioEl.src = res.publicUrl;
    audioEl.style.display = "block";
    audioEl.muted = false;
    audioEl.volume = 1.0;
    audioEl.play().catch(() => {});
    toast(`Playing ${res.name} voice sample!`);
  } catch (err) {
    toast(`Preview error: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = "▶ Test / Audition Selected AI Voice";
  }
});

document.getElementById("gen-sample-16x9").addEventListener("click", () => {
  const draft = state.drafts.find((d) => d.id === state.activeDraftId);
  triggerSampleRender("16:9", "true-crime", draft?.title || "THE LOCKED ROOM CASE FILE");
});
document.getElementById("gen-sample-9x16").addEventListener("click", () => {
  const draft = state.drafts.find((d) => d.id === state.activeDraftId);
  triggerSampleRender("9:16", "aviation", draft?.title || "35000 FT COCKPIT CRISIS");
});

// ---- MY VOICE RECORDER & UPLOADER ----
let mediaRecorder = null;
let recChunks = [];
let recInterval = null;
let recSeconds = 0;

document.getElementById("voice-upload-btn").addEventListener("click", () => {
  document.getElementById("voice-file-input").click();
});
document.getElementById("voice-file-input").addEventListener("change", (e) => {
  if (e.target.files[0]) uploadMyVoiceBlob(e.target.files[0], e.target.files[0].name);
});

document.getElementById("voice-record-btn").addEventListener("click", async () => {
  const btn = document.getElementById("voice-record-btn");
  const timerEl = document.getElementById("voice-rec-timer");

  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    clearInterval(recInterval);
    btn.textContent = "🔴 Record My Voice";
    timerEl.textContent = "Saving voice...";
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recChunks = [];
    recSeconds = 0;
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) recChunks.push(ev.data);
    };
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(recChunks, { type: "audio/webm" });
      await uploadMyVoiceBlob(blob, `gaurav-voice-${Date.now()}.webm`);
      timerEl.textContent = "Saved! Ready to render.";
    };
    mediaRecorder.start();
    btn.textContent = "⏹ Stop Recording";
    timerEl.textContent = "REC 00:00";
    recInterval = setInterval(() => {
      recSeconds++;
      const mm = String(Math.floor(recSeconds / 60)).padStart(2, "0");
      const ss = String(recSeconds % 60).padStart(2, "0");
      timerEl.textContent = `REC ${mm}:${ss}`;
    }, 1000);
  } catch (err) {
    toast(`Mic permission needed: ${err.message}`);
  }
});

async function uploadMyVoiceBlob(blob, filename) {
  try {
    const label = document.getElementById("custom-voice-label")?.value?.trim() || "";
    const res = await fetch("/api/upload-voice", {
      method: "POST",
      headers: {
        "X-Filename": filename,
        "X-Voicelabel": label,
        "Content-Type": "application/octet-stream"
      },
      body: blob
    });
    const item = await res.json();
    if (!res.ok) throw new Error(item.error || "Voice upload failed");
    state.myVoices.unshift(item);
    document.getElementById("custom-voice-label").value = "";
    renderVoiceOptions(`myvoice:${item.id}`);
    const audioEl = document.getElementById("my-voice-audio");
    audioEl.src = item.publicUrl;
    audioEl.style.display = "block";
    toast(`🎤 Saved "${item.label}" & set as active voice!`);
  } catch (err) {
    toast(`Voice upload error: ${err.message}`);
  }
}

document.getElementById("accounts-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await api("/api/accounts", {
    method: "POST",
    body: JSON.stringify({
      youtube: {
        name: document.getElementById("acc-yt-name").value,
        handle: document.getElementById("acc-yt-handle").value
      },
      instagram: {
        name: document.getElementById("acc-ig-name").value,
        handle: document.getElementById("acc-ig-handle").value
      },
      facebook: {
        name: document.getElementById("acc-fb-name").value,
        handle: document.getElementById("acc-fb-handle").value
      }
    })
  });
  state.accounts = res.accounts;
  if (res.dailyReport) state.dailyReport = res.dailyReport;
  renderAccountsState();
  renderPulse();
  toast("YouTube, Instagram & Facebook linked in Gaurav Studio!");
});

document.getElementById("pulse-metrics-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await api("/api/analytics/log", {
    method: "POST",
    body: JSON.stringify({
      youtube: {
        followers: Number(document.getElementById("m-yt-subs").value),
        views7d: Number(document.getElementById("m-yt-views").value),
        ctr: Number(document.getElementById("m-yt-ctr").value),
        avgRetention: Number(document.getElementById("m-yt-ret").value)
      },
      instagram: {
        followers: Number(document.getElementById("m-ig-fol").value),
        reach7d: Number(document.getElementById("m-ig-reach").value),
        avgReelViews: Number(document.getElementById("m-ig-views").value),
        saveRate: Number(document.getElementById("m-ig-save").value)
      },
      facebook: {
        followers: Number(document.getElementById("m-fb-fol").value),
        views3s7d: Number(document.getElementById("m-fb-3s").value),
        views1m7d: Number(document.getElementById("m-fb-1m").value),
        shares7d: Number(document.getElementById("m-fb-shares").value)
      }
    })
  });
  state.dailyReport = res.dailyReport;
  state.analyticsHistory = res.analyticsHistory;
  renderPulse();
  toast(`📊 Daily Fix Report updated! Overall Health: ${res.dailyReport.overallScore}/100`);
});

document.getElementById("pilot-filter-pills").querySelectorAll(".pill").forEach((p) => {
  p.addEventListener("click", () => {
    document.querySelectorAll("#pilot-filter-pills .pill").forEach((x) => x.classList.remove("active"));
    p.classList.add("active");
    state.pilotFilter = p.dataset.status;
    renderPilot();
  });
});

document.getElementById("custom-preset-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const created = await api("/api/presets", {
    method: "POST",
    body: JSON.stringify({
      name: document.getElementById("cp-name").value,
      icon: document.getElementById("cp-icon").value,
      accent: document.getElementById("cp-accent").value,
      tagline: document.getElementById("cp-tagline").value,
      defaultFormat: document.getElementById("cp-format").value,
      defaultLanguage: document.getElementById("cp-lang").value,
      googleNewsQuery: document.getElementById("cp-news").value,
      subreddits: document.getElementById("cp-subs").value,
      visualRules: document.getElementById("cp-visuals").value
    })
  });
  state.presets.push(created);
  e.target.reset();
  renderAll();
  selectPreset(created.id);
  toast(`Created custom preset: ${created.icon} ${created.name}!`);
});

document.getElementById("new-page-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const created = await api("/api/pages", {
    method: "POST",
    body: JSON.stringify({
      name: document.getElementById("np-name").value,
      handle: document.getElementById("np-handle").value,
      platform: document.getElementById("np-platform").value,
      presetId: document.getElementById("np-preset").value
    })
  });
  state.pages.push(created);
  e.target.reset();
  renderAll();
  toast(`Added ${created.name} to AI Brain Network!`);
});

document.getElementById("settings-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await api("/api/settings", {
    method: "POST",
    body: JSON.stringify({
      geminiApiKey: document.getElementById("set-gemini").value,
      openaiApiKey: document.getElementById("set-openai").value,
      youtubeApiKey: document.getElementById("set-yt").value
    })
  });
  state.settings = res;
  renderSettingsState();
  e.target.reset();
  toast("API keys saved locally!");
});

bootstrap();
