import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";

const execFileAsync = promisify(execFile);

function decodeXml(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "User-Agent": "GauravStudio/1.0 (+local-content-radar)",
        ...(options.headers || {})
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchGoogleNews(query, presetId) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
  try {
    const xml = await fetchWithTimeout(url);
    const items = [];
    const regex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    while ((match = regex.exec(xml)) !== null && items.length < 8) {
      const block = match[1];
      const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
      const link = decodeXml((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "");
      const pubDate = decodeXml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "");
      const source = decodeXml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || "Google News");
      if (title) {
        const ageHours = pubDate ? Math.max(1, Math.round((Date.now() - Date.parse(pubDate)) / 3600000)) : 6;
        const outlierScore = Math.min(99, Math.max(68, Math.round(96 - ageHours * 0.9 + (title.length % 9))));
        items.push({
          id: `news-${presetId}-${items.length}-${Date.now()}`,
          source: "News",
          sourceDetail: source,
          presetId,
          title: title.replace(/\s*-\s*[^-]+$/, ""),
          url: link,
          publishedAt: pubDate || new Date().toISOString(),
          ageHours,
          outlierScore,
          metricLabel: `${outlierScore}/100 Trend Velocity`,
          live: true
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

export async function fetchRedditHot(subreddits = [], presetId) {
  const results = [];
  for (const sub of subreddits.slice(0, 2)) {
    try {
      const text = await fetchWithTimeout(`https://www.reddit.com/r/${encodeURIComponent(sub)}/hot.json?limit=6`);
      const json = JSON.parse(text);
      const children = json?.data?.children || [];
      for (const child of children) {
        const d = child.data;
        if (!d || d.stickied || !d.title) continue;
        const ageHours = Math.max(1, Math.round((Date.now() / 1000 - d.created_utc) / 3600));
        const engagement = (d.ups || 0) + (d.num_comments || 0) * 3;
        const outlierScore = Math.min(99, Math.max(64, Math.round(62 + Math.log10(Math.max(10, engagement)) * 10)));
        results.push({
          id: `reddit-${d.id}`,
          source: "Reddit",
          sourceDetail: `r/${sub}`,
          presetId,
          title: d.title,
          url: `https://reddit.com${d.permalink}`,
          publishedAt: new Date(d.created_utc * 1000).toISOString(),
          ageHours,
          outlierScore,
          metricLabel: `${d.ups?.toLocaleString() || 0} upvotes · ${d.num_comments || 0} comments`,
          live: true
        });
      }
    } catch {
      // gracefully skip if blocked or offline
    }
  }
  return results.slice(0, 6);
}

export async function fetchYouTubeRss(channels = [], presetId, ytApiKey = "") {
  const results = [];
  for (const ch of channels.slice(0, 2)) {
    try {
      const xml = await fetchWithTimeout(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(ch.id)}`);
      const regex = /<entry>([\s\S]*?)<\/entry>/g;
      let match;
      let count = 0;
      while ((match = regex.exec(xml)) !== null && count < 4) {
        const block = match[1];
        const videoId = decodeXml((block.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/) || [])[1] || "");
        const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
        const published = decodeXml((block.match(/<published>([\s\S]*?)<\/published>/) || [])[1] || "");
        const viewsMatch = block.match(/views="(\d+)"/);
        const views = viewsMatch ? Number(viewsMatch[1]) : 0;
        if (title && videoId) {
          const ageHours = published ? Math.max(1, Math.round((Date.now() - Date.parse(published)) / 3600000)) : 24;
          const vph = views ? Math.round(views / ageHours) : 0;
          const outlierScore = Math.min(99, Math.max(70, Math.round(70 + Math.log10(Math.max(10, vph || 120)) * 8)));
          results.push({
            id: `yt-${videoId}`,
            source: "YouTube",
            sourceDetail: ch.name,
            presetId,
            title,
            url: `https://www.youtube.com/watch?v=${videoId}`,
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            publishedAt: published || new Date().toISOString(),
            ageHours,
            views,
            vph,
            outlierScore,
            metricLabel: views ? `${formatCompact(views)} views · ${formatCompact(vph)} VPH` : `${ch.name} · Recent Upload`,
            live: true
          });
          count++;
        }
      }
    } catch {
      // skip gracefully
    }
  }

  // Optional YouTube Data API v3 search enrichment if user added key
  if (ytApiKey && results.length < 4) {
    try {
      const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=viewCount&maxResults=4&q=${encodeURIComponent(presetId)}&key=${encodeURIComponent(ytApiKey)}`;
      const text = await fetchWithTimeout(apiUrl);
      const data = JSON.parse(text);
      for (const item of data.items || []) {
        const videoId = item?.id?.videoId;
        if (!videoId) continue;
        results.push({
          id: `ytapi-${videoId}`,
          source: "YouTube",
          sourceDetail: item.snippet.channelTitle || "YouTube API",
          presetId,
          title: decodeXml(item.snippet.title),
          url: `https://www.youtube.com/watch?v=${videoId}`,
          thumbnail: item.snippet.thumbnails?.high?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          publishedAt: item.snippet.publishedAt,
          ageHours: 12,
          outlierScore: 91,
          metricLabel: "YouTube API · High View Velocity",
          live: true
        });
      }
    } catch {
      // ignore
    }
  }

  return results;
}

export async function runKestrelRadar(preset, settings = {}) {
  const [news, reddit, yt] = await Promise.all([
    fetchGoogleNews(preset.sources?.googleNewsQuery || preset.name, preset.id),
    fetchRedditHot(preset.sources?.subreddits || [], preset.id),
    fetchYouTubeRss(preset.sources?.youtubeChannels || [], preset.id, settings.youtubeApiKey || "")
  ]);

  let combined = [...yt, ...news, ...reddit];

  // Ensure curated fallback topics appear if network is restricted
  if (combined.length === 0) {
    combined = (preset.sampleTopics || []).map((topic, idx) => ({
      id: `curated-${preset.id}-${idx}`,
      source: idx % 2 === 0 ? "YouTube" : "News",
      sourceDetail: `${preset.shortName} Radar`,
      presetId: preset.id,
      title: topic,
      url: "#",
      publishedAt: new Date(Date.now() - (idx + 1) * 3600000 * 3).toISOString(),
      ageHours: (idx + 1) * 3,
      outlierScore: 94 - idx * 4,
      metricLabel: `${(142 - idx * 21)}K est. demand · Viral Format`,
      live: false
    }));
  }

  combined.sort((a, b) => b.outlierScore - a.outlierScore);
  return {
    items: combined,
    counts: {
      YouTube: combined.filter((i) => i.source === "YouTube").length,
      News: combined.filter((i) => i.source === "News").length,
      Reddit: combined.filter((i) => i.source === "Reddit").length,
      Total: combined.length
    },
    fetchedAt: new Date().toISOString()
  };
}

function formatCompact(n) {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// ---------- QUILL (AI WRITER) ----------
export async function generateWithQuill({ topic, preset, format, language, pageName, settings = {} }) {
  const cleanTopic = (topic || preset.sampleTopics?.[0] || preset.name).trim();

  // 1) Try Gemini API if configured
  if (settings.geminiApiKey) {
    try {
      const prompt = buildLlmPrompt({ topic: cleanTopic, preset, format, language, pageName });
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(settings.geminiApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.8 }
          })
        }
      );
      if (res.ok) {
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw);
          return finalizePackage(parsed, { topic: cleanTopic, preset, format, language, pageName, engine: "Gemini 2.5 Flash" });
        }
      }
    } catch {
      // fall through to built-in studio generator
    }
  }

  // 2) Try OpenAI API if configured
  if (settings.openaiApiKey) {
    try {
      const prompt = buildLlmPrompt({ topic: cleanTopic, preset, format, language, pageName });
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.openaiApiKey}`
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "You are Quill, a viral YouTube & Instagram scriptwriter. Return valid JSON only." },
            { role: "user", content: prompt }
          ]
        })
      });
      if (res.ok) {
        const data = await res.json();
        const raw = data?.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw);
          return finalizePackage(parsed, { topic: cleanTopic, preset, format, language, pageName, engine: "OpenAI GPT-4o-mini" });
        }
      }
    } catch {
      // fall through
    }
  }

  // 3) High-Craft Built-in Studio Generator (Works immediately with zero API keys!)
  const builtIn = buildSmartPresetDraft({ topic: cleanTopic, preset, format, language, pageName });
  return finalizePackage(builtIn, { topic: cleanTopic, preset, format, language, pageName, engine: "Gaurav Studio Preset Engine" });
}

function buildLlmPrompt({ topic, preset, format, language, pageName }) {
  return `Create a viral ${format} content package in ${language} for the channel "${pageName || preset.name}" in the "${preset.name}" niche.
Topic: "${topic}"
Pacing: ${preset.pacing}
Music Mood: ${preset.musicMood}
Visual Style: ${(preset.visualRules || []).join("; ")}

Return ONLY valid JSON with this exact shape:
{
  "title": "High-CTR title under 58 chars",
  "thumbnailText": "2-4 punchy words",
  "hooks": [
    { "style": "Curiosity Gap", "line": "...", "score": 95 },
    { "style": "Shock Stat / Moment", "line": "...", "score": 92 },
    { "style": "Pattern Interrupt", "line": "...", "score": 90 }
  ],
  "scenes": [
    { "time": "0:00-0:04", "beat": "HOOK", "spoken": "...", "visual": "...", "sfx": "...", "caption": "SHORT PUNCHY CAPTION" }
  ],
  "carouselSlides": [
    { "slide": 1, "headline": "...", "body": "..." }
  ],
  "captionPost": "Engaging post caption with CTA",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5", "tag6"]
}
Generate 6 to 7 tightly paced scenes covering 0:00 to 0:48.`;
}

function buildSmartPresetDraft({ topic, preset, format, language, pageName }) {
  const isHinglish = language === "Hinglish" || language === "Hindi";
  const isLongForm = format === "YouTube Long-Form";
  const visuals = preset.visualRules || [
    "High-contrast B-roll with smooth 115% push-in",
    "Animated timeline graphic with glowing key metric",
    "Split-screen comparison with bold callout badge",
    "Clean end-card summary for high saves"
  ];

  const shortTitle = topic.length > 54 ? `${topic.slice(0, 51).trim()}...` : topic;

  const hooksByNiche = {
    aviation: isHinglish
      ? [
          { style: "Cockpit Tension", line: `35,000 feet par "${shortTitle}" ke waqt jo hua, woh har passenger ko pata hona chahiye.`, score: 96 },
          { style: "ATC Countdown", line: `Sirf 60 seconds mein samjho: "${shortTitle}" mein asli galti kahan hui thi?`, score: 93 },
          { style: "Engineering Twist", line: `Aapko lagta hai plane autopilot par safe hai? "${shortTitle}" ne poora aviation rule badal diya.`, score: 91 }
        ]
      : [
          { style: "Cockpit Tension", line: `At 35,000 feet, one warning alarm changed everything in "${shortTitle}".`, score: 96 },
          { style: "ATC Countdown", line: `In less than 60 seconds, here is what the black box revealed about "${shortTitle}".`, score: 93 },
          { style: "Engineering Twist", line: `Most passengers never realize how "${shortTitle}" rewrote modern flight safety.`, score: 91 }
        ],
    "true-crime": isHinglish
      ? [
          { style: "CCTV Twist", line: `Sabko laga yeh case band ho chuka hai — phir "${shortTitle}" mein ek chhota sa clue mila.`, score: 96 },
          { style: "Forensic Shock", line: `Raat ke andhere mein jo hua, uska sach "${shortTitle}" ki forensic file mein chhupa tha.`, score: 94 },
          { style: "Timeline Hook", line: `Ek aakhiri phone call aur poora case palat gaya — yeh hai "${shortTitle}" ki asli kahani.`, score: 91 }
        ]
      : [
          { style: "CCTV Twist", line: `Everyone thought it was an open-and-shut case — until one detail in "${shortTitle}" broke it wide open.`, score: 96 },
          { style: "Forensic Shock", line: `One overlooked forensic clue completely reversed the timeline of "${shortTitle}".`, score: 94 },
          { style: "Timeline Hook", line: `Three minutes on a security camera exposed the truth behind "${shortTitle}".`, score: 91 }
        ]
  };

  const defaultHooks = isHinglish
    ? [
        { style: "Curiosity Gap", line: `99% log "${shortTitle}" ke peeche ka asli reason bilkul galat samajhte hain.`, score: 95 },
        { style: "Pattern Interrupt", line: `Ruko — "${shortTitle}" ko dekho, yeh ek pattern sab kuch badal raha hai.`, score: 92 },
        { style: "Fast Value", line: `Agle 45 seconds mein "${shortTitle}" ka poora breakdown, bina kisi fluff ke.`, score: 90 }
      ]
    : [
        { style: "Curiosity Gap", line: `99% of people completely miss the real story behind "${shortTitle}".`, score: 95 },
        { style: "Pattern Interrupt", line: `Stop scrolling — "${shortTitle}" reveals a hidden shift happening right now.`, score: 92 },
        { style: "Fast Value", line: `In the next 45 seconds, here is the exact breakdown of "${shortTitle}".`, score: 90 }
      ];

  const hooks = hooksByNiche[preset.id] || defaultHooks;

  // 16:9 YouTube Long-Form Documentary Structure (8-12 min)
  if (isLongForm) {
    const isCrime = preset.id === "true-crime";
    const longScenes = isHinglish
      ? [
          {
            time: "0:00-0:45",
            beat: "COLD OPEN (16:9)",
            spoken: `${hooks[0].line} Aaj ke is full documentary breakdown mein hum "${shortTitle}" ki har ek timeline, evidence aur hidden angle ko step-by-step kholenge — bina kisi rumor ke.`,
            visual: `16:9 Widescreen: ${visuals[0]} + slow dark vignette zoom + case title card`,
            sfx: "Deep atmospheric drone + distant siren / radar pulse + bass hit",
            caption: isCrime ? "CASE FILE OPENED · 16:9 DOCUMENTARY" : `${preset.shortName.toUpperCase()} · FULL BREAKDOWN`
          },
          {
            time: "0:45-2:30",
            beat: "ACT 1 · THE SETTING",
            spoken: `Kahani shuru hoti hai ek bilkul normal din se. Kisi ko andaaza nahi tha ki "${shortTitle}" ke peeche ek aisa silsila shuru ho chuka hai jo sabki zindagi badal dega. Pehle samajhte hain background aur main characters ko.`,
            visual: `16:9 Split-Screen: Location map zoom (left) + Timeline dates & key profiles (right)`,
            sfx: "Soft ambient tension bed + paper shuffle + map pin click",
            caption: "ACT 1: SHURUAT AUR BACKGROUND"
          },
          {
            time: "2:30-4:45",
            beat: "ACT 2 · FIRST RED FLAGS",
            spoken: `Jab pehli baar investigation shuru hui, toh sab kuch simple lag raha tha. Lekin ${isCrime ? "forensic report aur call records" : "technical data aur logs"} mein do aisi baatein thi jo aapas mein match nahi kar rahi thi.`,
            visual: `16:9 Widescreen: ${visuals[1] || visuals[0]} + animated red-string highlight across evidence`,
            sfx: "Clock tick pulse + highlighter sweep SFX + subtle riser",
            caption: "ACT 2: DO CLUES JO MATCH NAHI HUE"
          },
          {
            time: "4:45-7:15",
            beat: "ACT 3 · THE BIG TWIST",
            spoken: `Yahin par poori kahani 180 degree ghoom jaati hai. Ek aisa saboot saamne aaya jise shuruat mein kisi ne serious nahi liya tha — aur us ek detail ne poora "${shortTitle}" case crack kar diya.`,
            visual: `16:9 Widescreen: ${visuals[2] || visuals[0]} + dramatic 125% push-in on key evidence`,
            sfx: "0.6s complete silence drop -> cinematic sub-boom",
            caption: "ACT 3: WOH EK DETAIL JISNE SAB BADAL DIYA"
          },
          {
            time: "7:15-9:20",
            beat: "ACT 4 · TRUTH & AFTERMATH",
            spoken: `Sach saamne aane ke baad jo hua usne poore system par sawaal khade kar diye. Aaj bhi experts "${shortTitle}" ko ek warning ki tarah dekhte hain taaki aisi galti dobara na ho.`,
            visual: `16:9 Widescreen: ${visuals[3] || visuals[1]} + newspaper/dossier montage`,
            sfx: "Emotional dark piano + low cello sustain",
            caption: "ACT 4: ASLI SACH AUR AFTERMATH"
          },
          {
            time: "9:20-10:15",
            beat: "OUTRO & NEXT CASE",
            spoken: `Aapko kya lagta hai — kya yeh roka ja sakta tha? Comment mein apna theory likho. Aur agar aapko yeh 16:9 breakdown pasand aaya, toh screen par dikh rahi agli video abhi dekho!`,
            visual: "16:9 End-Screen layout with two clickable video cards + subtle animated background",
            sfx: "Clean resolve chord + fade out",
            caption: "NEXT CASE ON SCREEN · SUBSCRIBE"
          }
        ]
      : [
          {
            time: "0:00-0:45",
            beat: "COLD OPEN (16:9)",
            spoken: `${hooks[0].line} In this full 16:9 documentary breakdown, we reconstruct every verified minute of "${shortTitle}"—and the single clue that changed everything.`,
            visual: `16:9 Widescreen: ${visuals[0]} + cinematic letterbox + dossier title reveal`,
            sfx: "Low atmospheric drone + tension riser + sub-bass hit",
            caption: isCrime ? "CASE FILE OPENED · 16:9 DOCUMENTARY" : `${preset.shortName.toUpperCase()} · FULL BREAKDOWN`
          },
          {
            time: "0:45-2:30",
            beat: "ACT 1 · THE SETTING",
            spoken: `It started like any ordinary evening. To understand how "${shortTitle}" unfolded, we first have to look at the exact timeline and the key people involved.`,
            visual: `16:9 Split-Screen: Regional map zoom (left) + Key timeline markers (right)`,
            sfx: "Ambient documentary underscore + map ping",
            caption: "ACT 1: BEFORE EVERYTHING CHANGED"
          },
          {
            time: "2:30-4:45",
            beat: "ACT 2 · FIRST RED FLAGS",
            spoken: `Initial reports pointed to an obvious explanation. Yet when investigators cross-checked the records, two critical timestamps refused to line up.`,
            visual: `16:9 Widescreen: ${visuals[1] || visuals[0]} + glowing timeline comparison`,
            sfx: "Subtle pulse + document scan SFX",
            caption: "ACT 2: THE CONTRADICTING EVIDENCE"
          },
          {
            time: "4:45-7:15",
            beat: "ACT 3 · THE BREAKTHROUGH",
            spoken: `Then came the turning point. One overlooked piece of evidence—ignored for weeks—suddenly exposed the real sequence behind "${shortTitle}".`,
            visual: `16:9 Widescreen: ${visuals[2] || visuals[0]} + slow 125% dramatic push-in`,
            sfx: "0.6s silence drop -> cinematic impact",
            caption: "ACT 3: THE OVERLOOKED CLUE"
          },
          {
            time: "7:15-9:20",
            beat: "ACT 4 · AFTERMATH",
            spoken: `Once the full truth came out, the fallout reshaped how authorities handle cases like this. The lessons from "${shortTitle}" still echo today.`,
            visual: `16:9 Widescreen: ${visuals[3] || visuals[1]} + archival headline montage`,
            sfx: "Minimal piano + warm string resolve",
            caption: "ACT 4: THE FALLOUT & LESSONS"
          },
          {
            time: "9:20-10:15",
            beat: "OUTRO & BINGE BRIDGE",
            spoken: `What detail surprised you most? Let me know in the comments—and click the video on screen right now to watch the next case file.`,
            visual: "16:9 YouTube End-Screen with 2 video boxes + subscribe badge",
            sfx: "Clean fade out",
            caption: "WATCH NEXT CASE ON SCREEN"
          }
        ];

    const chaptersBlock = longScenes.map((s) => `${s.time.split("-")[0]} ${s.beat}`).join("\n");
    const thumbnailLayout = isCrime
      ? "16:9 Thumbnail: Left 55% dark moody suspect/location silhouette with red rim-light | Right 45% bold 2-line text ('CASE REOPENED' in white + yellow) + subtle CCTV timestamp."
      : `16:9 Thumbnail: Left 55% high-contrast ${preset.shortName} focal visual | Right 45% 2-3 bold words with clean dark gradient behind text.`;

    return {
      title: shortTitle,
      aspectRatio: "16:9",
      thumbnailText: isCrime ? "CASE REOPENED" : preset.id === "aviation" ? "35,000 FT CRISIS" : "THE FULL TRUTH",
      thumbnailLayout,
      chaptersBlock,
      hooks,
      scenes: longScenes,
      carouselSlides: longScenes.map((s, idx) => ({
        slide: idx + 1,
        headline: s.beat,
        body: s.spoken
      })),
      captionPost: `${hooks[0].line}\n\nChapters:\n${chaptersBlock}\n\n#${preset.shortName.replace(/[^a-zA-Z0-9]/g, "")} #YouTubeDocumentary #Explained`,
      tags: [preset.shortName.toLowerCase().replace(/\s+/g, ""), "documentary", "fullstory", "casestudy", language.toLowerCase(), "youtube16x9"]
    };
  }

  const scenes = isHinglish
    ? [
        {
          time: "0:00-0:05",
          beat: "HOOK",
          spoken: hooks[0].line,
          visual: visuals[0],
          sfx: "Deep sub-bass hit + crisp riser",
          caption: "YEH SACH 99% LOG NAHI JAANTE"
        },
        {
          time: "0:05-0:13",
          beat: "CONTEXT",
          spoken: `Shuruat bilkul normal lag rahi thi. "${shortTitle}" mein pehla signal itna chhota tha ki kisi ne dhyan hi nahi diya.`,
          visual: visuals[1] || visuals[0],
          sfx: "Subtle clock tick + ambient bed",
          caption: "PEHLA SIGNAL KISI NE NAHI DEKHA"
        },
        {
          time: "0:13-0:23",
          beat: "ESCALATION",
          spoken: `Phir aata hai turning point. Jaise hi data aur timeline ko saath rakha gaya, ek shocking pattern saamne aaya.`,
          visual: visuals[2] || visuals[0],
          sfx: "Whoosh transition + tension pulse",
          caption: "TURNING POINT: DATA NE KYA DIKHAYA?"
        },
        {
          time: "0:23-0:34",
          beat: "REVEAL",
          spoken: `Asli wajah woh nahi thi jo headlines mein dikhayi gayi. Ground reality mein ek hidden factor poora game control kar raha tha.`,
          visual: visuals[3] || visuals[1],
          sfx: "Silence drop (0.4s) -> impact boom",
          caption: "ASLI WAJAH HEADLINES SE ALAG THI"
        },
        {
          time: "0:34-0:44",
          beat: "TAKEAWAY",
          spoken: `Isi wajah se aaj experts "${shortTitle}" ko ek textbook example maante hain — aur isse humein ek bada lesson milta hai.`,
          visual: "Clean 3-bullet animated summary card with brand watermark",
          sfx: "Clean chime + rising synth",
          caption: "IS CASE SE BADA LESSON"
        },
        {
          time: "0:44-0:50",
          beat: "LOOP CTA",
          spoken: `Aapka is par kya opinion hai? Comment mein batao aur aise real breakdowns ke liye ${pageName || preset.shortName} ko follow karo.`,
          visual: "Fast zoom-out + subscribe / follow badge pop",
          sfx: "Crisp pop + seamless loop tail",
          caption: "COMMENT YOUR TAKE · FOLLOW NOW"
        }
      ]
    : [
        {
          time: "0:00-0:05",
          beat: "HOOK",
          spoken: hooks[0].line,
          visual: visuals[0],
          sfx: "Sub-bass impact + tension riser",
          caption: "THE DETAIL NOBODY NOTICED"
        },
        {
          time: "0:05-0:13",
          beat: "SETUP",
          spoken: `At first, everything looked completely routine. In "${shortTitle}", the earliest warning sign was almost invisible.`,
          visual: visuals[1] || visuals[0],
          sfx: "Subtle pulse + ambient underscore",
          caption: "IT STARTED COMPLETELY ROUTINE"
        },
        {
          time: "0:13-0:23",
          beat: "ESCALATION",
          spoken: `Then came the critical twist. When you line up the exact timeline, a hidden chain reaction suddenly becomes clear.`,
          visual: visuals[2] || visuals[0],
          sfx: "Whip whoosh + rising synth",
          caption: "THE HIDDEN CHAIN REACTION"
        },
        {
          time: "0:23-0:35",
          beat: "REVEAL",
          spoken: `The real cause was not what the first headlines claimed. One overlooked decision changed the entire outcome.`,
          visual: visuals[3] || visuals[1],
          sfx: "0.4s silence drop -> cinematic hit",
          caption: "ONE DECISION CHANGED EVERYTHING"
        },
        {
          time: "0:35-0:44",
          beat: "IMPACT",
          spoken: `That single event forced the entire industry to rewrite the playbook—and you still feel its impact today.`,
          visual: "Clean 3-point visual summary card",
          sfx: "Crisp resolve chord",
          caption: "HOW IT REWROTE THE PLAYBOOK"
        },
        {
          time: "0:44-0:50",
          beat: "LOOP CTA",
          spoken: `What would you have done in that moment? Drop your take below and follow ${pageName || preset.shortName} for part 2.`,
          visual: "Quick punch-in + follow prompt",
          sfx: "Pop SFX + loop cut",
          caption: "DROP YOUR TAKE · FOLLOW FOR PART 2"
        }
      ];

  const carouselSlides = [
    { slide: 1, headline: shortTitle.toUpperCase(), body: "Swipe to see the 5-step breakdown most people missed →" },
    { slide: 2, headline: "01 · THE SETUP", body: scenes[1].spoken },
    { slide: 3, headline: "02 · THE TURNING POINT", body: scenes[2].spoken },
    { slide: 4, headline: "03 · THE HIDDEN FACTOR", body: scenes[3].spoken },
    { slide: 5, headline: "04 · THE BIG LESSON", body: scenes[4].spoken },
    { slide: 6, headline: "SAVE THIS BREAKDOWN", body: `Follow ${pageName || preset.shortName} for daily ${preset.shortName} stories.` }
  ];

  const baseTags = [
    preset.shortName.toLowerCase().replace(/\s+/g, ""),
    format.toLowerCase().replace(/\s+/g, ""),
    "explained",
    "casestudy",
    language.toLowerCase(),
    "viralreels",
    "youtubeshorts"
  ];

  return {
    title: shortTitle,
    thumbnailText: preset.id === "aviation" ? "35,000 FT CRISIS" : preset.id === "true-crime" ? "CASE REOPENED" : "THE HIDDEN TRUTH",
    hooks,
    scenes,
    carouselSlides,
    captionPost: `${hooks[0].line}\n\nWatch till the end for the real twist.\n\n#${preset.shortName.replace(/[^a-zA-Z0-9]/g, "")} #Shorts #Reels #Explained`,
    tags: baseTags
  };
}

// ---------- CHIEF (QUALITY CHECKER) ----------
export function runChiefAudit(draft, preset) {
  const checks = [];
  const titleLen = (draft.title || "").length;
  checks.push({
    name: "Title CTR & Mobile Fit",
    pass: titleLen >= 18 && titleLen <= 62,
    score: titleLen >= 18 && titleLen <= 62 ? 20 : 13,
    note: titleLen <= 62 ? `Clean length (${titleLen} chars) — won't truncate on mobile.` : `Too long (${titleLen} chars) — trim under 60 chars.`
  });

  const hookText = draft.hooks?.[0]?.line || draft.scenes?.[0]?.spoken || "";
  const hookWords = hookText.split(/\s+/).filter(Boolean).length;
  checks.push({
    name: "3-Second Hook Punch",
    pass: hookWords >= 7 && hookWords <= 28,
    score: hookWords >= 7 && hookWords <= 28 ? 20 : 14,
    note: `${hookWords} words in opening hook — tight curiosity gap.`
  });

  const allWords = (draft.scenes || []).map((s) => s.spoken).join(" ").split(/\s+/).filter(Boolean).length;
  const isLong = draft.aspectRatio === "16:9" || draft.format === "YouTube Long-Form";
  const estSec = isLong ? Math.max(480, Math.round(allWords * 2.8)) : Math.round(allWords / 2.6);
  checks.push({
    name: isLong ? "16:9 Documentary Act Structure" : "Retention Pacing & Duration",
    pass: isLong ? (draft.scenes?.length || 0) >= 5 : estSec >= 30 && estSec <= 68,
    score: isLong ? ((draft.scenes?.length || 0) >= 5 ? 20 : 14) : (estSec >= 30 && estSec <= 68 ? 20 : 15),
    note: isLong
      ? `Full 16:9 structure (${draft.scenes?.length || 0} acts/chapters · ~${Math.round(estSec / 60)} min target runtime).`
      : `~${allWords} words (~${estSec}s spoken) across ${draft.scenes?.length || 0} visual beats.`
  });

  const hasVisuals = (draft.scenes || []).every((s) => s.visual && s.sfx);
  checks.push({
    name: "Visual & SFX Density",
    pass: hasVisuals,
    score: hasVisuals ? 20 : 12,
    note: hasVisuals ? `Every scene has dedicated ${preset?.shortName || "niche"} B-roll + SFX cue.` : "Add missing visual/SFX cues."
  });

  const hasCta = Boolean(draft.captionPost && (draft.tags || []).length >= 4);
  checks.push({
    name: "SEO & Engagement Loop",
    pass: hasCta,
    score: hasCta ? 20 : 12,
    note: `${(draft.tags || []).length} targeted tags + comment-trigger CTA ready.`
  });

  const totalScore = checks.reduce((sum, c) => sum + c.score, 0);
  return {
    totalScore,
    verdict: totalScore >= 90 ? "READY TO PUBLISH" : totalScore >= 75 ? "GOOD — MINOR POLISH" : "NEEDS REVISION",
    estDurationSec: estSec,
    wordCount: allWords,
    checks
  };
}

function finalizePackage(raw, meta) {
  const chief = runChiefAudit(raw, meta.preset);
  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    topic: meta.topic,
    presetId: meta.preset.id,
    presetName: meta.preset.name,
    presetIcon: meta.preset.icon,
    presetAccent: meta.preset.accent,
    captionStyle: meta.preset.captionStyle || "kinetic-yellow",
    format: meta.format,
    language: meta.language,
    pageName: meta.pageName || meta.preset.shortName,
    engine: meta.engine,
    status: "Needs Approval",
    scheduledFor: null,
    createdAt: new Date().toISOString(),
    ...raw,
    chief
  };
}

// ---------- SNIP (SRT + LOCAL FFMPEG) ----------
export function buildSrtFromScenes(scenes = []) {
  const pad = (n, len = 2) => String(Math.floor(n)).padStart(len, "0");
  const toSrtTime = (sec) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  };

  let lines = [];
  let idx = 1;
  let cursor = 0;
  for (const scene of scenes) {
    const words = (scene.spoken || "").split(/\s+/).filter(Boolean);
    const dur = Math.max(4, Math.round(words.length / 2.6));
    const chunkCount = Math.max(1, Math.ceil(words.length / 6));
    const chunkDur = dur / chunkCount;
    for (let i = 0; i < chunkCount; i++) {
      const chunk = words.slice(i * 6, (i + 1) * 6).join(" ");
      if (!chunk) continue;
      lines.push(`${idx}\n${toSrtTime(cursor)} --> ${toSrtTime(cursor + chunkDur)}\n${chunk}\n`);
      cursor += chunkDur;
      idx++;
    }
  }
  return lines.join("\n");
}

export async function checkFfmpeg() {
  try {
    const { stdout } = await execFileAsync("ffmpeg", ["-version"]);
    const firstLine = (stdout || "").split("\n")[0]?.trim() || "ffmpeg available";
    return { installed: true, version: firstLine };
  } catch {
    return { installed: false, version: null };
  }
}

export async function runLocalClipExport({
  inputPath,
  startSec = 0,
  durationSec = 60,
  fullLength = false,
  aspectRatio = "16:9",
  platform = "YouTube",
  outputDir,
  draftId
}) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    throw new Error("Local video file not found. Upload a raw video or provide a valid path.");
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const is16x9 = aspectRatio === "16:9";
  const isInstagram = platform === "Instagram" || (!is16x9 && platform !== "YouTube");

  // Guardrail: Instagram Reels strictly under 3 minutes (max 175s to be safe), YouTube Long-Form unlimited
  let effectiveDuration = fullLength ? null : Number(durationSec) || 60;
  if (isInstagram) {
    if (effectiveDuration === null || effectiveDuration > 175) {
      effectiveDuration = 175;
    }
  }

  const outName = `gaurav-studio-${draftId || Date.now()}-${is16x9 ? "16x9-youtube" : "9x16-reel"}.mp4`;
  const outputPath = path.join(outputDir, outName);

  const vf = is16x9
    ? "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black,setsar=1"
    : "crop=ih*9/16:ih,scale=1080:1920,setsar=1";

  const args = ["-y"];
  if (Number(startSec) > 0) {
    args.push("-ss", String(startSec));
  }
  if (effectiveDuration !== null) {
    args.push("-t", String(effectiveDuration));
  }
  args.push(
    "-i", inputPath,
    "-vf", vf,
    "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
    "-c:v", "libx264",
    "-preset", "fast",
    "-crf", "20",
    "-c:a", "aac",
    "-ar", "48000",
    "-ac", "2",
    "-b:a", "192k",
    "-movflags", "+faststart",
    outputPath
  );

  await execFileAsync("ffmpeg", args, { timeout: 600000 });
  return {
    outputPath,
    publicUrl: `/exports/${outName}`,
    fileName: outName,
    aspectRatio,
    cappedForInstagram: isInstagram && (fullLength || Number(durationSec) > 175)
  };
}

export const AI_VOICE_CATALOG = [
  { id: "hi-IN-MadhurNeural", name: "Madhur", lang: "Hindi", style: "Deep Male · True Crime & Documentary", sample: "रात के दो बजकर चौदह मिनट, और पूरा केस पलट गया।" },
  { id: "hi-IN-SwaraNeural", name: "Swara", lang: "Hindi", style: "Clear Female · Mystery & Storytelling", sample: "एक छोटे से सुराग ने नौ साल पुराना राज़ खोल दिया।" },
  { id: "en-IN-PrabhatNeural", name: "Prabhat", lang: "Indian English", style: "Deep Male · Aviation & Tech Breakdown", sample: "At thirty five thousand feet, every screen inside the cockpit went dark." },
  { id: "en-IN-NeerjaNeural", name: "Neerja", lang: "Indian English", style: "Crisp Female · Finance & Case Study", sample: "One overlooked financial clue changed the entire company overnight." },
  { id: "en-US-AndrewMultilingualNeural", name: "Andrew", lang: "Hindi + English", style: "Warm Multilingual · Modern Narrator", sample: "Every detail in this case file tells a completely different story." },
  { id: "en-US-ChristopherNeural", name: "Christopher", lang: "US English", style: "Netflix Deep Male · Dark Documentary", sample: "Nobody heard a sound that night, until the security tape was recovered." },
  { id: "en-GB-RyanNeural", name: "Ryan", lang: "British English", style: "Investigative Male · Cold Cases", sample: "Nine years later, investigators finally uncovered what was hidden behind the door." },
  { id: "en-GB-SoniaNeural", name: "Sonia", lang: "British English", style: "Refined Female · Forensic Narrator", sample: "Two phone records refused to match, and that changed everything." },
  { id: "en-US-GuyNeural", name: "Guy", lang: "US English", style: "Broadcast Male · Aviation & News", sample: "Air traffic control called three times, and heard only silence." },
  { id: "en-US-JennyNeural", name: "Jenny", lang: "US English", style: "Modern Female · Viral Reels & Tech", sample: "Here is the real reason ninety nine percent of people missed this detail." },
  { id: "en-AU-WilliamNeural", name: "William", lang: "Australian English", style: "Documentary Male · History & Geopolitics", sample: "One strategic corridor quietly controls a third of the world's trade." },
  { id: "en-US-AriaNeural", name: "Aria", lang: "US English", style: "Expressive Female · Psychology & Hooks", sample: "Watch closely, because the first three seconds reveal the entire truth." }
];

export const AUDIO_MOOD_CATALOG = [
  { id: "thriller-dark", name: "Dark True Crime Thriller", desc: "Intro impact boom + dark minor drone + heartbeat pulse" },
  { id: "aviation-radar", name: "Aviation Cockpit Tension", desc: "Deep jet rumble + subtle radar sonar ping + sub-pulse" },
  { id: "mystery-ambient", name: "Deep Mystery Ambient", desc: "Slow atmospheric suspense pad for long documentaries" },
  { id: "cinematic-rise", name: "High-Energy Viral Pulse", desc: "Punchy bass rhythm for fast Shorts & Reels" },
  { id: "voice-only", name: "Clean Voice Only", desc: "No background music — pure broadcast voiceover" }
];

export async function generateVoicePreview({ voice = "hi-IN-MadhurNeural", outputDir }) {
  fs.mkdirSync(outputDir, { recursive: true });
  const entry = AI_VOICE_CATALOG.find((v) => v.id === voice) || AI_VOICE_CATALOG[0];
  const safeId = entry.id.replace(/[^a-zA-Z0-9-]/g, "");
  const outName = `preview-${safeId}.mp3`;
  const outPath = path.join(outputDir, outName);

  if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 1500) {
    await execFileAsync(
      "edge-tts",
      [
        "--voice", entry.id,
        "--rate=-4%",
        "--pitch=-2Hz",
        "--text", entry.sample,
        "--write-media", outPath
      ],
      { timeout: 25000 }
    );
  }
  return {
    voice: entry.id,
    name: entry.name,
    publicUrl: `/exports/${outName}?t=${Date.now()}`
  };
}

export async function generateSampleVideo({
  aspectRatio = "16:9",
  niche = "true-crime",
  title = "THE LOCKED ROOM CASE FILE",
  voice = "hi-IN-MadhurNeural",
  audioMood = "thriller-dark",
  customVoicePath = "",
  outputDir
}) {
  fs.mkdirSync(outputDir, { recursive: true });
  const is16x9 = aspectRatio === "16:9";
  const W = is16x9 ? 1280 : 720;
  const H = is16x9 ? 720 : 1280;
  const isCustomVoice = Boolean(customVoicePath && fs.existsSync(customVoicePath));
  const isHindi = String(voice).startsWith("hi-");
  const voiceTag = isCustomVoice ? "myvoice" : isHindi ? "hi" : "en";
  const outName = `sample-${niche}-${voiceTag}-${is16x9 ? "16x9-youtube" : "9x16-insta"}.mp4`;
  const outputPath = path.join(outputDir, outName);

  const assetsDir = path.join(path.dirname(outputDir), "assets", "true-crime");
  const sceneFiles = ["scene1.jpg", "scene2.jpg", "scene3.jpg"].map((f) => path.join(assetsDir, f));
  const hasAssets = sceneFiles.every((f) => fs.existsSync(f));

  const fontCandidates = [
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
  ];
  const foundFont = fontCandidates.find((f) => fs.existsSync(f)) || "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
  const fontArg = `fontfile='${foundFont.replace(":", "\\:")}':`;

  const isAviation = niche === "aviation";
  const narrationText = isHindi
    ? isAviation
      ? "पैंतीस हज़ार फीट की ऊँचाई पर अचानक कॉकपिट में चेतावनी का अलार्म बजा, और कुछ ही सेकंड में सारी स्क्रीन बंद हो गईं। नौ मिनट तक एयर ट्रैफिक कंट्रोल को सिर्फ खामोशी सुनाई दी। बाद में ब्लैक बॉक्स ने जो सच खोला, उसने पूरी एविएशन दुनिया बदल दी।"
      : "रात के दो बजकर चौदह मिनट। बारिश में भीगी एक पुरानी इमारत। सबको लगा यह एक मामूली हादसा था, जब तक सीसीटीवी फुटेज सामने नहीं आई। नौ साल तक यह केस फाइल बंद रही। फिर एक रात, अंदर से बंद दरवाज़ा खुद खुल गया। ध्यान से देखिए, क्योंकि असली सच यहीं से शुरू होता है।"
    : isAviation
      ? "Thirty five thousand feet in the sky. One warning alarm flashed inside the cockpit, and within seconds, every screen went dark. For nine minutes, air traffic control heard complete silence. What the black box later revealed changed modern aviation forever."
      : "Two fourteen A.M. A rainy midnight in an old apartment block. Everyone thought it was a simple accident, until the C.C.T.V. footage came back. For nine full years, the case file stayed sealed. Then one night, a locked door opened from the inside. Watch closely, because the real twist starts now.";

  // 1) Use user's own recorded/uploaded voice, VoiceStudio profile, or neural edge-tts
  let voicePath = path.join(outputDir, `voice-${niche}-${Date.now()}.mp3`);
  let tempVoiceFile = true;
  let hasVoice = false;

  if (isCustomVoice) {
    voicePath = customVoicePath;
    tempVoiceFile = false;
    hasVoice = true;
  } else if (String(voice).startsWith("voicestudio:")) {
    const profileId = String(voice).replace("voicestudio:", "");
    const vsPath = path.join(outputDir, `vs-${Date.now()}.wav`);
    try {
      const res = await fetch("http://localhost:3900/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "tts-1", voice: profileId, input: narrationText, response_format: "wav" })
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(vsPath, buf);
        voicePath = vsPath;
        hasVoice = buf.length > 2000;
      }
    } catch {
      hasVoice = false;
    }
  }

  if (!hasVoice) {
    try {
      await execFileAsync(
        "edge-tts",
        [
          "--voice", String(voice).startsWith("voicestudio:") ? "hi-IN-MadhurNeural" : (voice || "hi-IN-MadhurNeural"),
          "--rate=-5%",
          "--pitch=-3Hz",
          "--text", narrationText,
          "--write-media", voicePath
        ],
        { timeout: 30000 }
      );
      hasVoice = fs.existsSync(voicePath) && fs.statSync(voicePath).size > 2000;
    } catch {
      hasVoice = false;
    }
  }

  // Probe voice duration if generated, otherwise default 16s (allow up to 175s for user's own voice!)
  let totalDur = 16.5;
  if (hasVoice) {
    try {
      const { stdout } = await execFileAsync("ffprobe", [
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        voicePath
      ]);
      const parsed = parseFloat((stdout || "").trim());
      const maxAllowed = isCustomVoice ? 175 : 26;
      if (parsed && parsed > 2) totalDur = Math.min(maxAllowed, Math.max(6, Number((parsed + 1.2).toFixed(2))));
    } catch {
      totalDur = 16.5;
    }
  }

  const segDur = Number((totalDur / 3).toFixed(2));
  const segFrames = Math.ceil((segDur + 0.6) * 25);
  const t1 = Number((segDur - 0.5).toFixed(2));
  const t2 = Number((segDur * 2 - 1.0).toFixed(2));

  const safeTitle = String(title || "THE LOCKED ROOM CASE FILE")
    .replace(/[^a-zA-Z0-9 \-]/g, "")
    .slice(0, 34)
    .toUpperCase();

  const cap1 = isAviation ? "35000 FT - COCKPIT SCREENS WENT DARK" : "02 14 AM - EVERYONE THOUGHT IT WAS AN ACCIDENT";
  const cap2 = isAviation ? "9 MINUTES OF COMPLETE RADIO SILENCE" : "FOR 9 YEARS THE CASE FILE STAYED SEALED";
  const cap3 = isAviation ? "THE BLACK BOX REVEALED THE REAL CAUSE" : "A LOCKED DOOR OPENED FROM THE INSIDE";
  const hudTop = isAviation
    ? "GAURAV STUDIO  |  AVIATION BLACK BOX"
    : "GAURAV STUDIO  |  CASE FILE 09  |  REC";

  const args = ["-y"];

  if (hasAssets) {
    // 3 real cinematic still images -> Ken Burns slow zoom + smooth crossfade + vignette + HUD + synced captions
    args.push(
      "-loop", "1", "-t", String(segDur + 0.6), "-i", sceneFiles[0],
      "-loop", "1", "-t", String(segDur + 0.6), "-i", sceneFiles[1],
      "-loop", "1", "-t", String(segDur + 0.6), "-i", sceneFiles[2]
    );
  } else {
    args.push(
      "-f", "lavfi", "-i", `color=c=0x160a10:s=${W}x${H}:d=${totalDur}:r=25`
    );
  }

  // Synthesized layered soundtrack based on selected Audio Mood
  const audioInputIdx = hasAssets ? 3 : 1;
  const moodExprMap = {
    "thriller-dark":
      "0.35*sin(2*PI*55*t)*exp(-2.2*t)+0.16*sin(2*PI*55*t)+0.11*sin(2*PI*65.41*t)+0.09*sin(2*PI*82.41*t)+0.18*sin(2*PI*48*t)*pow(max(0,sin(2*PI*0.75*t)),12)",
    "aviation-radar":
      "0.22*sin(2*PI*62*t)+0.12*sin(2*PI*93*t)+0.24*sin(2*PI*880*t)*pow(max(0,sin(2*PI*0.5*t)),36)",
    "mystery-ambient":
      "0.15*sin(2*PI*73.42*t)+0.12*sin(2*PI*87.31*t)+0.10*sin(2*PI*110*t)+0.08*sin(2*PI*146.83*t)",
    "cinematic-rise":
      "0.28*sin(2*PI*60*t)*pow(max(0,sin(2*PI*1.6*t)),8)+0.14*sin(2*PI*120*t)+0.10*sin(2*PI*180*t)",
    "voice-only": "0"
  };
  const chosenMoodExpr = moodExprMap[audioMood] || moodExprMap["thriller-dark"];
  args.push(
    "-f", "lavfi",
    "-t", String(totalDur),
    "-i",
    `aevalsrc='${chosenMoodExpr}':s=44100`
  );

  if (hasVoice) {
    args.push("-i", voicePath);
  }

  const barH = is16x9 ? 46 : 70;
  const fsHud = is16x9 ? 17 : 15;
  const fsTitle = is16x9 ? 36 : 26;
  const fsCap = is16x9 ? 26 : 20;

  let filterComplex = "";
  if (hasAssets) {
    // Rock-solid, zero-shake cinema framing with smooth crossfades between scenes
    const steadyFrame = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=25,format=yuv420p`;
    filterComplex +=
      `[0:v]${steadyFrame}[v0];` +
      `[1:v]${steadyFrame}[v1];` +
      `[2:v]${steadyFrame}[v2];` +
      `[v0][v1]xfade=transition=fade:duration=0.6:offset=${t1}[vx1];` +
      `[vx1][v2]xfade=transition=fade:duration=0.6:offset=${t2}[vbase];`;
  } else {
    filterComplex += `[0:v]format=yuv420p[vbase];`;
  }

  // Cinematic grade, dark vignette, letterbox bars, blinking red REC dot, title intro & synced lower-third captions
  filterComplex +=
    `[vbase]eq=contrast=1.12:saturation=0.88:brightness=-0.03,vignette=PI/4,` +
    `drawbox=x=0:y=0:w=iw:h=${barH}:color=black@0.82:t=fill,` +
    `drawbox=x=0:y=ih-${barH + 62}:w=iw:h=${barH + 62}:color=black@0.72:t=fill,` +
    `drawbox=x=24:y=15:w=14:h=14:color=0xf43f5e:t=fill:enable='lt(mod(t,1),0.5)',` +
    `drawtext=${fontArg}text='${hudTop}':fontcolor=white@0.9:fontsize=${fsHud}:x=48:y=14,` +
    `drawtext=${fontArg}text='${safeTitle}':fontcolor=white:fontsize=${fsTitle}:x=(w-text_w)/2:y=(h-text_h)/2:shadowcolor=black@0.9:shadowx=3:shadowy=3:enable='between(t,0.3,3.2)',` +
    `drawtext=${fontArg}text='${cap1}':fontcolor=0xfacc15:fontsize=${fsCap}:x=(w-text_w)/2:y=h-${barH + 34}:shadowcolor=black:shadowx=2:shadowy=2:enable='between(t,0,${segDur})',` +
    `drawtext=${fontArg}text='${cap2}':fontcolor=0xfacc15:fontsize=${fsCap}:x=(w-text_w)/2:y=h-${barH + 34}:shadowcolor=black:shadowx=2:shadowy=2:enable='between(t,${segDur},${segDur * 2})',` +
    `drawtext=${fontArg}text='${cap3}':fontcolor=0xfacc15:fontsize=${fsCap}:x=(w-text_w)/2:y=h-${barH + 34}:shadowcolor=black:shadowx=2:shadowy=2:enable='gte(t,${segDur * 2})'[vout];`;

  // Audio mix: dark low-pass thriller bed + crisp neural voiceover -> -14 LUFS master
  if (hasVoice) {
    filterComplex +=
      `[${audioInputIdx}:a]lowpass=f=240,volume=0.32,afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(1, totalDur - 1.2)}:d=1.2[bed];` +
      `[${audioInputIdx + 1}:a]adelay=350|350,volume=1.35[vox];` +
      `[bed][vox]amix=inputs=2:duration=longest:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`;
  } else {
    filterComplex +=
      `[${audioInputIdx}:a]lowpass=f=260,volume=0.75,afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(1, totalDur - 1.2)}:d=1.2,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`;
  }

  args.push(
    "-filter_complex", filterComplex,
    "-map", "[vout]",
    "-map", "[aout]",
    "-t", String(totalDur),
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-preset", "veryfast",
    "-crf", "20",
    "-c:a", "aac",
    "-ar", "48000",
    "-ac", "2",
    "-b:a", "192k",
    "-movflags", "+faststart",
    outputPath
  );

  try {
    await execFileAsync("ffmpeg", args, { timeout: 120000 });
  } finally {
    if (tempVoiceFile && fs.existsSync(voicePath)) {
      try { fs.unlinkSync(voicePath); } catch {}
    }
  }

  return {
    outputPath,
    publicUrl: `/exports/${outName}?t=${Date.now()}`,
    fileName: outName,
    aspectRatio,
    niche,
    hasVoice,
    durationSec: totalDur
  };
}

// ---------- PULSE (YOUTUBE + INSTAGRAM + FACEBOOK DAILY ANALYTICS & FIX COACH) ----------
export function buildDailyFixReport(metrics = {}, accounts = {}, instaTodayCount = 0) {
  const yt = {
    followers: Number(metrics.youtube?.followers ?? 12400),
    views7d: Number(metrics.youtube?.views7d ?? 48500),
    ctr: Number(metrics.youtube?.ctr ?? 4.2),
    avgRetention: Number(metrics.youtube?.avgRetention ?? 36),
    uploadsPerWeek: Number(metrics.youtube?.uploadsPerWeek ?? 2)
  };
  const ig = {
    followers: Number(metrics.instagram?.followers ?? 8900),
    reach7d: Number(metrics.instagram?.reach7d ?? 62000),
    avgReelViews: Number(metrics.instagram?.avgReelViews ?? 7800),
    saveRate: Number(metrics.instagram?.saveRate ?? 1.8),
    reelsPerWeek: Number(metrics.instagram?.reelsPerWeek ?? 5)
  };
  const fb = {
    followers: Number(metrics.facebook?.followers ?? 5400),
    views3s7d: Number(metrics.facebook?.views3s7d ?? 39000),
    views1m7d: Number(metrics.facebook?.views1m7d ?? 4100),
    shares7d: Number(metrics.facebook?.shares7d ?? 140),
    postsPerWeek: Number(metrics.facebook?.postsPerWeek ?? 3)
  };

  const fixes = [];

  // --- YouTube Diagnostics ---
  let ytScore = 100;
  if (yt.ctr < 6.0) {
    ytScore -= yt.ctr < 4.5 ? 24 : 12;
    fixes.push({
      id: "yt-ctr",
      platform: "YouTube",
      priority: yt.ctr < 4.5 ? "HIGH" : "MEDIUM",
      title: `YouTube CTR ${yt.ctr}% hai (Target: 6%+)`,
      fix: "Thumbnail par max 2–3 bold words rakho (high contrast) aur Title 55 characters se kam rakh kar curiosity gap banao. Purani low-CTR videos ka thumbnail change karo.",
      actionPreset: "true-crime",
      actionFormat: "YouTube Long-Form"
    });
  }
  if (yt.avgRetention < 45) {
    ytScore -= yt.avgRetention < 35 ? 22 : 12;
    fixes.push({
      id: "yt-ret",
      platform: "YouTube",
      priority: yt.avgRetention < 35 ? "HIGH" : "MEDIUM",
      title: `YouTube Avg Retention ${yt.avgRetention}% hai (Target: 45%+)`,
      fix: "Pehle 15 second mein intro/welcome mat bolo — seedha 0:00 par case ya mystery ke sabse shocking twist se start karo, aur har 20–30s par naya visual/SFX beat dalo.",
      actionPreset: "true-crime",
      actionFormat: "YouTube Long-Form"
    });
  }
  if (yt.uploadsPerWeek < 2) {
    ytScore -= 10;
    fixes.push({
      id: "yt-freq",
      platform: "YouTube",
      priority: "MEDIUM",
      title: `Weekly Uploads kam hain (${yt.uploadsPerWeek}/week)`,
      fix: "Kam se kam 1 long 16:9 documentary + 2–3 Shorts per week post karo taaki YouTube algorithm channel ko active rakhe.",
      actionPreset: "aviation",
      actionFormat: "YouTube Shorts"
    });
  }

  // --- Instagram Diagnostics ---
  let igScore = 100;
  if (ig.saveRate < 2.5) {
    igScore -= 18;
    fixes.push({
      id: "ig-saves",
      platform: "Instagram",
      priority: "HIGH",
      title: `Instagram Save Rate ${ig.saveRate}% low hai (Target: 3%+)`,
      fix: "Reel ke end mein 3-point quick summary card dikhao aur caption mein 'Save this before it gets buried' CTA lagao — Saves se IG non-followers ko push karta hai.",
      actionPreset: "finance",
      actionFormat: "Instagram Reels"
    });
  }
  if (instaTodayCount === 0) {
    fixes.push({
      id: "ig-daily-slot",
      platform: "Instagram",
      priority: "MEDIUM",
      title: "Aaj ka 1 Safe IG Reel slot khali hai (0/1 used)",
      fix: "Aaj shaam 6:00–8:30 PM IST par 1 crisp <60s (strictly under 3 min) Reel schedule karo. Yaad rakho: roz max 1 Reel hi safe hai!",
      actionPreset: "true-crime",
      actionFormat: "Instagram Reels"
    });
  } else {
    fixes.push({
      id: "ig-safe-ok",
      platform: "Instagram",
      priority: "WIN",
      title: "Instagram Safe Daily Limit Active (1/1 Reel Scheduled)",
      fix: "Aaj ka quota complete hai — account action-block se safe hai. Agli Reel kal ke slot mein queue karo.",
      actionPreset: "true-crime",
      actionFormat: "Instagram Reels"
    });
  }

  // --- Facebook Diagnostics ---
  let fbScore = 100;
  const fbHoldRatio = fb.views3s7d > 0 ? Math.round((fb.views1m7d / fb.views3s7d) * 100) : 0;
  if (fbHoldRatio < 18) {
    fbScore -= 22;
    fixes.push({
      id: "fb-1min",
      platform: "Facebook",
      priority: "HIGH",
      title: `Facebook 1-Min Hold sirf ${fbHoldRatio}% hai (Target: 20%+)`,
      fix: "Facebook par YouTube ka link paste mat karo (FB reach gira deta hai). Apne 16:9 YouTube video ka sabse suspenseful 2–3 min clip natively Facebook par upload karo bold Hindi/English subtitles ke saath!",
      actionPreset: "true-crime",
      actionFormat: "YouTube Long-Form"
    });
  }
  if (fb.shares7d < 200) {
    fbScore -= 12;
    fixes.push({
      id: "fb-shares",
      platform: "Facebook",
      priority: "MEDIUM",
      title: `Facebook Shares (${fb.shares7d}/week) badhao`,
      fix: "Facebook par comment-trigger question poochho (e.g. 'Aapke hisaab se asli doshi kaun tha? Comment karo') — shares + comments FB viral distribution ka #1 signal hai.",
      actionPreset: "geopolitics",
      actionFormat: "Instagram Reels"
    });
  }

  ytScore = Math.max(40, Math.min(100, ytScore));
  igScore = Math.max(40, Math.min(100, igScore));
  fbScore = Math.max(40, Math.min(100, fbScore));
  const overallScore = Math.round((ytScore + igScore + fbScore) / 3);

  return {
    generatedAt: new Date().toISOString(),
    dateLabel: new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric" }),
    overallScore,
    platforms: {
      youtube: { ...yt, score: ytScore, handle: accounts?.youtube?.handle || "Not linked" },
      instagram: { ...ig, score: igScore, handle: accounts?.instagram?.handle || "Not linked" },
      facebook: { ...fb, holdRatio: fbHoldRatio, score: fbScore, handle: accounts?.facebook?.handle || "Not linked" }
    },
    fixes
  };
}
