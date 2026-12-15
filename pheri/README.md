# Pheri Nepal (फेरि): early access marketplace (phase 1)

Second-hand marketplace for Nepal. Live at https://avinashdangol.github.io/pheri/

Plain HTML, CSS and JavaScript on GitHub Pages, with Supabase (free plan) for sign-in,
the database and photo storage. No build step.

What works in phase 1: sign up / sign in / password reset, seller profile with phone and
WhatsApp, listing items with up to 5 photos (resized in the browser), edit / mark sold /
delete, marketplace with category, city, search and sort, listing pages with seller contact
(signed-in members only), saved items, reports, an admin page, and a contact form that saves
to the database. Buyer protection, payments and delivery are still marked as planned.

Idea and concept: Avinash Dangol.

## Run it locally

Any static server works. From this folder:

```
python3 -m http.server 8080
# then open http://localhost:8080
```

or `npx serve .`. Opening `index.html` directly from disk also works.

## Database

`supabase/setup.sql` creates every table, security rule (row-level security), trigger and the
`listing-images` storage bucket. It is safe to run again. Admins are rows in `public.admins`
(see the comment at the end of the file).

## Folder structure

```
index.html                 Landing page (English text lives here, for SEO)
marketplace.html           Browse, filter, search, sort
listing.html?id=…          One listing: photos, details, seller contact, save, report
sell.html (?id=… to edit)  Create or edit a listing
account.html               Sign in / sign up / reset; my listings, saved, profile
admin.html                 Reports, listings moderation, contact messages
privacy.html, terms.html   Legal pages
assets/
  css/tokens.css           Design tokens: brand colours, fonts, spacing, radii, shadows
  css/base.css             Reset, typography, layout helpers
  css/components.css       Buttons, badges, cards, header, drawer, chips, product card, modal, form, toast
  css/sections.css         Landing page sections
  css/app.css              Styles for the app pages
  js/config.js             Supabase URL + publishable key, site URL, social links, default language
  js/core.js               Shared header/footer, sign-in state, helpers, listing card
  js/home.js, marketplace.js, listing.js, sell.js, account.js, admin.js   One script per page
  vendor/supabase-2.119.2.js   Supabase client (pinned copy)
  js/i18n.js               English/Nepali switch (data-i18n="key")
  js/locales/en.js, ne.js  Strings (ne.js has every page string in Nepali)
  js/data/products.js      Sample products and categories (demo data)
  img/                     Logo, favicon, product illustrations (SVG)
```

## Before a wider launch

- Turn email confirmation back on in Supabase (Authentication -> Sign In / Providers -> Email)
  and add a custom SMTP sender (for example Resend's free plan), because Supabase's built-in
  sender only sends a few emails per hour.
- Add `contactEmail` and `social` links in `assets/js/config.js`.
- Have the privacy policy and terms checked for Nepal.

## Design system rules

- Change colours, fonts, spacing, radii and shadows only in `tokens.css`.
- Use the existing components (`.btn`, `.card`, `.badge`, `.chip`, `.product`, `.field`, `.notice`) for new pages.
- Every new piece of text gets a `data-i18n` key and a Nepali entry in `ne.js`.

## Honest labelling

Marketplace listings are samples. Buyer protection, payments and delivery are marked as planned.
Partner names (eSewa, Khalti, Fonepay, ConnectIPS, Pathao, Nepal Can Move, Upaya, Pick n Drop) are shown as planned or under consideration, not as partners.

## Next stages (not built yet)

The structure is ready for: user accounts (buyer/seller), listings with images, product detail pages,
search/filters, seller dashboard, favourites synced to an account, cart and checkout, messaging,
notifications, payments, delivery tracking, verification, ratings and reviews.
A likely path is moving to a component framework (for example Next.js or Astro) once a backend is
added, reusing `tokens.css` and the locale files as they are.
