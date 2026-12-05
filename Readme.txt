# Biostatistics Practical Simulator
## Master Development Specification

### 1. Project Overview

Develop a mobile-first, interactive web application designed to help postgraduate students learn and practise descriptive statistics, particularly frequency distribution and graphical representation of data.

The application will be hosted using GitHub Pages. It must therefore operate entirely on the client side without requiring a dedicated backend or database.

The primary objective is to simulate a biostatistics practical examination environment.

The application should allow faculty to provide datasets, students to calculate class intervals manually, and students to generate statistical graphs based on their calculated values.

### 2. Technology Stack

Use the following technologies:

- HTML5
- CSS3
- JavaScript (ES6+)
- Bootstrap 5 or an equivalent lightweight responsive framework.
- Plotly.js or another suitable JavaScript plotting library.
- PapaParse for CSV parsing.
- LocalStorage for temporary session persistence.

The application must be compatible with GitHub Pages.

Avoid unnecessary dependencies and frameworks that increase loading time.

Prioritise performance on mobile devices and slower internet connections.

### 3. Application Structure

Create three primary sections:

1. Faculty Dashboard
2. Student Workspace
3. Graph Generator

The interface should be clean, modern, academic and minimalistic.

Use a responsive layout that adapts to mobile phones, tablets and desktop screens.

Mobile devices must be treated as the primary design target.

---

# MODULE 1: DATASET GENERATION AND UPLOAD

### 1.1 Faculty Dataset Generator

Allow faculty to generate random datasets for students.

Dataset configuration should include:

- Dataset title.
- Number of observations.
- Minimum possible value.
- Maximum possible value.
- Variable name (X-axis).
- Optional second variable (Y-axis).
- Number of decimal places.
- Dataset type:
  - Continuous numerical data.
  - Discrete numerical data.
  - Paired X-Y observations.

Provide a Generate Dataset button.

The generated dataset should be displayed in a clean, readable table.

Allow faculty to regenerate the dataset.

### 1.2 Faculty Dataset Upload

Allow faculty to upload CSV or XLSX datasets.

Support:

- Single-column datasets.
- Two-column X-Y datasets.

Automatically detect column headers.

Allow faculty to assign:

- X-axis variable.
- Y-axis variable (optional).

Provide a preview before publishing the dataset.

### 1.3 Dataset Distribution

Provide two ways to distribute datasets:

- Display dataset directly on the student interface.
- Generate a shareable URL containing the dataset configuration and data.

Since the application will use GitHub Pages, implement URL-based dataset sharing without requiring a server.

Use appropriate encoding and ensure the URL does not become excessively long.

---

# MODULE 2: STUDENT WORKSPACE

This is the primary component of the application.

Students should receive a dataset and independently calculate the following:

A. Minimum value (Xmin)

B. Maximum value (Xmax)

C. Range (R)

D. Number of class intervals (K)

E. Class width (h)

### 2.1 Dataset Display

Display the dataset prominently.

For mobile devices:

- Use a vertically scrollable table.
- Avoid horizontal scrolling wherever possible.
- Provide a clear observation count.
- Allow students to expand the dataset if necessary.

### 2.2 Student Calculation Input

Provide individual input fields for:

- Minimum value.
- Maximum value.
- Range.
- Number of class intervals (K).
- Class width (h).

Students must enter these values manually.

Do not automatically calculate or reveal K and h.

Provide a Submit Calculations button.

### 2.3 Validation

Provide an optional faculty-controlled validation mode.

When enabled, compare student entries against the expected values.

Provide feedback such as:

- Correct.
- Incorrect.
- Recheck your calculation.

Do not reveal the correct answer immediately after an incorrect submission.

Allow faculty to configure whether students can retry.

---

# MODULE 3: CLASS INTERVAL CONFIGURATION

After entering K and h, students must construct their class intervals.

Provide two interval methods:

### 3.1 Inclusive Method

Allow students to construct inclusive class intervals.

Example:

10–19
20–29
30–39
40–49
50–59

The application must calculate frequencies using the correct inclusive interval boundaries.

For continuous data, implement appropriate class boundaries.

Example:

9.5–19.5
19.5–29.5
29.5–39.5

### 3.2 Exclusive Method

Allow students to construct exclusive class intervals.

Example:

10–20
20–30
30–40
40–50
50–60

Use the convention:

Lower boundary ≤ X < Upper boundary.

The final interval must include the maximum observation.

### 3.3 Interval Configuration Interface

Allow students to:

- Select inclusive or exclusive intervals.
- Enter the lower class limit.
- Enter the upper class limit.
- Edit individual class intervals.
- Add or remove intervals if permitted by faculty.

Generate a frequency distribution table after interval configuration.

The table should contain:

| Class Interval | Frequency | Midpoint |
|---|---:|---:|

Calculate frequencies automatically from the original dataset.

Validate that:

- All observations are accounted for.
- No observations are counted twice.
- There are no unintended gaps between intervals.
- The number of intervals corresponds to K.

Display warnings when the entered intervals are invalid.

---

# MODULE 4: GRAPH GENERATOR

Allow students to generate three types of graphs.

### 4.1 Histogram

Requirements:

- Adjacent bars without spacing.
- Correct class boundaries on the X-axis.
- Frequency on the Y-axis.
- Automatic frequency calculation.
- Customisable bar colours.
- Customisable border colours.
- Adjustable opacity.
- Optional grid lines.
- Adjustable axis limits.

The histogram must correctly represent continuous frequency distributions.

For unequal class widths, support frequency density rather than incorrectly plotting raw frequency as bar height.

### 4.2 Bar Graph

Requirements:

- Separate bars with visible spacing.
- Class intervals or categories on the X-axis.
- Frequency on the Y-axis.
- Customisable bar colours.
- Customisable border colours.
- Adjustable bar width.
- Optional data labels.

### 4.3 Frequency Polygon

Requirements:

- Plot class midpoints against frequencies.
- Connect observations using straight lines.
- Include optional starting and ending zero-frequency points.
- Customisable line colour.
- Adjustable line thickness.
- Customisable point markers.
- Optional grid lines.

---

# MODULE 5: GRAPH CUSTOMISATION

Provide a dedicated graph customisation panel.

Students should be able to modify:

### General Settings

- Graph title.
- X-axis title.
- Y-axis title.
- Font family.
- Font size.
- Background colour.
- Plot background colour.

### Colour Settings

- Primary graph colour.
- Secondary graph colour.
- Bar border colour.
- Line colour.
- Marker colour.
- Grid colour.

Provide a colour picker and a few predefined colour palettes.

### Axis Settings

- X-axis minimum and maximum.
- Y-axis minimum and maximum.
- Tick interval.
- Axis label rotation.
- Number formatting.

### Appearance

- Show/hide grid lines.
- Show/hide data labels.
- Show/hide legend.
- Adjust margins.
- Adjust graph dimensions.

All customisation controls must be accessible on mobile screens.

---

# MODULE 6: PNG EXPORT

Provide an Export Graph button.

Allow students to download their generated graphs as PNG images.

Requirements:

- High-resolution PNG export.
- Minimum export resolution of 1920 × 1080 pixels where appropriate.
- Preserve graph colours.
- Preserve axis labels.
- Preserve graph title.
- Avoid clipped labels and legends.
- Use a white background by default.

Also provide an option to download the frequency distribution table as CSV.

The downloaded graph should not contain application interface elements.

---

# MODULE 7: FACULTY CONTROLS

Provide a faculty configuration panel.

Faculty should be able to configure:

- Dataset title.
- Dataset.
- Student calculation validation.
- Inclusive/exclusive interval availability.
- Permitted graph types.
- Graph customisation permissions.
- Number of attempts.
- Whether the correct answers are revealed after submission.

Provide an option to create a new practical exercise.

Do not require faculty authentication in the initial version.

The application is intended primarily for classroom demonstrations and practical exercises.

---

# MODULE 8: USER INTERFACE AND DESIGN

The interface must be mobile-first.

### Design principles

1. Minimalistic academic design.
2. Clear typography.
3. High contrast.
4. Large touch-friendly buttons.
5. Simple navigation.
6. No unnecessary animations.
7. Fast loading.
8. Responsive charts.

### Suggested navigation

Home
|
Dataset
|
Calculations
|
Class Intervals
|
Frequency Table
|
Graph Generator
|
Export

On mobile devices, use a step-by-step interface rather than displaying every section simultaneously.

Provide a progress indicator showing the student's current stage.

Use collapsible sections where necessary.

The interface should work on:

- Android smartphones.
- iPhones.
- Tablets.
- Desktop browsers.

---

# MODULE 9: APPLICATION VALIDATION

Implement mathematical validation carefully.

Test the following scenarios:

1. Dataset containing integer values.
2. Dataset containing decimal values.
3. Dataset containing repeated observations.
4. Dataset containing negative values.
5. Dataset containing a single observation.
6. Dataset with an exact maximum value at a class boundary.
7. Dataset with unequal class intervals.
8. Dataset with missing observations.
9. Dataset with incorrectly entered K.
10. Dataset with incorrectly entered h.

Ensure that inclusive and exclusive intervals produce mathematically correct frequencies.

Do not silently discard observations.

Display meaningful error messages.

---

# MODULE 10: PROJECT STRUCTURE

Organise the application into modular files.

Suggested structure:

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
│   │   ├── app.js
│   │   ├── dataset.js
│   │   ├── calculations.js
│   │   ├── intervals.js
│   │   ├── frequency.js
│   │   ├── charts.js
│   │   ├── export.js
│   │   └── faculty.js
│   │
│   └── images/
│
├── R-reference/
│   ├── histogram.R
│   ├── barplot.R
│   └── frequency_polygon.R
│
└── .nojekyll
```

Keep the JavaScript modules independent and maintainable.

---

# MODULE 11: R REFERENCE SCRIPTS

Although the deployed application will use JavaScript for browser-based graph generation, maintain equivalent R scripts for statistical validation.

Use base R or ggplot2.

Provide separate scripts for:

1. Histogram.
2. Bar graph.
3. Frequency polygon.

The R scripts should accept the same dataset and class intervals used by the web application.

Ensure that the graph output from R and the web application follows the same statistical definitions.

Include comments explaining the plotting functions and relevant parameters.

---

# MODULE 12: DEPLOYMENT

The application must be deployable through GitHub Pages.

Requirements:

- No backend dependency.
- No database dependency.
- No API keys.
- Relative file paths.
- Compatible with GitHub Pages.
- All essential features should work after deployment.

Include deployment instructions in README.md.

Test the application locally before considering development complete.

---

# DEVELOPMENT INSTRUCTIONS

Follow these instructions throughout development:

1. Build the application incrementally.
2. Complete and test one module before proceeding to the next.
3. Do not create placeholder buttons that do nothing.
4. Ensure every implemented feature is functional.
5. Prioritise mobile usability over desktop aesthetics.
6. Avoid unnecessary libraries.
7. Keep the code modular and readable.
8. Handle invalid input gracefully.
9. Test all graph types using multiple datasets.
10. Ensure PNG export works on mobile browsers.

### Development sequence

Phase 1: Basic interface and responsive layout.

Phase 2: Dataset generation and CSV upload.

Phase 3: Student calculation interface.

Phase 4: Inclusive/exclusive class interval configuration.

Phase 5: Frequency distribution table.

Phase 6: Histogram, bar graph and frequency polygon.

Phase 7: Graph customisation.

Phase 8: PNG and CSV export.

Phase 9: Faculty configuration.

Phase 10: Testing and GitHub Pages deployment.

Do not attempt to implement everything in one step.

Begin with Phase 1, establish the application architecture, and proceed sequentially.

Before moving to the next phase, verify that the previous phase works correctly.

The final application should function as a complete, classroom-ready biostatistics practical simulator.