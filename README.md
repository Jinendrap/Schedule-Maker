# Schedule Maker

Turn a college master timetable into your own personal weekly schedule.
Upload the timetable, pick your division, Major and Minor, and the app works out
the rest: which subjects are core, which are electives, which specialisation each
elective belongs to, and a combination of sections with no clashes.

Everything runs in the browser. Your file is never uploaded to a server.

## What it does

- Reads **Excel (.xlsx), CSV, PDF** and **images** of a timetable
- Detects core subjects and electives automatically, and matches electives to Major/Minor
- Picks a clash-free combination of sections and lets you browse the others (`1/5`, `2/5`, ...)
- Shows the classroom for every class
- Works on phones: no sideways scrolling, day-by-day view on small screens

## Screenshots

### Home
Pick a field to preview, or click the centre to start. The bubbles orbit slowly and a short intro plays once.

![Home](docs/screenshots/01-home.png)

### Upload and select
Drop any timetable (Excel, CSV, PDF or a picture), then choose a division, Major and Minor. The lists come from the file you uploaded.

![Upload](docs/screenshots/02-upload.png)
![Choosing a Major](docs/screenshots/03-select-majors.png)
![Selections made](docs/screenshots/04-select-ready.png)

### Your timetable
Full width, with the classroom on every class. Prev and Next browse the combinations without clashes.

![Timetable](docs/screenshots/05-timetable.png)
![Another combination](docs/screenshots/07-next-combination.png)

Your courses are listed underneath. Change a section, remove a course, or switch to the list view.

![Courses](docs/screenshots/06-courses.png)
![List view](docs/screenshots/08-list-view.png)

### Works for other colleges
A plain list of subjects with sections, from a different college, sorted into many more specialisations.

![Another college](docs/screenshots/10-another-college.png)

### Menu
The menu also holds the theme switch: Dark (default), Light, or Auto (follows the device). The choice is remembered in the browser.

![Menu](docs/screenshots/09-menu.png)

### Light theme
![Light home](docs/screenshots/11-light-home.png)
![Light select](docs/screenshots/12-light-select.png)
![Light timetable](docs/screenshots/13-light-timetable.png)
![Light menu](docs/screenshots/14-light-menu.png)

### On a phone
No sideways scrolling: the timetable becomes a day-by-day list.

| Home | Select | Timetable | Day by day | Courses | Light |
| --- | --- | --- | --- | --- | --- |
| ![](docs/screenshots/m1-home.png) | ![](docs/screenshots/m2-select.png) | ![](docs/screenshots/m3-timetable.png) | ![](docs/screenshots/m4-agenda.png) | ![](docs/screenshots/m5-courses.png) | ![](docs/screenshots/m6-light-agenda.png) |

## Run it on your computer

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run dev        # opens a local copy at http://localhost:5173
```

## Put it online (Vercel)

1. Push this folder to a GitHub repository.
2. On [vercel.com](https://vercel.com) choose **Add New > Project** and pick the repository.
3. Leave the settings as they are (Framework: Vite, Build Command: `npm run build`, Output: `dist`) and press **Deploy**.

Netlify works the same way: build command `npm run build`, publish directory `dist`.
`vercel.json` and `public/_redirects` send unknown addresses to the app's own 404 page.

## The look and the motion

The design follows the "Mila Stone" Framer template: black page, huge uppercase titles, hairline
dividers, square markers, grain, sharp corners (32px rounding only on hover). The template gets its
colour from photographs; here the same colours (cobalt, moss green, violet, teal, sky blue, rose,
orange and silver) colour the home bubbles and the timetable cards (Core blue, Major green,
Minor violet). There is a dark theme (default) and a light theme, switched from the menu.

All colours (both themes), fonts and the type scale are in `src/theme.css`. Layout and components are in
`src/styles.css`. To apply a new design, change `theme.css` first.

Animations (all in `src/motion.js` and `src/gallery.js`, all switched off for visitors who ask their
device for reduced motion):

- Intro loader: the name in the middle, a number counting to 100, then the curtain lifts
- Orbiting bubble gallery on the home page (turns slowly, stops on hover, filters re-stage the bubbles)
- Smooth wheel scrolling
- Titles that rise out of a mask, panels that open like a shutter, cards that open row by row
- Text scramble on buttons and links, letter roll on large links and the menu
- Menu panel and animated dropdowns
- Rotating wireframe globe on the 404 page

## Project layout

| File | What it holds |
| --- | --- |
| `src/core.js` | Timetable logic: reading layouts, core/elective detection, specialisation catalogue, clash and combination search |
| `src/readers.js` | File readers: Excel, CSV, PDF (finds the table's grid lines), image OCR |
| `src/main.js` | Screens, state and events |
| `src/motion.js` | Animations: scroll, reveals, scramble, roll, grain, clock, globe, dropdowns, menu |
| `src/gallery.js` | Home bubble gallery and the intro loader |
| `src/theme.css` | Colours, fonts, radii |
| `src/styles.css` | Layout and responsive rules |
| `scripts/copy-ocr.mjs` | Copies the OCR engine into `public/ocr` before every dev/build run |

## Specialisations

The tool is not tied to one college. `src/core.js` holds a catalogue of about 35 specialisations
(management, finance, data, technology, science, arts, design) with the words that identify their
subjects. Each subject is matched to the specialisation(s) whose words fit it best. Subjects the
catalogue cannot place are grouped by a word they share, and in the "How subjects were sorted" panel
anyone can move a subject, change core/elective, or add their own specialisation. To add names for
good, add a line to the `RAW` list at the top of that section.

## Reading images

Pictures and scanned PDFs are read with [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)
(PP-OCRv4 models run through ONNX Runtime Web via `@gutenye/ocr-browser`). Everything runs in the
browser and is served by the site itself, so nothing is uploaded. When the table has drawn borders it
is read cell by cell. The first picture takes longer because about 30 MB of OCR files are downloaded
once. The Excel or PDF file is always more reliable and much faster than a picture.

## Tech

Vite, plain JavaScript, SheetJS (`xlsx`), `pdfjs-dist`, PaddleOCR with `onnxruntime-web`, `morphdom`, Geist (via Fontsource).
