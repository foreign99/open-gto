# Security policy

## Reporting a problem

Please report security problems privately through GitHub:
[open a private security advisory](https://github.com/foreign99/open-gto/security/advisories/new).
Only the maintainer can read it. Do not open a public issue for a security problem.

A useful report says what you found, the page or file it affects, and the steps or a link that
show it. A screenshot or a short recording helps.

## What is in scope

GTO Libre is a static site. It has no server of its own, no accounts and no payments. Everything
it stores (saved hands, lesson and drill progress, settings) stays in your browser. In scope:

- The web app in `app/` and the shared code in `schema/`, as served from the official site.
- Anything that lets a link, a stored value or a library file run script, change the page's
  markup, read another site's data, or get past the sha256 check on the solved library files.
- The headers in `app/public/_headers`, such as a gap in the Content Security Policy.
- The repository's GitHub Actions workflows.

Out of scope:

- Problems in third-party services or packages that are already public upstream. Report those to
  the project that owns them, but tell us if GTO Libre needs to act.
- Anyone who already controls your device or browser, such as an extension, reading your saved
  hands.
- Wrong or weak poker advice. That is a bug, not a security problem, so please open a normal
  issue.
- Denial of service against the hosting provider, and automated scanner output without a working
  example.

## What to expect

This is a free project run by one person. You can expect a first reply within a week. Once the
problem is confirmed, the fix goes out as soon as it is ready, and the advisory is published
after that with credit to you, unless you would rather not be named.

There is no bug bounty.

Please give us a fair chance to fix a problem before you talk about it in public, and do not test
against other people's browsers or data.
