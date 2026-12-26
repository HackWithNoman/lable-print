# Parcel Label Printer

A simple browser-based tool for creating and printing **2in × 3in parcel stickers**. Paste an order message, let it auto-fill the parcel ID and note, add it to the queue, then print or download as PDF.

**Live:** Host it as a static site — no build step required.

## Features

- **Paste & Parse** — paste a raw order message and the parser extracts the parcel ID (SF-ID) and note (converts Bengali digits, skips phone numbers).
- **Manual entry** — or type the Parcel ID / Note directly.
- **Merchant ID** — set once, saved automatically, reused for every parcel.
- **Print queue** — preview all queued stickers with per-label Print / Delete, inline note editing, and Clear All.
- **Print** — one 2in × 3in sticker per page (browser print dialog).
- **Download PDF** — export the whole queue as a multi-page PDF matching the printed output.
- **Auto-save** — queue and merchant ID persist in `localStorage`.
- **Mobile friendly** — responsive single-column layout on phones.

## Usage

1. Open `index.html` (or serve the folder with any static host).
2. Paste an order message → **Parse into form** (or fill manually).
3. **Add Order** to queue stickers.
4. **Print All Labels** or **Download PDF**.

## Project Structure

```
index.html   # Markup — toolbar, order form, queue preview, modal, footer
styles.css   # All styles (screen + print rules, @page size)
app.js       # Application logic (parsing, rendering, events, PDF export)
```

## Tech

- [Tailwind CSS](https://cdn.tailwindcss.com) (CDN)
- [JsBarcode](https://github.com/lindell/JsBarcode) — CODE128 barcodes
- [qrcodejs](https://github.com/davidshimjs/qrcodejs) — QR codes
- [html2canvas](https://github.com/niklasvh/html2canvas) + [jsPDF](https://github.com/parallax/jsPDF) — PDF export
- Google Fonts: Inter + Noto Sans Bengali

All dependencies load from CDN — everything else is plain HTML/CSS/JS.

## Hosting

Deploy the folder as-is to any static host (GitHub Pages, Netlify, Vercel, Cloudflare Pages). `index.html` is the entry point.

## Credits

Built by [HackWithNoman](https://github.com/HackWithNoman/)
