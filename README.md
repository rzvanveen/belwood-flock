# Belwood Flock — Android app

The app keeps the flock in **your own Google Sheet** ("Belwood Hills Flock Data"). Your original
"Belwood Hills - Sheep" sheet is not touched. Each phone keeps a copy, so the app opens and records
with no signal; changes are sent to the sheet when the phone is back online.

Setup takes about 15 minutes, once.

## 1. Create the new Google Sheet

1. Go to drive.google.com → **New → File upload** → choose `Belwood Hills Flock Data.xlsx`.
2. Right-click the uploaded file → **Open with → Google Sheets**, then **File → Save as Google Sheets**.
   You can delete the uploaded .xlsx afterwards.
3. It has four tabs: **Sheep** (one row per sheep), **Scans**, **Log** (history the app writes) and **About**.

## 2. Add the backend script to that sheet

1. In the new Google Sheet: **Extensions → Apps Script**.
2. Delete what's in `Code.gs` and paste the whole of `apps-script/Code.gs` from this folder.
3. On line 9, change `FARM_PIN = '1234'` to your own PIN. Click **Save**.
4. **Deploy → New deployment** → gear icon → **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, approve the Google permission prompts (choose your account → Advanced → Go to project).
6. Copy the **Web app URL** (it ends in `/exec`).

"Anyone" means the address works without a Google login; the PIN is what protects the data.
Only share the address and PIN with people who should edit the flock.

If you change the script later: **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**
so the same address keeps working.

## 3. Build the APK

**Option A — GitHub (no software to install)**
1. Create a free account at github.com and a new **private** repository.
2. Upload everything in this folder (keep the folder structure, including `.github`).
3. Open the **Actions** tab → **Build APK**. It runs automatically on upload (about 5 minutes).
4. Open the finished run → **Artifacts → belwood-flock-apk** → download and unzip → `app-debug.apk`.

**Option B — Android Studio**
1. Install Android Studio, choose **Open** and select this folder.
2. Let it sync, then **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
3. The file is at `app/build/outputs/apk/debug/app-debug.apk`.

## 4. Install on each phone

1. Send `app-debug.apk` to the phone (email, Google Drive, USB).
2. Open it; allow "Install unknown apps" for the app you opened it from when Android asks.
3. Open **Belwood Flock** → it starts on the **Data** tab → paste the Web app URL and PIN → **Connect**.

## Everyday use

- The sync status in the top-right shows when it last synced or how many changes are waiting. Tap it to sync now.
- You can still edit the Google Sheet directly (keep the column headers as they are). Phones pick up the changes
  at their next sync (every minute while open, and whenever the app is reopened).
- The phone's Back button closes the open panel first, then returns to Stats.

## What's in this folder

| Path | What it is |
|---|---|
| `app/src/main/assets/index.html` | The app itself (stats, flock list, record forms, sync) |
| `app/src/main/java/.../MainActivity.kt` | The Android shell that shows the app |
| `apps-script/Code.gs` | The Google Sheet backend |
| `.github/workflows/build-apk.yml` | Builds the APK on GitHub |
