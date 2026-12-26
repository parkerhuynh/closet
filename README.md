# Closet

Browse your own clothes like a store, and get outfits for the weather and what's on your calendar. It runs on your Mac.

![The closet, with sample clothes](docs/closet.png)
![Outfits for a wedding, with sample clothes](docs/outfits.png)

## Install

1. Download `Closet-arm64.dmg` from the [latest release](../../releases/latest), open it, and drag **Closet** to Applications. It needs a Mac with Apple silicon.
2. Open Closet. macOS will say it can't verify the app, because it isn't signed with a paid Apple developer account. Click **Done**.
3. Go to **System Settings > Privacy & Security**, scroll down, and click **Open Anyway** next to Closet. You only do this once.

## Use

- **Add** clothes from photos (one or a batch, iPhone photos included), a photo of a tag, or a link to the product page. Check the details, then save. The app can't tell a shirt from a sweater in a photo, so pick the type yourself unless the file name, tag or link says it.
- **Closet** filters by category, type, color, size, use, brand, material, pattern, fit and your own tags.
- **Outfits** suggests looks for an occasion, a calendar event or a day this week. Set your city and paste a private calendar link in **Settings**.
- **Love**, **Wear** and **Not for me** teach it your taste. **Style** shows what it has picked up and the styling rules it starts from, with sources.

## How it works without AI

Search and filters are plain text and tag matching. Outfits are scored by published styling rules (`lib/outfits.js`) plus a small statistical weight for each color, piece and pairing you react to. Tags are read by Tesseract, a text scanner bundled in the app. Nothing calls an AI service.

Your closet, photos and reactions stay in `~/Library/Application Support/Closet/closet`. The app goes online only for the forecast and city search (Open-Meteo), your calendar link, and product links you paste.

## Develop

```
npm install
npm start        # run it
npm test         # rules, tag reading, calendar
npm run dist     # build the .dmg (on a Mac)
```

Pushing a tag like `v1.0.1` builds, tests and publishes a new download.
