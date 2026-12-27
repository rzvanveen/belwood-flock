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

## 3. How the app is built and updated

Every push to the `main` branch on GitHub builds a new, numbered version of the app (about 5 minutes)
and publishes it under **Releases** as `belwood-flock.apk`. The build is signed with the farm's permanent
key (kept as repository secrets `BH_KEYSTORE_B64`, `BH_KEYSTORE_PASSWORD`, `BH_KEY_ALIAS`; a backup is kept
outside the repo). Phones only accept an update signed with that same key.

When a phone opens the app it checks for a newer release. If there is one, a green bar says
**New version N is ready → Update app**. Tapping it downloads the update and opens Android's installer;
tap **Update**. The first time, Android asks to allow "Install unknown apps" for Belwood Flock. Allow it and
come back. The Data tab's **App** section shows the version on this phone and what's new.

## 4. Install on a phone for the first time

1. On the phone, open **github.com/rzvanveen/belwood-flock/releases/latest** and download `belwood-flock.apk`.
2. Open it; allow "Install unknown apps" for the browser when Android asks.
3. Open **Belwood Flock** → it starts on the **Data** tab → paste the Web app URL and PIN → **Connect**.

If an older copy of the app is installed that was not built this way (versions before the Update app button),
Android refuses to install over it. Sync first (the top-right shows no changes waiting), uninstall the old app,
then install as above and reconnect with the Web app URL and PIN.

## Everyday use

- The sync status in the top-right shows when it last synced or how many changes are waiting. Tap it to sync now.
- You can still edit the Google Sheet directly (keep the column headers as they are). Phones pick up the changes
  at their next sync (every minute while open, and whenever the app is reopened).
- **Stats** has an All / On farm / Dead / Shipped filter with a year row under it, both staying at the top. For a year,
  *On farm* means at the end of that year (today, for this year), *Dead* and *Shipped* mean during it, and *All* is
  the three together. Every card is labelled with the
  sheep it counts, and tapping a number lists those sheep. *Births by year* can be split by ewe and ram lambs or
  by single, twin, triplet and quad.
- The phone's Back button closes the open panel first, then returns to Stats.

### Flock check (running everything through the barn)

Record → **Flock check (barn)**. Pick the date and whether every sheep is being dewormed or vaccinated, then
type each tag as the sheep comes through (last digits work), give a health score, adjust the ticks, and
**Save & next sheep**. Each sheep is saved right away (queued if there's no signal), and progress is kept on
that phone, so you can pause, close the app and carry on later. Use one phone for the check: progress isn't
shared between phones.

- A sheep recorded as shipped or dead that turns up in the barn is put back on the farm.
- A tag that isn't in the records can be added on the spot.
- Saving the same sheep twice updates it rather than counting a deworming twice.
- **Cancel check** stops early. Either undo everything the check changed (anything edited elsewhere since stays),
  or stop and keep what was saved.
- **Finish & review** lists every sheep that is on the farm in the records but wasn't seen. Tick the ones that
  are gone and mark them shipped or died in one go; leave any that are just elsewhere.

## Desktop dashboard

Statistics for the flock (charts, trends, rankings) at **https://rzvanveen.github.io/belwood-flock/**.

1. Open the address in Chrome or Edge on the computer.
2. Enter the same Web app address and farm PIN as the phones → **Connect**. The charts only read the sheet; a
   sheep's details can be changed with **Edit** in its panel, which saves straight to the sheet (same change the
   phone app makes, so phones pick it up at their next sync).
3. Install it as a desktop app: click the install icon at the right of the address bar (or menu → **Install**).
   It gets its own window and Start-menu icon.

Click any bar, segment, ewe or number to list the sheep behind it in the panel on the right; click a sheep for its
details, sort by any column, filter, or export the list as CSV. **Show: All / Alive / Dead** at the top filters
every chart, number and list ("Alive" = still on the farm; shipped sheep appear under All). The **Year** buttons
filter the charts marked with a year badge. The dashboard refreshes from the sheet every 5 minutes while open.

Every push that changes `dashboard/` republishes it (about a minute). Installed copies load the new version
the next time they open; there is nothing to install. Pushes that change only the dashboard do not build a new
phone version.

## What's in this folder

| Path | What it is |
|---|---|
| `app/src/main/assets/index.html` | The app itself (stats, flock list, record forms, sync) |
| `app/src/main/java/.../MainActivity.kt` | The Android shell that shows the app |
| `apps-script/Code.gs` | The Google Sheet backend |
| `.github/workflows/build-apk.yml` | Builds and releases the phone app when `app/` changes |
| `dashboard/` | The desktop dashboard (one page, plus what makes it installable) |
| `.github/workflows/pages.yml` | Publishes the dashboard when `dashboard/` changes |
