# Family Trees

A website for family trees, Arabic first. Each family keeps its data in its own private
Google Sheet; this repository holds the code only, never a family's data.

What has been agreed so far is in [docs/decisions.md](docs/decisions.md).

## Now: the viewer

Shows a made-up family in two themes, with a profile for each person. It only reads;
signing in and editing come next.

```
node scripts/serve.js      shows the site at http://localhost:8795
npm test                   runs the tests (Node 18 or later)
```

| Path | What it is |
|---|---|
| `site/` | The website, served as it is. No build step |
| `site/js/model.js` | The family: parents, marriages, search, and each person's place in the tree |
| `site/js/diagram.js` | The simple diagram |
| `site/js/olive.js` | The olive tree |
| `site/js/profile.js` | A person's profile |
| `site/js/export.js` | PDF and printing |
| `site/js/text.js` | Every word on the page, ready for a second language |
| `site/data/sample.json` | The made-up family |
| `site/art/` | The olive tree's pictures. Not in the repository yet: their source is being confirmed. Without them the page shows the diagram |

## How a family is drawn

- The tree holds the first ancestor's descendants. A husband or wife from outside has a
  profile, but no place of their own in the tree.
- When two cousins marry, their children are drawn once, under the father. Both parents'
  profiles list them.
- In the olive tree, children are grouped by their other parent when there is more than one.
- In the diagram, an oval marks a line that passes through a woman, and a dashed edge an
  unconfirmed name.
