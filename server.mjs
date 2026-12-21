import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { DEFAULT_PRESETS, DEFAULT_PAGES } from "./presets.mjs";
import {
  runKestrelRadar,
  generateWithQuill,
  runChiefAudit,
  buildSrtFromScenes,
  checkFfmpeg,
  runLocalClipExport,
  generateSampleVideo,
  generateVoicePreview,
  buildDailyFixReport,
  AI_VOICE_CATALOG,
  AUDIO_MOOD_CATALOG
} from "./engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const EXPORTS_DIR = path.join(__dirname, "exports");
const UPLOADS_DIR = path.join(__dirname, "uploads");
const VOICES_DIR = path.join(UPLOADS_DIR, "voices");
const STORE_PATH = path.join(DATA_DIR, "store.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = process.env.PORT || 3456;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(VOICES_DIR, { recursive: true });

function loadStore() {
  if (fs.existsSync(STORE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
    } catch {
      // recreate if corrupted
    }
  }
  const initial = {
    presets: DEFAULT_PRESETS,
    pages: DEFAULT_PAGES,
    drafts: [],
    settings: {
      geminiApiKey: "",
      openaiApiKey: "",
      youtubeApiKey: "",
      defaultLanguage: "Hinglish",
      autoApproveScore: 95,
      instaDailyLimit: 1,
      instaMaxSeconds: 179
    },
    accounts: {
      youtube: { connected: false, name: "", handle: "", channelId: "" },
      instagram: { connected: false, name: "", handle: "", accountId: "" },
      facebook: { connected: false, name: "", handle: "", pageId: "" }
    },
    analytics: {
      metrics: {
        youtube: { followers: 12400, views7d: 48500, ctr: 4.2, avgRetention: 36, uploadsPerWeek: 2 },
        instagram: { followers: 8900, reach7d: 62000, avgReelViews: 7800, saveRate: 1.8, reelsPerWeek: 5 },
        facebook: { followers: 5400, views3s7d: 39000, views1m7d: 4100, shares7d: 140, postsPerWeek: 3 }
      },
      history: []
    },
    rawUploads: [],
    radarCache: {}
  };
  saveStore(initial);
  return initial;
}

function saveStore(store) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

let store = loadStore();
if (!store.accounts) {
  store.accounts = {
    youtube: { connected: false, name: "", handle: "", channelId: "" },
    instagram: { connected: false, name: "", handle: "", accountId: "" },
    facebook: { connected: false, name: "", handle: "", pageId: "" }
  };
}
if (!store.accounts.facebook) {
  store.accounts.facebook = { connected: false, name: "", handle: "", pageId: "" };
}
if (!store.analytics) {
  store.analytics = {
    metrics: {
      youtube: { followers: 12400, views7d: 48500, ctr: 4.2, avgRetention: 36, uploadsPerWeek: 2 },
      instagram: { followers: 8900, reach7d: 62000, avgReelViews: 7800, saveRate: 1.8, reelsPerWeek: 5 },
      facebook: { followers: 5400, views3s7d: 39000, views1m7d: 4100, shares7d: 140, postsPerWeek: 3 }
    },
    history: []
  };
}
if (!store.rawUploads) store.rawUploads = [];
if (!store.myVoices) store.myVoices = [];
if (!store.settings.instaDailyLimit) store.settings.instaDailyLimit = 1;
if (!store.settings.instaMaxSeconds) store.settings.instaMaxSeconds = 179;

// Seed 2 starter drafts (Aviation + True Crime) if empty so Pilot & Snip are immediately interactive
async function ensureStarterDrafts() {
  if (store.drafts.length > 0) return;
  const avPreset = store.presets.find((p) => p.id === "aviation") || store.presets[0];
  const tcPreset = store.presets.find((p) => p.id === "true-crime") || store.presets[1];
  const finPreset = store.presets.find((p) => p.id === "finance") || store.presets[2];

  const d1 = await generateWithQuill({
    topic: avPreset.sampleTopics[0],
    preset: avPreset,
    format: "YouTube Shorts",
    language: "Hinglish",
    pageName: "SkyBlackBox"
  });
  d1.status = "Scheduled";
  d1.scheduledFor = new Date(Date.now() + 3600000 * 4).toISOString();

  const d2 = await generateWithQuill({
    topic: tcPreset.sampleTopics[0],
    preset: tcPreset,
    format: "YouTube Shorts",
    language: "Hinglish",
    pageName: "CaseFile India"
  });
  d2.status = "Needs Approval";

  const d3 = await generateWithQuill({
    topic: finPreset.sampleTopics[0],
    preset: finPreset,
    format: "Instagram Reels",
    language: "Hinglish",
    pageName: "FinPulse Reels"
  });
  d3.status = "Approved";

  store.drafts = [d1, d2, d3];
  saveStore(store);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".srt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg"
};

function dayKey(iso) {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

function countInstaScheduledOnDay(dateIso, excludeDraftId = null) {
  const targetDay = dayKey(dateIso);
  return store.drafts.filter(
    (d) =>
      d.id !== excludeDraftId &&
      d.status === "Scheduled" &&
      (d.format === "Instagram Reels" || d.format === "IG Carousel") &&
      dayKey(d.scheduledFor) === targetDay
  ).length;
}

function findNextSafeInstaSlot(startIso, excludeDraftId = null) {
  const d = new Date(startIso || Date.now());
  for (let i = 0; i < 30; i++) {
    const candidate = new Date(d.getTime() + i * 86400000);
    candidate.setHours(18, 0, 0, 0);
    if (countInstaScheduledOnDay(candidate.toISOString(), excludeDraftId) < (store.settings.instaDailyLimit || 1)) {
      return candidate.toISOString();
    }
  }
  return new Date(Date.now() + 86400000).toISOString();
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5_000_000) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  try {
    // ---- API ROUTES ----
    if (pathname === "/api/bootstrap" && req.method === "GET") {
      const ffmpeg = await checkFfmpeg();
      let voiceStudioVoices = [];
      try {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 900);
        const vsRes = await fetch("http://localhost:3900/v1/audio/voices", { signal: c.signal });
        clearTimeout(t);
        if (vsRes.ok) {
          const vsData = await vsRes.json();
          voiceStudioVoices = Array.isArray(vsData) ? vsData : (vsData.voices || vsData.data || []);
        }
      } catch {
        // VoiceStudio optional
      }
      return sendJson(res, 200, {
        presets: store.presets,
        pages: store.pages,
        drafts: store.drafts,
        settings: {
          hasGeminiKey: Boolean(store.settings.geminiApiKey),
          hasOpenaiKey: Boolean(store.settings.openaiApiKey),
          hasYoutubeKey: Boolean(store.settings.youtubeApiKey),
          defaultLanguage: store.settings.defaultLanguage || "Hinglish",
          instaDailyLimit: store.settings.instaDailyLimit || 1,
          instaMaxSeconds: store.settings.instaMaxSeconds || 179
        },
        accounts: store.accounts,
        rawUploads: store.rawUploads,
        myVoices: store.myVoices,
        voiceStudioVoices,
        aiVoices: AI_VOICE_CATALOG,
        audioMoods: AUDIO_MOOD_CATALOG,
        dailyReport: buildDailyFixReport(store.analytics.metrics, store.accounts, countInstaScheduledOnDay(new Date().toISOString())),
        analyticsHistory: store.analytics.history.slice(0, 14),
        instaTodayCount: countInstaScheduledOnDay(new Date().toISOString()),
        ffmpeg
      });
    }

    if (pathname === "/api/analytics/log" && req.method === "POST") {
      const body = await readBody(req);
      if (body.youtube) store.analytics.metrics.youtube = { ...store.analytics.metrics.youtube, ...body.youtube };
      if (body.instagram) store.analytics.metrics.instagram = { ...store.analytics.metrics.instagram, ...body.instagram };
      if (body.facebook) store.analytics.metrics.facebook = { ...store.analytics.metrics.facebook, ...body.facebook };

      const report = buildDailyFixReport(store.analytics.metrics, store.accounts, countInstaScheduledOnDay(new Date().toISOString()));
      const todayKey = new Date().toISOString().slice(0, 10);
      const snap = {
        date: todayKey,
        overallScore: report.overallScore,
        ytScore: report.platforms.youtube.score,
        igScore: report.platforms.instagram.score,
        fbScore: report.platforms.facebook.score,
        ytViews7d: report.platforms.youtube.views7d,
        igReach7d: report.platforms.instagram.reach7d,
        fbViews3s7d: report.platforms.facebook.views3s7d
      };
      store.analytics.history = [snap, ...store.analytics.history.filter((h) => h.date !== todayKey)].slice(0, 30);
      saveStore(store);
      return sendJson(res, 200, { dailyReport: report, analyticsHistory: store.analytics.history.slice(0, 14) });
    }

    if (pathname === "/api/voice/preview" && req.method === "POST") {
      const body = await readBody(req);
      const preview = await generateVoicePreview({
        voice: body.voice || "hi-IN-MadhurNeural",
        outputDir: EXPORTS_DIR
      });
      return sendJson(res, 200, preview);
    }

    if (pathname.startsWith("/api/voices/") && req.method === "DELETE") {
      const id = pathname.split("/").pop();
      store.myVoices = store.myVoices.filter((v) => v.id !== id);
      saveStore(store);
      return sendJson(res, 200, { deleted: id });
    }

    if (pathname === "/api/upload-voice" && req.method === "POST") {
      const rawName = (req.headers["x-filename"] || `my-voice-${Date.now()}.webm`).toString();
      const customLabel = (req.headers["x-voicelabel"] || "").toString().trim();
      const safeName = `${Date.now()}-${rawName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const destPath = path.join(VOICES_DIR, safeName);
      await new Promise((resolve, reject) => {
        const ws = fs.createWriteStream(destPath);
        req.pipe(ws);
        ws.on("finish", resolve);
        ws.on("error", reject);
        req.on("error", reject);
      });
      const stat = fs.statSync(destPath);
      const item = {
        id: `voice-${Date.now().toString(36)}`,
        label: customLabel || rawName.replace(/\.[^.]+$/, ""),
        fileName: safeName,
        originalName: rawName,
        fullPath: destPath,
        publicUrl: `/uploads/voices/${safeName}`,
        sizeKB: Math.round(stat.size / 1024),
        uploadedAt: new Date().toISOString()
      };
      store.myVoices.unshift(item);
      store.myVoices = store.myVoices.slice(0, 15);
      saveStore(store);
      return sendJson(res, 201, item);
    }

    if (pathname === "/api/accounts" && req.method === "POST") {
      const body = await readBody(req);
      if (body.youtube) {
        store.accounts.youtube = {
          connected: Boolean(body.youtube.handle || body.youtube.name),
          name: (body.youtube.name || "").trim(),
          handle: (body.youtube.handle || "").trim(),
          channelId: (body.youtube.channelId || "").trim()
        };
      }
      if (body.instagram) {
        store.accounts.instagram = {
          connected: Boolean(body.instagram.handle || body.instagram.name),
          name: (body.instagram.name || "").trim(),
          handle: (body.instagram.handle || "").trim(),
          accountId: (body.instagram.accountId || "").trim()
        };
      }
      if (body.facebook) {
        store.accounts.facebook = {
          connected: Boolean(body.facebook.handle || body.facebook.name),
          name: (body.facebook.name || "").trim(),
          handle: (body.facebook.handle || "").trim(),
          pageId: (body.facebook.pageId || "").trim()
        };
      }
      saveStore(store);
      return sendJson(res, 200, {
        accounts: store.accounts,
        dailyReport: buildDailyFixReport(store.analytics.metrics, store.accounts, countInstaScheduledOnDay(new Date().toISOString()))
      });
    }

    if (pathname === "/api/upload-raw" && req.method === "POST") {
      const rawName = (req.headers["x-filename"] || `raw-${Date.now()}.mp4`).toString();
      const safeName = `${Date.now()}-${rawName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const destPath = path.join(UPLOADS_DIR, safeName);
      await new Promise((resolve, reject) => {
        const ws = fs.createWriteStream(destPath);
        req.pipe(ws);
        ws.on("finish", resolve);
        ws.on("error", reject);
        req.on("error", reject);
      });
      const stat = fs.statSync(destPath);
      const item = {
        id: `raw-${Date.now().toString(36)}`,
        fileName: safeName,
        originalName: rawName,
        fullPath: destPath,
        publicUrl: `/uploads/${safeName}`,
        sizeMB: Number((stat.size / (1024 * 1024)).toFixed(2)),
        uploadedAt: new Date().toISOString()
      };
      store.rawUploads.unshift(item);
      store.rawUploads = store.rawUploads.slice(0, 20);
      saveStore(store);
      return sendJson(res, 201, item);
    }

    if (pathname === "/api/snip/generate-sample" && req.method === "POST") {
      const body = await readBody(req);
      let customVoicePath = "";
      if (body.voice && String(body.voice).startsWith("myvoice:")) {
        const vid = String(body.voice).replace("myvoice:", "");
        const found = store.myVoices.find((v) => v.id === vid);
        if (found) customVoicePath = found.fullPath;
      }
      const result = await generateSampleVideo({
        aspectRatio: body.aspectRatio || "16:9",
        niche: body.niche || "true-crime",
        title: body.title || "THE LOCKED ROOM CASE FILE",
        voice: body.voice || "hi-IN-MadhurNeural",
        audioMood: body.audioMood || "thriller-dark",
        customVoicePath,
        outputDir: EXPORTS_DIR
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/radar" && req.method === "GET") {
      const presetId = urlObj.searchParams.get("presetId") || "aviation";
      const refresh = urlObj.searchParams.get("refresh") === "1";
      const preset = store.presets.find((p) => p.id === presetId) || store.presets[0];

      const cached = store.radarCache[preset.id];
      const freshEnough = cached && Date.now() - Date.parse(cached.fetchedAt) < 10 * 60 * 1000;
      if (!refresh && freshEnough) {
        return sendJson(res, 200, cached);
      }

      const data = await runKestrelRadar(preset, store.settings);
      store.radarCache[preset.id] = data;
      saveStore(store);
      return sendJson(res, 200, data);
    }

    if (pathname === "/api/generate" && req.method === "POST") {
      const body = await readBody(req);
      const preset = store.presets.find((p) => p.id === body.presetId) || store.presets[0];
      const draft = await generateWithQuill({
        topic: body.topic,
        preset,
        format: body.format || preset.defaultFormat || "YouTube Shorts",
        language: body.language || preset.defaultLanguage || "Hinglish",
        pageName: body.pageName || preset.shortName,
        settings: store.settings
      });
      store.drafts.unshift(draft);
      saveStore(store);
      return sendJson(res, 200, draft);
    }

    if (pathname.startsWith("/api/drafts/") && req.method === "PATCH") {
      const id = pathname.split("/").pop();
      const body = await readBody(req);
      const draft = store.drafts.find((d) => d.id === id);
      if (!draft) return sendJson(res, 404, { error: "Draft not found" });

      // Guardrails when scheduling an Instagram Reel
      if (body.status === "Scheduled" && (draft.format === "Instagram Reels" || draft.format === "IG Carousel")) {
        const estSec = draft.chief?.estDurationSec || 45;
        if (estSec >= 180) {
          return sendJson(res, 400, {
            error: `Instagram Reels must be strictly under 3 minutes (<180s). This draft is ~${estSec}s. Trim it or switch to YouTube Long-Form (unlimited).`
          });
        }
        let targetSlot = body.scheduledFor || new Date(Date.now() + 3600000 * 4).toISOString();
        const usedToday = countInstaScheduledOnDay(targetSlot, draft.id);
        const limit = store.settings.instaDailyLimit || 1;
        if (usedToday >= limit) {
          if (body.autoNextSafeDay) {
            targetSlot = findNextSafeInstaSlot(targetSlot, draft.id);
          } else {
            const nextSafeSlot = findNextSafeInstaSlot(targetSlot, draft.id);
            return sendJson(res, 409, {
              guardrailBlocked: true,
              nextSafeSlot,
              error: `Instagram Safety Limit Reached (${usedToday}/${limit} Reel/day)! Posting >1–3 Reels/day risks Instagram action-blocks. Auto-queue for next safe day (${new Date(nextSafeSlot).toLocaleDateString()})?`
            });
          }
        }
        body.scheduledFor = targetSlot;
      }

      if (body.status) draft.status = body.status;
      if (body.scheduledFor !== undefined) draft.scheduledFor = body.scheduledFor;
      if (body.title) draft.title = body.title;
      if (body.scenes) draft.scenes = body.scenes;
      if (body.captionStyle) draft.captionStyle = body.captionStyle;
      const preset = store.presets.find((p) => p.id === draft.presetId);
      draft.chief = runChiefAudit(draft, preset);
      saveStore(store);
      return sendJson(res, 200, { ...draft, instaTodayCount: countInstaScheduledOnDay(new Date().toISOString()) });
    }

    if (pathname.startsWith("/api/drafts/") && req.method === "DELETE") {
      const id = pathname.split("/").pop();
      store.drafts = store.drafts.filter((d) => d.id !== id);
      saveStore(store);
      return sendJson(res, 200, { deleted: id });
    }

    if (pathname === "/api/presets" && req.method === "POST") {
      const body = await readBody(req);
      const id = (body.name || "custom")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") + "-" + Date.now().toString(36).slice(-3);

      const newPreset = {
        id,
        name: body.name || "Custom Niche",
        shortName: body.shortName || body.name || "Custom",
        icon: body.icon || "🎬",
        accent: body.accent || "#38bdf8",
        accentSoft: "rgba(56, 189, 248, 0.14)",
        tagline: body.tagline || "Custom AI content preset",
        defaultLanguage: body.defaultLanguage || "Hinglish",
        defaultFormat: body.defaultFormat || "YouTube Shorts",
        captionStyle: body.captionStyle || "kinetic-yellow",
        pacing: body.pacing || "Fast high-retention cuts (1.8s avg)",
        musicMood: body.musicMood || "Modern cinematic background beat",
        visualRules: (body.visualRules || "Dynamic B-roll\nAnimated text callouts\nHigh-contrast thumbnail frame")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        hookFormulas: [
          `99% log ${body.shortName || "is topic"} ke baare mein yeh sach nahi jaante...`,
          `Agle 45 seconds mein samjho yeh kaise kaam karta hai.`
        ],
        sources: {
          googleNewsQuery: body.googleNewsQuery || body.name || "trending India",
          subreddits: (body.subreddits || "")
            .split(",")
            .map((s) => s.trim().replace(/^r\//, ""))
            .filter(Boolean),
          youtubeChannels: []
        },
        sampleTopics: [
          `${body.name}: The Untold Story Nobody Talks About`,
          `3 Secrets Behind ${body.name} Explained in 60 Seconds`
        ]
      };
      store.presets.push(newPreset);
      saveStore(store);
      return sendJson(res, 201, newPreset);
    }

    if (pathname === "/api/pages" && req.method === "POST") {
      const body = await readBody(req);
      const newPage = {
        id: `page-${Date.now().toString(36)}`,
        name: body.name || "New Channel",
        handle: body.handle || "@newchannel",
        platform: body.platform || "YouTube",
        presetId: body.presetId || store.presets[0].id,
        language: body.language || "Hinglish",
        followers: body.followers || "0",
        avgViews: "New",
        status: "Autopilot Ready",
        dailyQuota: Number(body.dailyQuota) || 1
      };
      store.pages.push(newPage);
      saveStore(store);
      return sendJson(res, 201, newPage);
    }

    if (pathname === "/api/settings" && req.method === "POST") {
      const body = await readBody(req);
      if (body.geminiApiKey !== undefined && body.geminiApiKey !== "") store.settings.geminiApiKey = body.geminiApiKey.trim();
      if (body.openaiApiKey !== undefined && body.openaiApiKey !== "") store.settings.openaiApiKey = body.openaiApiKey.trim();
      if (body.youtubeApiKey !== undefined && body.youtubeApiKey !== "") store.settings.youtubeApiKey = body.youtubeApiKey.trim();
      if (body.defaultLanguage) store.settings.defaultLanguage = body.defaultLanguage;
      saveStore(store);
      return sendJson(res, 200, {
        saved: true,
        hasGeminiKey: Boolean(store.settings.geminiApiKey),
        hasOpenaiKey: Boolean(store.settings.openaiApiKey),
        hasYoutubeKey: Boolean(store.settings.youtubeApiKey),
        defaultLanguage: store.settings.defaultLanguage
      });
    }

    if (pathname.startsWith("/api/srt/") && req.method === "GET") {
      const id = pathname.split("/").pop();
      const draft = store.drafts.find((d) => d.id === id);
      if (!draft) return sendJson(res, 404, { error: "Draft not found" });
      const srt = buildSrtFromScenes(draft.scenes);
      res.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${draft.id}.srt"`
      });
      return res.end(srt);
    }

    if (pathname === "/api/snip/export" && req.method === "POST") {
      const body = await readBody(req);
      const result = await runLocalClipExport({
        inputPath: body.inputPath,
        startSec: Number(body.startSec) || 0,
        durationSec: Number(body.durationSec) || 60,
        fullLength: Boolean(body.fullLength),
        aspectRatio: body.aspectRatio || "16:9",
        platform: body.platform || (body.aspectRatio === "16:9" ? "YouTube" : "Instagram"),
        outputDir: EXPORTS_DIR,
        draftId: body.draftId
      });
      return sendJson(res, 200, result);
    }

    // ---- SERVE UPLOADS & EXPORTS (supports video range playback) ----
    if (pathname.startsWith("/exports/") || pathname.startsWith("/uploads/")) {
      const baseDir = pathname.startsWith("/exports/") ? EXPORTS_DIR : UPLOADS_DIR;
      const rel = pathname.replace(/^\/(exports|uploads)\//, "").replace(/^(\.\.[/\\])+/, "");
      const mediaPath = path.join(baseDir, rel);
      if (fs.existsSync(mediaPath) && fs.statSync(mediaPath).isFile()) {
        const stat = fs.statSync(mediaPath);
        const ext = path.extname(mediaPath).toLowerCase();
        const contentType = MIME[ext] || "application/octet-stream";
        const range = req.headers.range;
        if (range) {
          const [s, e] = range.replace(/bytes=/, "").split("-");
          const start = parseInt(s, 10);
          const end = e ? parseInt(e, 10) : stat.size - 1;
          res.writeHead(206, {
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": end - start + 1,
            "Content-Type": contentType
          });
          return fs.createReadStream(mediaPath, { start, end }).pipe(res);
        }
        res.writeHead(200, { "Content-Length": stat.size, "Content-Type": contentType, "Accept-Ranges": "bytes" });
        return fs.createReadStream(mediaPath).pipe(res);
      }
    }

    // ---- STATIC FILES ----
    const safePath = pathname === "/" ? "/index.html" : pathname;
    const filePath = path.join(PUBLIC_DIR, path.normalize(safePath).replace(/^(\.\.[/\\])+/, ""));
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not Found");
  } catch (err) {
    console.error("Server error:", err);
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
});

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "localhost";
}

ensureStarterDrafts().then(() => {
  server.listen(PORT, "0.0.0.0", () => {
    const ip = getLanIp();
    console.log(`Gaurav Studio (PC):    http://localhost:${PORT}`);
    console.log(`Gaurav Studio (Phone): http://${ip}:${PORT}`);
  });
});
