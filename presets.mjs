export const DEFAULT_PRESETS = [
  {
    id: "aviation",
    name: "Aviation & Air Disasters",
    shortName: "Aviation",
    icon: "✈️",
    accent: "#38bdf8",
    accentSoft: "rgba(56, 189, 248, 0.14)",
    tagline: "Black-box breakdowns, ATC transcripts, near-misses & engineering mysteries",
    defaultLanguage: "Hinglish",
    defaultFormat: "YouTube Shorts",
    captionStyle: "radar-hud",
    pacing: "Fast tension build (1.8s avg cut) with cockpit silence drops before reveals",
    musicMood: "Low sub-bass pulse + subtle radar ping + cinematic tension riser",
    visualRules: [
      "3D flight path radar map with altitude & speed HUD ticker",
      "Cockpit instrument panel close-up + flashing warning light overlay",
      "ATC radio waveform visualizer with synced transcript subtitles",
      "Split-screen aircraft diagram highlighting mechanical failure point"
    ],
    hookFormulas: [
      "35,000 feet par pilot ne ATC ko jo aakhiri line boli, usne sabko chaukha diya...",
      "Sirf 47 seconds bache the, aur cockpit ke saare screens black ho gaye...",
      "Is flight ka black box 12 saal baad mila — aur andar jo recording thi woh shock kar degi.",
      "Ek chhoti si maintenance galti ne ₹900 crore ke Boeing ko aasman mein kaise roka?"
    ],
    sources: {
      googleNewsQuery: "aviation OR airline incident OR Boeing OR Airbus OR flight emergency",
      subreddits: ["aviation", "aircrashinvestigation"],
      youtubeChannels: [
        { name: "Mentour Pilot", id: "UCwpHKudE3pADIqMU5gnO_DA" },
        { name: "Simple Flying", id: "UC-2177b0zL498-2R_X_vH3A" }
      ]
    },
    sampleTopics: [
      "How a Single Loose Bolt Almost Brought Down a 737 at 32,000 Feet",
      "The Ghost Flight That Flew on Autopilot for 3 Hours Until Fuel Ran Out",
      "Why Pilots Never Fly Directly Over Tibet — The Hidden Aviation Rule",
      "Inside the 90-Second Miracle Landing in Zero Visibility Fog"
    ]
  },
  {
    id: "true-crime",
    name: "True Crime & Case Files",
    shortName: "True Crime",
    icon: "🕵️",
    accent: "#f43f5e",
    accentSoft: "rgba(244, 63, 94, 0.14)",
    tagline: "Indian & global case files, forensic twists, interrogation reveals & unsolved mysteries",
    defaultLanguage: "Hinglish",
    defaultFormat: "YouTube Shorts",
    captionStyle: "forensic-red",
    pacing: "Suspense documentary cadence (2.2s cuts), dramatic pause before the twist",
    musicMood: "Dark ambient drone + muffled heartbeat + vinyl crackle",
    visualRules: [
      "Evidence pinboard with red string connecting timeline photos",
      "Grainy CCTV timestamp frame + spotlight zoom on key clue",
      "Newspaper headline cutout with animated yellow highlighter sweep",
      "Location map pin-drop with distance and time-of-night marker"
    ],
    hookFormulas: [
      "Raat ke 2:14 baje CCTV mein jo dikha, usne poora police case palat diya...",
      "Sabko laga yeh ek normal accident tha — jab tak forensic report nahi aayi.",
      "11 saal tak kisi ko shaq nahi hua, phir ek chhoti si receipt ne sach khol diya.",
      "Is gaon mein 3 din ke andar jo hua, uski file aaj bhi closed nahi hui."
    ],
    sources: {
      googleNewsQuery: "true crime investigation OR cold case solved OR mystery case India",
      subreddits: ["TrueCrime", "UnresolvedMysteries"],
      youtubeChannels: [
        { name: "EWU Crime Storytime", id: "UCJWKjrrUh2KL1d3zXQW79cQ" }
      ]
    },
    sampleTopics: [
      "The Locked Room Mystery That Fooled Investigators for 9 Years",
      "One Deleted Call Log That Cracked a Cold Case Open",
      "The Midnight Train Disappearance Nobody Could Explain",
      "How a Single Fingerprint on a Tea Cup Caught a Master Con Artist"
    ]
  },
  {
    id: "finance",
    name: "Finance & Business Case Studies",
    shortName: "Finance",
    icon: "📈",
    accent: "#10b981",
    accentSoft: "rgba(16, 185, 129, 0.14)",
    tagline: "Startup downfalls, billionaire strategies, Indian market moves & money psychology",
    defaultLanguage: "Hinglish",
    defaultFormat: "Instagram Reels",
    captionStyle: "kinetic-yellow",
    pacing: "Punchy founder-story rhythm (1.6s cuts) with animated revenue charts",
    musicMood: "Crisp modern synth beat + cash register / ticker click SFX",
    visualRules: [
      "Animated stock/revenue line chart with bold green/red callout numbers",
      "Founder portrait cutout over dark grid with valuation badge",
      "Clean side-by-side comparison card (Before vs After strategy)",
      "Mobile notification pop-up graphic showing revenue milestone"
    ],
    hookFormulas: [
      "₹10,000 crore ki company sirf 18 mahine mein zero kaise ho gayi?",
      "Ambani aur Tata ke is ek secret business model ko 99% log notice hi nahi karte...",
      "Is 24 saal ke founder ne bina ads chalaye ₹50 crore ka brand kaise khada kiya?",
      "Agar aap SIP kar rahe ho, toh yeh ek silent mistake aapke 40% returns kha rahi hai."
    ],
    sources: {
      googleNewsQuery: "India startup funding OR stock market case study OR business strategy",
      subreddits: ["IndianStockMarket", "business"],
      youtubeChannels: [
        { name: "Think School", id: "UCKZozzwVaBXGfqzcLPvozsA" }
      ]
    },
    sampleTopics: [
      "How Zepto Beat Giants With 10-Minute Dark Store Math",
      "The ₹4,000 Crore Pricing Mistake That Nearly Killed an Indian Airline",
      "Why Luxury Brands Destroy Unsold Stock Instead of Giving Discounts",
      "The Hidden Airport Lounge Business Model Nobody Talks About"
    ]
  },
  {
    id: "tech-ai",
    name: "Tech & AI Breakdowns",
    shortName: "Tech & AI",
    icon: "⚡",
    accent: "#a855f7",
    accentSoft: "rgba(168, 85, 247, 0.14)",
    tagline: "Viral AI tools, future tech, Silicon Valley drama & practical workflow hacks",
    defaultLanguage: "Hinglish",
    defaultFormat: "Instagram Reels",
    captionStyle: "neon-violet",
    pacing: "Ultra-crisp screen-demo pacing (1.4s cuts) with zoom-ins on UI buttons",
    musicMood: "Upbeat cyberpunk lo-fi + crisp UI click & whoosh transitions",
    visualRules: [
      "Screen recording with 140% smooth zoom on exact button/prompt",
      "Before/After split-screen showing manual work vs AI output",
      "Floating terminal / code card with glowing syntax highlights",
      "3-step numbered checklist overlay on dark glass card"
    ],
    hookFormulas: [
      "Yeh free AI tool akela 5 logon ki team ka kaam 10 minute mein kar raha hai...",
      "Abhi tak log ChatGPT use kar rahe hain, par smart creators is naye tool par shift ho gaye.",
      "Sirf 1 prompt aur poora YouTube automation setup ready — dekho kaise.",
      "Google ne chupke se ek aisa feature launch kiya jo paid software ko khatam kar dega."
    ],
    sources: {
      googleNewsQuery: "artificial intelligence launch OR OpenAI OR Google Gemini OR tech breakthrough",
      subreddits: ["artificial", "technology"],
      youtubeChannels: [
        { name: "Fireship", id: "UCsBjURrPoezykLs9EqgamOA" }
      ]
    },
    sampleTopics: [
      "5 Local AI Tools That Run 100% Free on Your Laptop Without Subscriptions",
      "How AI Agents Are Running Entire Faceless Content Brands in 2026",
      "The Chip War Between Nvidia and Custom AI Silicon Explained in 60 Seconds",
      "Why Your Smartphone Battery Still Dies Fast Despite New Tech"
    ]
  },
  {
    id: "geopolitics",
    name: "Geopolitics & Untold History",
    shortName: "Geopolitics",
    icon: "🌍",
    accent: "#f59e0b",
    accentSoft: "rgba(245, 158, 11, 0.14)",
    tagline: "Defense tech, secret intelligence ops, global trade chokepoints & map explainers",
    defaultLanguage: "Hinglish",
    defaultFormat: "YouTube Long-Form",
    captionStyle: "intel-amber",
    pacing: "Authoritative documentary flow with animated map arrows and archival overlays",
    musicMood: "Deep orchestral strings + subtle snare march + satellite beep SFX",
    visualRules: [
      "High-contrast geopolitical map with glowing borders and animated route arrows",
      "Declassified dossier stamp ('TOP SECRET') over archival photo",
      "Defense hardware spec card (range, speed, radar cross-section)",
      "Timeline scrubber bar at bottom showing year-by-year escalation"
    ],
    hookFormulas: [
      "Duniya ka 30% tel sirf 33 km ke is ek samundar ke raaste se guzarta hai...",
      "Is ek secret satellite photo ne do deshon ke beech yuddh hone se rok diya.",
      "India ka yeh naya defense corridor global trade map ko hamesha ke liye badal dega.",
      "1971 ki us raat radar par jo dikha, uski kahani aaj tak textbook mein nahi aayi."
    ],
    sources: {
      googleNewsQuery: "geopolitics OR defense technology OR global trade corridor OR space mission",
      subreddits: ["geopolitics", "SpaceXLounge"],
      youtubeChannels: [
        { name: "RealLifeLore", id: "UCP5tjEmvPItGyLhmjdwP7Ww" }
      ]
    },
    sampleTopics: [
      "Why the Strait of Malacca Is the Most Important 800 km on Earth",
      "How Hypersonic Missiles Break Every Modern Radar System",
      "The Underwater Internet Cables That Secretly Run the Global Economy",
      "Why No Country Can Easily Invade Switzerland — The Alpine Fortress Plan"
    ]
  },
  {
    id: "psychology",
    name: "Psychology & Human Behavior",
    shortName: "Psychology",
    icon: "🧠",
    accent: "#ec4899",
    accentSoft: "rgba(236, 72, 153, 0.14)",
    tagline: "Cognitive biases, persuasion tactics, high-retention mental models & stoicism",
    defaultLanguage: "Hinglish",
    defaultFormat: "Instagram Reels",
    captionStyle: "kinetic-yellow",
    pacing: "Hypnotic 1.5s cuts, direct eye-contact energy, loopable ending sentence",
    musicMood: "Minimal atmospheric piano + subtle bass drop on key realization",
    visualRules: [
      "Minimal dark typography highlighting 1–3 power words at center screen",
      "Abstract silhouette / human brain diagram showing dopamine or bias loop",
      "Real-life conversation text bubble simulation (What they say vs What they mean)",
      "Clean numbered 3-rule summary card at the end for high saves"
    ],
    hookFormulas: [
      "Jab koi aapse jhoot bolta hai, toh pehle 2 second mein unki aankhein yeh karti hain...",
      "Agar aap zyada bolte ho, toh log aapki respect kam kyun karte hain? Psychology samjho.",
      "Ek chhota sa 3-second pause aapko har negotiation mein jeeta sakta hai.",
      "90% log is ek mental trap mein phanse hain — aur unhe pata bhi nahi."
    ],
    sources: {
      googleNewsQuery: "psychology study OR human behavior bias OR neuroscience focus",
      subreddits: ["psychology", "DecidingToBeBetter"],
      youtubeChannels: []
    },
    sampleTopics: [
      "The Spotlight Effect: Why Nobody Is Actually Judging You",
      "3 Silent Body Language Cues That Instantly Build Authority in Any Room",
      "Why Your Brain Procrastinates on Easy Tasks (And the 2-Minute Reset)",
      "The Ben Franklin Effect: How Asking a Small Favor Makes People Like You"
    ]
  }
];

export const DEFAULT_PAGES = [
  {
    id: "page-aviation",
    name: "SkyBlackBox",
    handle: "@skyblackbox",
    platform: "YouTube",
    presetId: "aviation",
    language: "Hinglish",
    followers: "42.8K",
    avgViews: "118K",
    status: "Autopilot Ready",
    dailyQuota: 2
  },
  {
    id: "page-crime",
    name: "CaseFile India",
    handle: "@casefile.in",
    platform: "YouTube",
    presetId: "true-crime",
    language: "Hinglish",
    followers: "86.4K",
    avgViews: "194K",
    status: "Autopilot Ready",
    dailyQuota: 1
  },
  {
    id: "page-finance",
    name: "FinPulse Reels",
    handle: "@finpulse.in",
    platform: "Instagram",
    presetId: "finance",
    language: "Hinglish",
    followers: "51.2K",
    avgViews: "92K",
    status: "Autopilot Ready",
    dailyQuota: 2
  },
  {
    id: "page-tech",
    name: "AI Unfolded",
    handle: "@aiunfolded.io",
    platform: "Instagram",
    presetId: "tech-ai",
    language: "Hinglish",
    followers: "29.5K",
    avgViews: "67K",
    status: "Autopilot Ready",
    dailyQuota: 2
  },
  {
    id: "page-geo",
    name: "MapIntel Brief",
    handle: "@mapintel",
    platform: "YouTube",
    presetId: "geopolitics",
    language: "English",
    followers: "34.1K",
    avgViews: "88K",
    status: "Autopilot Ready",
    dailyQuota: 1
  },
  {
    id: "page-psych",
    name: "MindFrame Daily",
    handle: "@mindframe.hq",
    platform: "Instagram",
    presetId: "psychology",
    language: "Hinglish",
    followers: "63.9K",
    avgViews: "141K",
    status: "Autopilot Ready",
    dailyQuota: 2
  }
];
