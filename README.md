# Closet

Browse your own clothes like a store, and get outfits for the weather and what's on your calendar. It runs on your Mac.

![The closet, with sample clothes](docs/closet.png)
![Outfits for a wedding, with sample clothes](docs/outfits.png)

## Install

1. Download [Closet-arm64.dmg](../../releases/latest/download/Closet-arm64.dmg), open it, and drag **Closet** to Applications, replacing the old copy if you have one. It needs a Mac with Apple silicon.
2. Open Closet. macOS will say it can't verify the app, because it isn't signed with a paid Apple developer account. Click **Done**.
3. Go to **System Settings > Privacy & Security**, scroll down, and click **Open Anyway** next to Closet. You only do this once.

## Updates

Closet checks this page for a new version when it opens and every six hours. It downloads the version in the background, checks it, and puts it in when you quit. **Settings** shows what's new. Each update is the whole app, about 300 MB.

Updating only replaces the app. Your clothes, photos and settings live in a separate folder, and it doesn't touch them.

## Use

- **Add** clothes from photos (one or a batch, iPhone photos included), a photo of a tag, or a link to the product page. The type, use, color and pattern are filled in from the photo; size and brand need the tag or link. Check the details, then save. It can mix up lookalikes, such as a sweater and a sweatshirt.
- **Closet** filters by category, type, color, size, use, brand, material, pattern, fit and your own tags.
- **Cologne** is a shelf of its own, filtered by scent, use, brand and size. Outfits include one that suits the occasion and the weather.
- **Outfits** suggests looks for an occasion, a calendar event or a day this week. Set your city and paste a private calendar link in **Settings**.
- **Ask** in the box on the Outfits page: "dinner tonight" or "wedding on Saturday" gives looks for that plan, and "pack for 5 days in Paris" gives a packing list and an outfit a day from as few pieces as it can. "Do I own white sneakers?" works there and in Search. It looks for words it knows, so keep it short.
- **Love**, **Wear** and **Not for me** teach it your taste. **Style** shows gaps in your closet and which basics would go into the most outfits, what it has picked up, and the styling rules it starts from, with sources.

## Use it on your iPhone

1. On the Mac, open **Settings** and click **Connect a phone**. If macOS asks whether Closet may accept incoming connections, allow it.
2. Scan the code with the iPhone camera and open the link in Safari. Tap **Share**, then **Add to Home Screen** to keep it like an app.
3. Tap **Scan** to open the camera. Take the piece, tap **Scan** again for its tag, check the details, and save. Closet tells pieces and tags apart by the words in the photo. **Add** takes photos from your library, tags and links.

What you add lands in the closet on your Mac, and changes on either one show up on the other.

The phone talks directly to the Mac, with nothing in the cloud. That means Closet has to be open, the Mac awake, and both on the same Wi-Fi. The connection is protected by the secret code but not encrypted, so use it on your home Wi-Fi.

<img src="docs/phone.png" width="260" alt="The closet on an iPhone, with sample clothes">

## What uses AI and what doesn't

Two image models run when you add a photo: one fills in the piece's type and pattern, the other removes the background. They ship inside the app and run on your Mac, so photos aren't sent anywhere and there's nothing to pay per photo. Others trained them, and not on your photos ([details](model/README.md)).

Everything else is plain rules. Search, filters and the box on the Outfits page match words and tags (`lib/ask.js`). Outfits are scored by published styling rules (`lib/outfits.js`) plus a small statistical weight for each color, piece and pairing you react to. Tags are read by Tesseract, a text scanner bundled in the app. Nothing calls an online AI service.

Your closet, photos and reactions stay in `~/Library/Application Support/Closet/closet`. The app goes online only for the forecast and city search (Open-Meteo), the place you're packing for, your calendar link, product links you paste, and new versions from GitHub.

## Develop

```
npm install
npm start        # run it
npm test         # rules, tag reading, calendar
npm run dist     # build the .dmg (on a Mac)
```

To publish an update, put its patch notes in `NOTES.md`, one `- ` line each, and push to `main`. GitHub builds the app, tests it, updates the previous release to it with clothes saved, and only then publishes it. Pushing anything else publishes nothing, and **Run workflow** on the [builds page](../../actions/workflows/release.yml) builds and tests without publishing, unless you tick **Publish**.
