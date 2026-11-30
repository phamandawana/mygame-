# Class Hours

A phone-friendly app for logging classes taught at each daycare and seeing
monthly teaching hours. It replaces the hand-made monthly spreadsheet
(place · 수업시간 · 횟수 · 시간(분) · Total).

## Tabs
- **Log (수업 기록)** – pick a date; the places scheduled on that weekday show
  as one-tap buttons. "Add other / several classes" adds any place, any length,
  and several classes at once (e.g. 3 × 한솔). Logged classes for the month are
  listed below and can be deleted.
- **Month (월별 합계)** – the spreadsheet view: each place with class length,
  number of classes and minutes, plus total minutes, hours, classes and places.
  "Export month" downloads a CSV in the same layout as the original sheet
  (opens in Excel, Korean included), followed by the list of every class.
- **History (기록)** – a bar chart of hours per month (tap a bar to open that
  month), and a table of hours per place for each month of the chosen year.
  "Export all classes" downloads every logged class.
- **Places (설정)** – teacher name, the places with their weekday and usual
  class length (pre-filled from Judith's sheet), and backup / restore.

## Data
Everything is saved in the browser on the device (localStorage). Use
**Download backup** now and then, and **Restore backup** to move the data to
another phone or browser.

## Running it
Plain HTML/JS, no build step. With GitHub Pages enabled for this repository
it is at `<pages-url>/hours/`. Open it in Chrome or Safari and use
**Add to Home screen** to install it; it also works offline.
