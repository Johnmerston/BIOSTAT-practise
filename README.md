# Biostatistics

A mobile-first, interactive web application — **Built by JM** — that helps postgraduate
students learn and practise descriptive statistics: frequency distribution, graphical
representation of data, and the Unit I analysis measures (central tendency, dispersion,
coefficient of variation and standard error), in an environment that simulates a
biostatistics practical examination.

The application runs **entirely on the client side**: no backend, no database, no API keys.
It is designed to be hosted on **GitHub Pages**.

## Features

| Section | Description |
|---|---|
| **Home** | The site always opens on a landing page with two choices: **Faculty** and **Student**. Each opens as a full page without the site banner, and a back-to-home button is always one tap away. A small **Mobile / Desktop** switch at the bottom-right lets phone users request the full desktop layout; the choice is remembered. Shared dataset links also land here, with a note that the dataset is ready. |
| **Faculty Dashboard** | Password-protected: generate random datasets, upload CSV/XLSX files, configure exercise settings and distribute datasets to students (via direct display or a shareable URL). Every published test set receives a short **Test ID** (for example `TEST-7K3Q9M`) so faculty and students can confirm they are working on the same practical. Only devices that have entered the faculty password stay unlocked. Faculty can enable or disable each Unit I analysis module individually. |
| **Student module menu** | The Student page lists every practical vertically, from **Frequency Distribution** through **Central Tendency**, **Dispersion**, **Coefficient of Variation** and **Standard Error**. The current Test ID and observation count are shown above the list. |
| **Student Workspace** | Each module from the list opens as its own full-page workspace: the top **20%** shows the published raw dataset in a single row that scrolls left to right, and the bottom **80%** holds the active module. The step-by-step flow covers reading the dataset, manually calculating X<sub>min</sub>, X<sub>max</sub>, range R, number of class intervals K (square-root method, K = &radic;n rounded to the nearest whole number) and class width h, then building inclusive or exclusive class intervals and producing a frequency distribution table. |
| **Unit I analysis modules** | Four modules alongside the frequency distribution: **Central Tendency** (mean, median, mode), **Dispersion** (min, max, range, variance, SD), **Coefficient of Variation** (CV % with interpretation) and **Standard Error** (SEM, sample versus population basis). Students calculate every value by hand and submit for automated evaluation; wrong answers receive a hint explaining the likely mistake, and each submission reveals the formulae with a step-by-step breakdown. Each module works from the raw observations or from the student's frequency distribution wherever that is mathematically applicable. |
| **Graph Generator** | Histogram, bar graph and frequency polygon generated from the student's own class intervals and frequencies, with full customisation and PNG/CSV export. It opens from the Graph Generator step of the frequency distribution rather than from a separate top-level page. |
| **Session report (PDF)** | One click asks for the student's name, then compiles the whole work session — student name, **Test ID**, dataset, manual calculations, frequency table, every submitted analysis with answers, hints, formulae and working, plus the plots — into a print view; the browser's *Save as PDF* produces the file. Nothing leaves the device. |
| **Start fresh** | A two-click *clear my work* option wipes saved answers and progress so a student can restart with the pushed dataset, while keeping the published dataset and faculty configuration. |

## Technology stack

- HTML5, CSS3, JavaScript (ES6+) — no build step, no framework
- Responsive, mobile-first custom stylesheet (no heavy UI dependency)
- PapaParse — CSV parsing *(added with the dataset module)*
- Custom lightweight canvas chart engine — histogram, bar graph, frequency polygon
- LocalStorage — temporary session persistence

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
│   │   ├── calculations.js   # student calculation checking  (Phase 3)
│   │   ├── intervals.js      # inclusive / exclusive classes (Phase 4)
│   │   ├── frequency.js      # frequency distribution table  (Phase 5)
│   │   ├── charts.js         # canvas chart engine           (Phase 6)
│   │   ├── graphs.js         # graph panel controls          (Phase 6)
│   │   ├── export.js         # PNG and CSV export            (Phase 8)
│   │   ├── faculty.js        # password gate + faculty config  (Phase 9)
│   │   ├── analysis.js       # Unit I analysis modules (manual grading, hints)
│   │   └── pdf.js            # full-session PDF/print report
│   │
│   ├── vendor/
│   │   ├── papaparse.min.js  # CSV parsing
│   │   └── xlsx.full.min.js  # XLSX parsing (loaded on demand)
│   │
│   └── images/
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
  sources, faculty module toggles, full-session PDF export and a clear-cache option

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

## R reference scripts

Equivalent R scripts (base R / ggplot2) are maintained under `R-reference/` for statistical
validation. They accept the same dataset and class intervals as the web application so that
the R and browser outputs follow identical statistical definitions.

## Licence

Intended for teaching and classroom practical exercises.
