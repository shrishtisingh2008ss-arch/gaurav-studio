# Deploy Gaurav Studio 24/7 (Works on Phone Even When PC Is OFF)

## Option 1: Render.com (Free Tier — 2 Minutes)
1. Push this folder (`katran-studio`) to a **GitHub** repository (private or public).
2. Go to [render.com](https://render.com) → Sign in with GitHub → click **New +** → **Blueprint** (or **Web Service**).
3. Select your `gaurav-studio` repo → Render auto-detects `Dockerfile` and `render.yaml` (`ffmpeg` + `edge-tts` + Node.js included!).
4. Click **Deploy** → You get a permanent 24/7 HTTPS link like `https://gaurav-studio.onrender.com`.
5. Open that link on your phone (4G/5G anywhere) → Tap **Add to Home Screen** to install Gaurav Studio as a permanent phone app!

## Option 2: Railway.app (No Sleep 24/7)
1. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**.
2. Select your repo — Railway automatically builds from `Dockerfile` and gives you a permanent HTTPS domain.
