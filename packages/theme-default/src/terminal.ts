/**
 * The `terminal` look (appearance.look): every page in one monospace face on a flat
 * background. Three tones (background, ink, dim), structure from hairline rules and
 * brackets, square corners, no gradients, glow or shadows. It only overrides the default
 * stylesheet, so both looks share one markup. No font is downloaded unless
 * appearance.fontStylesheet names one.
 */
const T = ':root[data-look="terminal"]';

const dark = `--bg: #000000; --panel: #000000; --surface: #0b0b0a; --surface-2: #161615; --fg: #e8e6e1; --fg-2: #e8e6e1; --muted: #8b8b87; --faint: #8b8b87;
  --line: #2a2a28; --line-2: #3a3a37; --btn: #e8e6e1; --btn-ink: #000000; --btn-hover: #ffffff; --header: #000000; --code: #0b0b0a;
  --mark: rgba(232, 230, 225, 0.28); --callout: #0b0b0a; --callout-line: #3a3a37; color-scheme: dark;`;

export const terminalCss = `
/* ============================================================ the terminal look */
${T} {
  --bg: #f4f2ed; --panel: #f4f2ed; --surface: #ebe9e3; --surface-2: #e2e0d9; --fg: #161614; --fg-2: #161614; --muted: #6b6b66; --faint: #6b6b66;
  --line: #d9d7d0; --line-2: #c4c2ba; --btn: #161614; --btn-ink: #f4f2ed; --btn-hover: #000000; --header: #f4f2ed; --code: #ebe9e3;
  --mark: rgba(22, 22, 20, 0.2); --callout: #ebe9e3; --callout-line: #c4c2ba;
  --pill: none; --shadow: none; --glow: none; --card: none; --title-fade: var(--fg); --frame-glow: transparent; --mark-glow: transparent;
  --radius: 2px; --measure: 70ch; --wide: 1240px; --gutter: 1rem;
  --font: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  --mono: var(--font);
  color-scheme: light;
}
${T}[data-theme="dark"] { ${dark} }
@media (prefers-color-scheme: dark) { ${T}:not([data-theme]) { ${dark} } }

${T} body { font: 400 15px/1.7 var(--font); font-variant-ligatures: none; text-rendering: auto; }
${T} *, ${T} *::before, ${T} *::after { border-radius: 0 !important; box-shadow: none !important; text-wrap: wrap; }
${T} ::selection { background: var(--fg); color: var(--bg); }
${T} :focus-visible { outline: 1px solid var(--fg); outline-offset: 2px; }
@media (min-width: 700px) { ${T} { --gutter: clamp(2rem, 5vw, 4rem); } }
${T} .wrap { padding: 0 var(--gutter); }
${T} .page { background: none; }

/* every title is plain ink: no gradient text */
${T} .hero-title, ${T} .post-title, ${T} .list-title, ${T} .masthead-name, ${T} .masthead-kind, ${T} .feature-title a {
  background: none; -webkit-background-clip: border-box; background-clip: border-box; color: var(--fg); -webkit-text-fill-color: currentColor;
}

/* ------------------------------------------------------------ header: bracket links on one rule */
${T} .site-header, ${T}.js .site-header:not(.is-scrolled), ${T}.js .site-header.is-scrolled {
  background: var(--bg); border-bottom: 0; backdrop-filter: none; -webkit-backdrop-filter: none; transition: none;
}
${T} .bar { position: relative; height: 64px; gap: 3ch; }
/* the rule under the header is as wide as the text column, not the gutters */
${T} .bar::after { content: ""; position: absolute; left: var(--gutter); right: var(--gutter); bottom: 0; height: 1px; background: var(--line-2); }
${T} .brand { font-size: 15px; letter-spacing: 0; gap: 1ch; }
${T} .brand img { height: 22px; }
${T} .nav { gap: 1ch; margin-left: auto; }
${T} .actions { margin-left: 0; gap: 1ch; }
${T} .nav-link, ${T} .dd-trigger, ${T} .topic, ${T} .foot-legal a, ${T} .chip {
  padding: 0; gap: 0; border: 0; background: none; font: inherit; color: var(--fg); text-transform: lowercase; transition: none;
}
${T} .nav-link::before, ${T} .dd-trigger::before, ${T} .topic::before, ${T} .foot-legal a::before, ${T} .chip::before { content: "["; }
${T} .nav-link::after, ${T} .dd-trigger::after, ${T} .topic::after, ${T} .foot-legal a::after, ${T} .chip::after { content: "]"; }
${T} .nav-link:hover, ${T} .nav-link:focus-visible, ${T} .nav-link[aria-current="page"], ${T} .dd-trigger:hover, ${T} .dd:focus-within .dd-trigger,
${T} .dd:hover .dd-trigger, ${T} .topic:hover, ${T} .topic:focus-visible, ${T} .topic[aria-current="page"], ${T} .foot-legal a:hover, ${T} .chip:hover {
  background: var(--fg); color: var(--bg); outline: none;
}
${T} .dd-trigger .icon { display: none; }
${T} .dd-panel { left: 0; top: calc(100% + 10px); gap: 0; padding: 0.5rem; background: var(--bg); border: 1px solid var(--line-2); transition: none; }
${T} .dd-heading { margin: 0.4rem 0.6rem; font-size: 0.8rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
${T} .dd-item { padding: 0.5rem 0.6rem; gap: 0; }
${T} .dd-item:hover, ${T} .dd-item:focus-visible { background: var(--fg); }
${T} .dd-item:hover *, ${T} .dd-item:focus-visible * { color: var(--bg); border-color: var(--bg); }
${T} .dd-icon { display: none; }
${T} .dd-label { font-size: 15px; font-weight: 500; }
${T} .dd-desc { font-size: 0.87rem; line-height: 1.6; }
${T} .badge { font-size: 0.72rem; font-weight: 400; letter-spacing: 0.14em; padding: 0 0.5ch; border-color: var(--line-2); }
${T} .icon-btn { width: auto; height: auto; padding: 2px; border: 0; color: var(--fg); transition: none; }
${T} .icon-btn:hover, ${T} .icon-btn:focus-visible { background: var(--fg); color: var(--bg); }
${T} .search-trigger { display: inline-flex; align-items: center; white-space: nowrap; padding: 0; gap: 0; border: 0; font-size: 15px; color: var(--fg); text-transform: lowercase; }
${T} .search-trigger .icon { display: none; }
${T} .search-trigger::before { content: "["; }
${T} .search-trigger::after { content: "]"; }
${T} .kbd-hint { display: inline-flex; gap: 1ch; }
${T} kbd { font: inherit; padding: 0; border: 0; background: none; color: inherit; opacity: 0.6; }

/* the two kinds of button: outlined, and filled for the main action */
${T} .btn { height: auto; padding: 0.7rem 1.1rem; border: 1px solid var(--fg); background: transparent; color: var(--fg); font: inherit; font-weight: 500; line-height: 1; transition: none; opacity: 1; }
${T} .btn:hover, ${T} .btn:focus-visible { background: var(--fg); color: var(--bg); opacity: 1; outline: none; }
${T} .btn-primary { background: var(--btn); color: var(--btn-ink); }
${T} .btn-primary:hover, ${T} .btn-primary:focus-visible { background: var(--btn-hover); border-color: var(--btn-hover); color: var(--btn-ink); }
${T} .bar .btn { padding: 0.5rem 0.9rem; }
${T} .menu-panel { top: 64px; max-height: calc(100vh - 64px); padding: 0.5rem 1rem 1.5rem; }
${T} .menu-panel a { padding: 0.6rem 0; font-size: 15px; color: var(--fg); text-transform: lowercase; }
${T} .menu-panel .menu-heading { margin: 1rem 0 0; font-size: 0.8rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
${T} .menu-panel .menu-actions .btn { text-transform: none; }

/* ------------------------------------------------------------ labels and small text */
${T} .eyebrow, ${T} .list-kind, ${T} .feature-kicker, ${T} .section-title, ${T} .share-label, ${T} .search-label, ${T} .foot-col h2 {
  font-size: 0.8rem; font-weight: 400; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted);
}
${T} .meta, ${T} .list-count, ${T} .byline, ${T} .signup-note, ${T} .feature-meta { font-size: 0.87rem; color: var(--muted); }
${T} .spark { display: none; }

/* ------------------------------------------------------------ front page */
${T} .masthead { padding: clamp(2.5rem, 9vh, 5.5rem) 0 0; text-align: left; }
${T} .masthead-title { font-size: clamp(2.5rem, 1.6rem + 3vw, 3.25rem); line-height: 1.2; font-weight: 500; letter-spacing: -0.01em; }
${T} .masthead-mark { display: none; }
${T} .masthead-name, ${T} .masthead-kind { padding: 0; font-weight: 500; letter-spacing: -0.01em; }
${T} .masthead-kind { color: var(--muted); }
${T} .masthead-tagline { margin: 0.5rem 0 0; max-width: 70ch; font-size: 15px; line-height: 1.7; letter-spacing: 0; color: var(--muted); }
${T} .masthead + .feature-hero { padding-top: 3rem; }
${T} .feature-hero { padding: 3rem 0 0; text-align: left; }
${T} .feature-kicker { gap: 1ch; }
${T} .hero-title { margin: 0.75rem 0 0; max-width: 32ch; font-size: clamp(1.5rem, 1.1rem + 1.4vw, 2rem); line-height: 1.3; font-weight: 500; letter-spacing: -0.01em; }
${T} .feature-title a:hover, ${T} .feature-title a:focus-visible { background: var(--fg); color: var(--bg); -webkit-text-fill-color: currentColor; outline: none; }
${T} .hero-text, ${T} .feature-hero .hero-text { margin: 1rem 0 0; max-width: 70ch; font-size: 15px; color: var(--fg); }
${T} .feature-meta { justify-content: flex-start; gap: 1rem 3ch; margin-top: 1.5rem; }
${T} .feature-frame { max-width: 60rem; margin: 2.5rem 0 0; padding: 0; border: 1px solid var(--line-2); background: none; transition: none; }
${T} .feature-frame:hover { transform: none; border-color: var(--fg); }
${T} .feature-frame img { filter: grayscale(1); }
${T} .feature-frame:hover img, ${T} .card-link:hover .card-image img { filter: none; }
@media (min-width: 1100px) {
  ${T} .feature-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); column-gap: clamp(2rem, 4vw, 4rem); align-items: start; }
  ${T} .feature-hero > * { grid-column: 1; }
  ${T} .feature-hero > .feature-frame { grid-column: 2; grid-row: 1 / span 6; margin: 0; }
}

${T} .most-read { margin-top: 4rem; }
${T} .section-title { margin: 0 0 1rem; }
${T} .ranked { gap: 2rem 3rem; }
${T} .ranked-link { gap: 1ch; padding: 1rem 0 0; border: 0; border-top: 1px solid var(--line); background: none; transition: none; }
${T} .ranked-link:hover { transform: none; border-top-color: var(--fg); }
${T} .rank { font: inherit; font-weight: 500; letter-spacing: 0; color: var(--fg); }
${T} .rank::before { content: "["; }
${T} .rank::after { content: "]"; }
${T} .ranked-title { font-size: 1.05rem; line-height: 1.5; font-weight: 500; letter-spacing: 0; }
${T} .ranked-link:hover .ranked-title, ${T} .card-link:hover .card-title { background: var(--fg); color: var(--bg); }
${T} .ranked-body { gap: 0.35rem; }
${T} .ranked-image { display: none; }

${T} .latest { margin-top: 4rem; }
${T} .latest-head { margin-bottom: 1.5rem; align-items: baseline; }
${T} .topics { gap: 0 1ch; margin: 1.5rem 0 0; justify-content: flex-start; }
${T} .latest-head .topics { margin: 0; justify-content: flex-end; }
${T} .topic-count { margin-left: 1ch; font-size: inherit; color: var(--muted); }
${T} .topic:hover .topic-count, ${T} .topic[aria-current="page"] .topic-count { color: inherit; opacity: 0.6; }
${T} .list-header { padding: clamp(2.5rem, 9vh, 5.5rem) 0 2rem; text-align: left; }
${T} .list-header .avatar { margin: 0 0 1rem; border-color: var(--line-2); filter: grayscale(1); }
${T} .list-title { margin: 0.5rem 0 0; padding: 0; font-size: clamp(2rem, 1.4rem + 2vw, 2.6rem); line-height: 1.2; font-weight: 500; letter-spacing: -0.01em; }
${T} .list-text { margin: 0.75rem 0 0; max-width: 70ch; font-size: 15px; }

${T} .cards { gap: 3rem clamp(2rem, 3.5vw, 4rem); }
${T} .card-link { border: 0; border-top: 1px solid var(--line); background: none; overflow: visible; transition: none; }
${T} .card-link:hover { transform: none; border-top-color: var(--fg); }
${T} .card-image { order: 2; margin-top: 1rem; border: 1px solid var(--line); background: var(--surface); }
${T} .card-image img { filter: grayscale(1); transition: none; }
${T} .card-link:hover .card-image img { transform: none; }
${T} .card-body { flex: 0 1 auto; padding: 1rem 0 0; }
${T} .card-title { margin: 0.5rem 0 0; font-size: 1.05rem; line-height: 1.5; font-weight: 500; letter-spacing: 0; align-self: flex-start; }
${T} .card-excerpt { margin: 0.5rem 0 0; font-size: 0.93rem; line-height: 1.6; }
${T} .meta { margin-top: 0; padding-top: 0.75rem; gap: 1ch; }
${T} .pager { margin-top: 3rem; padding-top: 1rem; font-size: 15px; }
${T} .pager a:hover { background: var(--fg); color: var(--bg); }
${T} .filter-more { margin-top: 2rem; text-align: left; }

/* ------------------------------------------------------------ post */
${T} .post { padding: clamp(2.5rem, 9vh, 5.5rem) 0 1.5rem; }
${T} .post-header { max-width: 60rem; margin: 0; text-align: left; }
${T} .post-title { margin: 0.75rem 0 0; padding: 0; font-size: clamp(2rem, 1.3rem + 2.4vw, 2.75rem); line-height: 1.2; font-weight: 500; letter-spacing: -0.01em; }
${T} .dek { margin: 1rem 0 0; max-width: 70ch; font-size: 15px; line-height: 1.7; color: var(--muted); }
${T} .byline { justify-content: flex-start; margin-top: 1.5rem; gap: 1.5ch; }
${T} .avatars img, ${T} .avatars span { border: 1px solid var(--line-2); filter: grayscale(1); font-size: 0.8rem; }
${T} .byline-names a:hover, ${T} a.eyebrow:hover { background: var(--fg); color: var(--bg); }
${T} .feature { max-width: 60rem; margin: 2.5rem 0 0; }
${T} .feature img { border: 1px solid var(--line-2); }
${T} .feature figcaption, ${T} .content figcaption { text-align: left; font-size: 0.87rem; color: var(--muted); }
${T} .post-foot { max-width: var(--measure); margin: 3rem 0 0; padding-top: 1rem; }
${T} .chips { gap: 0 1ch; }
${T} .related { margin-top: 4rem; padding-top: 2rem; }

${T} .content { margin: 2.5rem 0 0; font-size: 15px; line-height: 1.7; }
/* wide and full-width cards start at the text's left edge and stop at the page column */
${T} .kg-width-wide, ${T} .kg-width-full { left: 0; transform: none; width: min(60rem, calc(min(100vw, var(--wide)) - 2 * var(--gutter))); }
${T} .kg-width-full img { border: 1px solid var(--line); }
${T} .content > * { margin-left: 0; margin-right: 0; }
${T} .content h2, ${T} .content h3, ${T} .content h4 { font-weight: 500; letter-spacing: -0.01em; line-height: 1.3; }
${T} .content h2 { font-size: 1.5rem; padding-top: 1.5rem; border-top: 1px solid var(--line); }
${T} .content h3 { font-size: 1.15rem; }
${T} .content h4 { font-size: 1rem; }
${T} .content a { color: var(--fg); text-decoration: underline; text-decoration-color: var(--muted); text-underline-offset: 3px; }
${T} .content a:hover, ${T} .content a:focus-visible { background: var(--fg); color: var(--bg); text-decoration: none; outline: none; }
${T} .content strong { font-weight: 700; }
${T} .content li::marker { color: var(--muted); }
${T} .content blockquote { border-left: 1px solid var(--fg); color: var(--muted); font-style: normal; }
${T} .content hr { border: 0; border-top: 1px solid var(--line-2); }
${T} .content code { font: inherit; padding: 0 0.5ch; border: 1px solid var(--line); background: var(--code); }
${T} .content pre { padding: 1rem; border: 1px solid var(--line-2); background: var(--code); font-size: 0.87rem; line-height: 1.6; }
${T} .content pre code { padding: 0; border: 0; background: none; }
${T} .content table { font-size: 0.93rem; }
${T} .content th, ${T} .content td { border-color: var(--line); }
${T} .content th { font-weight: 500; text-transform: uppercase; font-size: 0.8rem; letter-spacing: 0.14em; color: var(--muted); background: none; }
${T} .content img, ${T} .content iframe, ${T} .kg-video-card video { border: 1px solid var(--line); }
${T} .kg-callout-card, ${T} .kg-cta-card, ${T} .kg-toggle-card, ${T} .kg-bookmark-card a.kg-bookmark-container { border: 1px solid var(--line-2); background: var(--callout); }
${T} .content .kg-btn, ${T} .content .kg-cta-button { border: 1px solid var(--fg); background: var(--btn); color: var(--btn-ink); font: inherit; font-weight: 500; text-decoration: none; }
${T} .content .kg-btn:hover, ${T} .content .kg-cta-button:hover { background: var(--btn-hover); border-color: var(--btn-hover); color: var(--btn-ink); }

/* ------------------------------------------------------------ signup, footer, search */
${T} .signup { margin-top: 4rem; padding: 2rem 0 0; border: 0; border-top: 1px solid var(--line-2); background: none; text-align: left; }
${T} .signup-icon { display: none; }
${T} .signup-title { margin: 0; font-size: 1.05rem; font-weight: 500; letter-spacing: 0; }
${T} .signup-text { margin: 0.35rem 0 0; max-width: 70ch; font-size: 15px; color: var(--muted); }
${T} .signup-form { margin: 1rem 0 0; max-width: 44rem; justify-content: flex-start; gap: 1ch; }
${T} .signup-form input[type="email"] { height: auto; padding: 0.6rem 1ch; border: 1px solid var(--line-2); background: transparent; font: inherit; color: var(--fg); }
${T} .signup-form input[type="email"]:focus { border-color: var(--fg); outline: none; }
${T} .signup-form input[type="email"]::placeholder { color: var(--muted); opacity: 1; }
${T} .signup-note { margin-left: 0; margin-right: 0; text-align: left; }

${T} .site-footer { margin-top: 4rem; border-top: 0; background: none; color: var(--muted); }
${T} .foot-top { padding-top: 2rem; border-top: 1px solid var(--line-2); }
${T} .foot-tagline { font-size: 0.87rem; color: var(--muted); }
${T} .foot-col a { font-size: 0.93rem; color: var(--fg); }
${T} .foot-col a:hover, ${T} .social a:hover { background: var(--fg); color: var(--bg); }
${T} .foot-bottom { border-top: 1px solid var(--line); font-size: 0.87rem; }
${T} .foot-legal { gap: 0 1ch; }
${T} .foot-legal a { color: var(--muted); font-size: inherit; }
${T} .social a { border: 0; color: var(--muted); }

${T} .search-dialog { border: 1px solid var(--line-2); background: var(--bg); }
${T} .search-dialog::backdrop { background: rgba(0, 0, 0, 0.7); backdrop-filter: none; }
${T} .search-box input, ${T} .search-page input[type="search"] { font: inherit; }
/* the search field has no focus ring: its box is the dialog's own top row */
${T} .search-box input:focus, ${T} .search-box input:focus-visible { outline: none; }
${T} .search-hit[aria-selected="true"], ${T} .search-hit:hover { background: var(--fg); }
${T} .search-hit[aria-selected="true"] *, ${T} .search-hit:hover * { color: var(--bg); }
${T} .search-hit mark, ${T} .content mark { background: var(--mark); color: inherit; }
${T} .message { text-align: left; }
${T} .not-found-code { font-weight: 500; letter-spacing: 0; color: var(--muted); }

@media (max-width: 960px) {
  ${T} .nav, ${T} .actions > .btn { display: none; }
  ${T} .actions { margin-left: auto; }
  ${T} .cards, ${T} .ranked { gap: 2rem; }
}
@media (max-width: 640px) {
  ${T} body { font-size: 14px; }
  ${T} .kbd-hint kbd { display: none; }
  ${T} .masthead, ${T} .post, ${T} .list-header { padding-top: 2rem; }
  ${T} .feature-frame { margin-top: 1.5rem; padding: 0; }
  ${T} .latest-head .topics { justify-content: flex-start; }
}
`;
