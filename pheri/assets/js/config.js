/* ==========================================================================
   Pheri Nepal site configuration
   Edit these values only. Nothing here is secret: this file is public.
   Leave a value empty ("") until the real one exists; the page then shows
   an honest "coming soon" state instead of a fake address or dead link.
   ========================================================================== */
window.PHERI_CONFIG = {
  /* Supabase project (database, sign-in, photo storage).
     The publishable key is meant to be public: security comes from the
     row-level security rules in supabase/setup.sql. Never put the secret key here. */
  supabaseUrl: "https://krijebtagzmsfifecbkr.supabase.co",
  supabaseKey: "sb_publishable_lX5DyO-_-81pDoXzw_Sqag_adzKpBlZ",

  /* Public address of the site, used in sign-up and password-reset emails. */
  siteUrl: "https://avinashdangol.github.io/pheri/",

  /* Official contact details. Example format: "hello@example.com", "+977 98XXXXXXXX" */
  contactEmail: "",
  contactPhone: "",

  /* Optional: an HTTPS endpoint that accepts the contact form as JSON (POST).
     Leave empty for now. When set, the form posts here instead of using email. */
  formEndpoint: "",

  /* Social profiles. Only links with a URL are shown. */
  social: {
    facebook: "",
    instagram: "",
    tiktok: "",
    linkedin: ""
  },

  /* "en" or "ne". A visitor's own choice is remembered and wins over this. */
  defaultLang: "en"
};
