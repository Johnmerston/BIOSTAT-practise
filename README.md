# Biostatistics

A mobile-first, interactive web application — **Built by JM** — that helps postgraduate
students learn and practise descriptive statistics: frequency distribution, graphical
representation of data, and the Unit I analysis measures (central tendency, dispersion,
coefficient of variation and standard error), in an environment that simulates a
biostatistics practical examination.

The application runs **entirely on the client side** for its calculations: no backend, no
database, no API keys. It is designed to be hosted on **GitHub Pages**. An optional
**Google Sheets sync** lets faculty publish a dataset once and have students on other
devices load it with a short class code.

## Features

| Section | Description |
|---|---|
| **Home** | The site always opens on a landing page with two choices: **Faculty** and **Student**. Each opens as a full page without the site banner, and a back-to-home button is always one tap away. A small **Mobile / Desktop** switch at the bottom-right lets phone users request the full desktop layout; the choice is remembered. Desktop view uses the extra width for two-column home options, a dashboard grid and a wider module menu. Shared dataset links also land here, with a note that the dataset is ready. |
| **Faculty Dashboard** | Password-protected: opens with the list of tests already published to your class sheet, then **Create new test**. The wizard lets you choose the topics (frequency distribution, central tendency, dispersion, CV, standard error), generate or upload the dataset, choose the plots students should produce (optional), and publish a class code. Each publish also creates a **Faculty Copy** answer sheet with the test code, date and expected results for the selected topics, downloadable as PNG or PDF. |
| **Student module menu** | The Student page lists every practical — vertically on phones and as a two-column grid on desktop — from **Frequency Distribution** through **Central Tendency**, **Dispersion**, **Coefficient of Variation** and **Standard Error**. Topics not included in the published test are hidden. The current class code and observation count are shown beside the list. Students can also type a **class code** to load a dataset published from another device. |
| **Class sync (Google Sheets)** | Optional: faculty publish each dataset to a Google Sheet through a Google Apps Script Web App. Every publish creates a sheet tab named after the class code (the Test ID), and students on any device load it with **Student → Load a class dataset**. The sheet also supplies the faculty’s saved-test list and each test’s selected topics/plots. Without a class sheet, faculty can still hand out the encrypted shareable link. |
| **Student Workspace** | Each module from the list opens as its own full-page workspace: the top **20%** shows the published raw dataset while students are reading it; from the class-interval step onward it switches to their **K** and **h**. The bottom **80%** holds the active module. The step-by-step flow covers reading the dataset, manually calculating X<sub>min</sub>, X<sub>max</sub>, range R, number of class intervals K (square-root method, K = &radic;n rounded to the nearest whole number) and class width h, then building inclusive or exclusive class intervals and producing a frequency distribution table. |
| **Unit I analysis modules** | Four modules alongside the frequency distribution: **Central Tendency** (mean, median, mode), **Dispersion** (min, max, range, variance, SD), **Coefficient of Variation** (CV % with interpretation) and **Standard Error** (SEM, sample versus population basis). Students calculate every value by hand and submit for automated evaluation; wrong answers receive a hint explaining the likely mistake, and each submission reveals the formulae with a step-by-step breakdown. Each module works from the raw observations or from the student's frequency distribution wherever that is mathematically applicable. |
| **Graph Generator** | Histogram, bar graph and frequency polygon generated from the student's own class intervals and frequencies, with full customisation. It is built into **step 6** of the frequency workspace; the next button leads to the export step. The graph PNG is downloaded from step 7. |
| **Session report (PDF or PNG)** | Step 7 shows the student-name field and both **Export PDF** and **Export PNG** buttons. Analysis-only tests show the same export controls at the end of the analysis module. The report contains the student name, **Test ID**, dataset, manual calculations, frequency table, every submitted analysis with answers, hints, formulae and working, plus the generated graph. PDF opens the print dialog; PNG opens a long image preview with Save/Share/Open. Nothing leaves the device. |
| **Clear Data** | A two-tap *Clear Data* option wipes saved answers and progress so a student can restart with the pushed dataset, while keeping the published dataset and faculty configuration. |

## Technology stack

- HTML5, CSS3, JavaScript (ES6+) — no build step, no framework
- Responsive, mobile-first custom stylesheet (no heavy UI dependency)
- PapaParse — CSV parsing *(added with the dataset module)*
- Custom lightweight canvas chart engine — histogram, bar graph, frequency polygon
- html-to-image — session report → PNG image (loaded on demand)
- LocalStorage — temporary session persistence
- Google Apps Script + Google Sheets — optional class sync (no build step)

## Colour palette

| Colour | Hex | Use |
|---|---|---|
| Ink Navy | `#17233B` | Primary text |
| Deep Blue | `#244C83` | Secondary headings |
| Cobalt Blue | `#3978C9` | Primary actions |
| Sky Blue | `#8DBBF0` | Chart highlights |
| Pale Blue | `#E8F0FA` | Cards and panels |
| Coral Red | `#F05B55` | Accent |
| Soft Coral | `#F6A09A` | Secondary accent |
| Warm Ivory | `#F7F5EF` | Main background |
| Pure White | `#FFFFFF` | Input fields and cards |
| Muted Slate | `#778397` | Secondary text, labels |

## Project structure

```text
biostatistics-simulator/
│
├── index.html
├── README.md
│
├── assets/
│   ├── css/
│   │   └── style.css
│   │
│   ├── js/
│   │   ├── app.js            # navigation, stepper, session persistence
│   │   ├── dataset.js        # dataset generation / upload / sharing
│   │   ├── cloud-config.js   # Google Apps Script Web App URL
│   │   ├── cloud.js          # class sync client (save / load by code)
│   │   ├── calculations.js   # student calculation checking  (Phase 3)
│   │   ├── intervals.js      # inclusive / exclusive classes (Phase 4)
│   │   ├── frequency.js      # frequency distribution table  (Phase 5)
│   │   ├── charts.js         # canvas chart engine           (Phase 6)
│   │   ├── graphs.js         # graph panel controls          (Phase 6)
│   │   ├── export.js         # PNG and CSV export            (Phase 8)
│   │   ├── faculty.js        # password gate + faculty config  (Phase 9)
│   │   ├── faculty-report.js # Faculty Copy answer sheet (PNG/PDF)
│   │   ├── analysis.js       # Unit I analysis modules (manual grading, hints)
│   │   └── pdf.js            # session report: PDF print + PNG image
│   │
│   ├── vendor/
│   │   ├── papaparse.min.js  # CSV parsing
│   │   ├── html-to-image.min.js # report HTML → PNG image
│   │   └── xlsx.full.min.js  # XLSX parsing (loaded on demand)
│   │
│   └── images/               # favicons, logo and source artwork
│
├── google-apps-script/
│   └── Code.gs               # Google Sheets backend for class sync
│
├── test-datasets/            # sample CSV files for trying the upload
│   ├── sample-single.csv
│   ├── sample-xy.csv
│   ├── sample-missing.csv
│   └── sample-stats.csv      # 12 values for the Unit I analysis modules
│
├── R-reference/
│   ├── histogram.R
│   ├── barplot.R
│   └── frequency_polygon.R
│
└── .nojekyll
```

## Development status

Development follows the phased sequence from the master specification. One phase is
completed and verified before the next begins.

- [x] **Phase 1** — Basic interface, responsive layout, navigation architecture
- [x] **Phase 2** — Dataset generation and CSV/XLSX upload, publishing and shareable links
- [x] **Phase 3** — Student calculation interface with validation, attempts and reveal controls
- [x] **Phase 4** — Inclusive/exclusive class interval configuration
- [x] **Phase 5** — Frequency distribution table with validation checklist
- [x] **Phase 6** — Histogram, bar graph and frequency polygon
- [x] **Phase 7** — Graph customisation
- [x] **Phase 8** — PNG and CSV export
- [x] **Phase 9** — Faculty configuration
- [x] **Phase 10** — Testing and GitHub Pages deployment
- [x] **Unit I extension** — analysis modules (central tendency, dispersion, CV, standard
  error) with manual grading, hints, formulae and step breakdowns, raw/grouped data
  sources, faculty module toggles, PDF/PNG session export and a clear-data option

## Running locally

No build step or server is required for basic use:

1. Clone or download this repository.
2. Open `index.html` in any modern browser.

To test through a local HTTP server (recommended, and required for some CSV/XLSX features):

```bash
# Python 3
python -m http.server 8000

# or Node.js
npx serve .
```

Then visit `http://localhost:8000`.

## Deployment to GitHub Pages

1. Create a new GitHub repository and push this project to the `main` branch:

   ```bash
   git init
   git add .
   git commit -m "Biostatistics practical simulator"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and the `/(root)` folder, then click **Save**.
5. Wait for the deployment to finish. The app will be available at:

   `https://<your-username>.github.io/<your-repo>/`

Notes:

- The project uses **relative file paths only**, so it works from any sub-path.
- The `.nojekyll` file prevents GitHub Pages from processing the site with Jekyll.
- All essential features run in the browser, so no server-side configuration is needed.
  The optional **Class sync** uses a Google Apps Script Web App (see above).

## Class sync with Google Sheets (optional)

By default a published dataset lives in the browser that published it. **Class sync**
stores it in a Google Sheet so students on other phones, tablets or laptops can load the
same dataset by typing a short class code.

### One-time setup

1. Create a new Google Sheet (for example `BIOSTAT class data`).
2. In the sheet, open **Extensions → Apps Script**.
3. Replace the contents of `Code.gs` with [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
4. Recommended: open **Project Settings → Script properties** and add
   `WRITE_KEY` with a long random phrase. This stops strangers who discover the Web App
   URL from overwriting datasets. Enter the same key once in **Faculty → Class sync →
   Server settings** (it is stored on that device only, never in the repository).
5. Click **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Authorise the script and copy the **Web app URL** (it ends in `/exec`).
7. Put that URL in `assets/js/cloud-config.js`:

   ```js
   window.BPS_CLOUD = {
     endpoint: 'https://script.google.com/macros/s/AKfy.../exec',
     writeKey: ''
   };
   ```

   Commit and push the change. This is the URL every student device uses.

**Updating an existing deployment:** paste the new `Code.gs`, then use
**Deploy → Manage deployments → edit the current deployment → Version: New version →
Deploy**. The `/exec` URL stays the same, so `cloud-config.js` does not need changing.
The saved-test list uses the `list` action in the current `Code.gs`; redeploy once after
updating an older deployment.

### Faculty workflow

1. Unlock the dashboard. **Saved tests** lists the test tabs already in the class sheet.
2. Press **Create new test**, choose the topics for this test and continue.
3. Generate a dataset (or upload a CSV/XLSX).
4. Choose which plots students should produce, if any. Plots are optional.
5. Press **Publish test code to students**.
6. The app shows the **class code** (the Test ID, e.g. `TEST001`) and creates the
   **Faculty Copy** panel. The copy contains the code, date, selected topics and the
   expected answers; download it as PNG or PDF.
7. The Google Sheet gets a new tab with the class code as its name. The selected topics
   and plots travel with the dataset so students on other devices see the same test.

### Student workflow

1. Open **Student**.
2. Under **Load a class dataset**, type the class code and press **Load**.
3. The dataset opens in the Frequency Distribution workspace with its Test ID visible.
   Modules and graph types not included in the test are hidden.

The code is not case-sensitive and the `TEST` prefix is optional, so `001` also works.
Codes run `TEST001`, `TEST002`, and so on. If two publishing devices pick the same
number, the sheet refuses to overwrite different data and the app automatically tries
the next code. Older long codes such as `TEST-NWBWJW` continue to load. Once loaded, the
dataset is kept on that device like any other published dataset.

### Notes and limits

- The Google Sheet stays private to the faculty Google account; students only read
  through the Web App.
- Google Sheets allows up to **200 tabs** per spreadsheet. Each publish uses one tab, so
  create a fresh spreadsheet each term.
- Publishing remains available without a class sheet; in that case use **Copy shareable
  link** to send the encrypted dataset URL.
- If the upload fails, the dataset is still published on the faculty device and the
  dashboard explains what to check (URL, access setting or write key).
- Apps Script free quotas are far above normal classroom use.

## R reference scripts

Equivalent R scripts (base R / ggplot2) are maintained under `R-reference/` for statistical
validation. They accept the same dataset and class intervals as the web application so that
the R and browser outputs follow identical statistical definitions.

## Licence

Intended for teaching and classroom practical exercises.
