# tonychen.cc

Tony Chen's personal site. Plain HTML, CSS and JS served by GitHub Pages, no build step.

## Where things are

```
.
├── index.html            Home         (tonychen.cc/)
├── projects.html         Projects     (/projects)
├── resume.html           Resume       (/resume)
├── fun.html              Fun          (/fun: hand pendulum + playlist)
├── contact.html          Contact      (/contact)
├── pendulum.html         old link, redirects to /fun#pendulum
├── playlist.html         old link, redirects to /fun#playlist
├── Tony_Chen_Resume.pdf  resume download (kept at the root so old links still work)
├── favicon.svg
├── CNAME                 custom domain for GitHub Pages
├── assets/
│   ├── css/              stylesheets (style.css is shared; the rest are per page or per feature)
│   ├── js/               scripts (site.js is shared; lanterns, transitions, deck, pendulum, ...)
│   ├── fonts/            self-hosted EB Garamond
│   ├── img/              photos (WebP 480/720/960 + JPG originals) and the resume SVG
│   └── docs/             resume .docx source
└── tools/
    └── resume-svg.sh     remakes assets/img/resume-DATE.svg from the PDF
```

Pages stay at the root so the clean URLs (/projects, /fun, ...) keep working.

When a CSS or JS file changes behavior, give it a new file name (e.g. lanterns-v8.js)
rather than a `?v=` query string; the custom domain served empty files for `?v=` URLs.
