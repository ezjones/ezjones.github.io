# Progress

## Resume here — 2026-12-15 11:05
Repo: `~/gitrepos/ezjones.github.io` (Hugo blog, GitHub user site `ezjones/ezjones.github.io`), branch `main`.
Status: custom editorial theme + Chart.js charts + rewritten post are committed **locally, NOT pushed**.
The live site (https://ezjones.github.io/) still serves the old SVG version; `org-mode-zero` project site is unaffected.

**Next action:** update `.github/workflows/pages.yml` (it still pins Hugo 0.152.2; the site needs
0.172.3 now, and no longer needs Node/npm/Tailwind), then `hugo-0.172 --minify`, commit, push, and
check the deploy run (`gh run list`) and https://ezjones.github.io/posts/emacs-vs-romacs-code-quality/.

Open items:
- Run locally: `PATH=$HOME/.local/bin:$PATH hugo-0.172 server -p 1399`. System `hugo` is 0.152.2 (too old);
  0.172.3 was downloaded to `~/.local/bin/hugo-0.172`. The dev server must be restarted if `data/` or `config/` is new.
- Not yet eyeballed under the new theme: all charts except the scorecard, the home page, `/posts/`, tag pages, mobile width.
- User may want: dark mode (dropped to match the reference look), an avatar/byline, a hard-refresh check that the
  TL;DR labels render in Open Sans (CSS is now fingerprinted).
- Post prose is Claude-written in the user's voice ("I read some", "I scored seven things"): user should read it
  and edit claims about their own process before promoting.
- Untracked `emacs_vs_romacs_code_quality.md` sits in `~/gitrepos/emacssource` (stale copy of the post; the Emacs
  repo bans LLM-generated contributions, so keep it out of any patch). Nothing else was changed there.

Design: Merriweather 300 body / Open Sans 700 headings / Inconsolata code, white bg, 710px column, no sidebar
(self-hosted fonts in `static/fonts`). Charts: `data/charts.json` → `layouts/shortcodes/chart.html` →
`static/js/charts.js` (vendored Chart.js 4.6.3). Other shortcodes: `tldr`, `stats`/`stat`, `alert`.
Reference style: blog.pragmaticengineer.com. Links: Emacs = github.com/emacs-mirror/emacs, Romacs = github.com/romacs-org/romacs.
