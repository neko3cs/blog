# AGENTS.md

Rules for agents working in the repository of [ねこさんのぶろぐ](https://blog.neko3cs.net). Posts are written in Markdown together with an agent and published through pull requests. There is no admin UI (removed in Issue #36).

The repository layout, development, deployment and recovery procedures are in [README.md](README.md) and [docs/](docs/). Those documents, and the posts themselves, are written in Japanese.

## Publishing flow

1. Create a working branch from `main`. You cannot push to `main` directly: a ruleset requires a pull request for everyone.
2. Write the post, following the rules below.
3. Before committing, run `pnpm lint:posts` and `pnpm check:frontmatter` at the repository root and make sure both pass. The first command runs textlint and markdownlint on new and modified posts only, including untracked posts. To check how the post looks, run `pnpm dev` and open `http://localhost:5173/entry/<slug>`.
4. Push and open a pull request. The pull request runs the same checks and the build (`.github/workflows/deploy.yml`). Do not merge a pull request that fails them.
5. Merging deploys automatically, and the post is live in 1–2 minutes. Merge only after the user has reviewed it.

Commit messages follow the existing style: a type, then a Japanese summary (`feat: …`, `docs: …`). For posts, use `post: 記事を追加する（<slug>）` and `post: 記事を更新する（<slug>）`.

## Post files

Put each post at `apps/blog/content/entry/<slug>.md`. The file path becomes the post's URL path.

| Post URL | File |
| --- | --- |
| `https://blog.neko3cs.net/entry/how-to-disconnect-sql-server-db-connection` | `apps/blog/content/entry/how-to-disconnect-sql-server-db-connection.md` |

- Slugs use lowercase letters, digits and hyphens (dots are allowed too). Use short English that describes the post.
- **Never change a slug (file name) after the post is published.** The URL would change, breaking external links and search ranking.
- Do not put posts in `apps/blog/src/content/`. Analog registers Markdown there as routes automatically, and those take precedence over the post pages.
- Do not delete `apps/blog/public/_redirects`. It 301-redirects the date-style URLs from the Hatena Blog era (`/entry/2020/03/30/002449`) to the current URLs.

## Frontmatter

```yaml
---
Title: 記事のタイトル
Category:
- 備忘録
- C#
Date: 2026-12-18T21:00:00+09:00
URL: https://blog.neko3cs.net/entry/<slug>
---
```

| Key | Required | Meaning |
| --- | --- | --- |
| `Title` | Yes | The post title. Rendered as the page's `<h1>` |
| `Category` | | An array of categories, chosen from `apps/blog/content/categories.yml`. Omit the key entirely if there are none |
| `Date` | Yes | Publication date and time, in ISO 8601 with `+09:00`. Used to order the archive and feeds |
| `URL` | Yes | `https://blog.neko3cs.net/entry/` followed by the slug. Must match the file's location |
| `Draft` | | Omit for normal posts. Set to `true` only when a post must stay unpublished (e.g., taking a published post offline) |

Keep the keys capitalized (the blogsync format from Hatena Blog; see `apps/blog/src/app/entry-attributes.ts`).

### Categories

Choose categories from the list in `apps/blog/content/categories.yml`, to avoid spelling variations. Read only this file; there is no need to scan the posts.

- A category missing from the list makes `pnpm check:frontmatter` fail.
- If a new category is needed, confirm with the user first, then add it to `categories.yml` (in the same commit as the post is fine).
- The list may contain categories that no post uses yet.

## Body

- Start headings at `##`. `#` is used for the post title (`check:frontmatter` checks this for published posts).
- Give every code block a language (` ```csharp ` and so on); Shiki highlights it. Only the languages listed in `additionalLangs` in `apps/blog/vite.config.ts` are available. To use another language, add it there.
- Write in Japanese, matching the style of the existing posts. Always apply the `neko3cs-tone` skill (even when not explicitly asked) and review the draft to remove AI-sounding prose (overused bold emphasis, formulaic transitions, stiff phrasing). Never invent the user's words or experiences. When unsure, ask the user.

### Images

Put images in `apps/blog/public/images/<date>/` and reference them from the body as `/images/<date>/<file name>`. `<date>` is eight digits, like `20261218`.

```markdown
![画面の説明](/images/20261218/settings.png)
```

### Embeds

For YouTube, SlideShare and Speaker Deck, paste the `<iframe>` HTML copied from the service's "Embed" option directly into the Markdown. It shrinks to the screen width on phones, and YouTube keeps a 16:9 ratio.

### Link cards

A paragraph containing a single link is rendered as a card showing the target's title, description and domain. The card title is the link text.

```markdown
[GitHub - neko3cs/PSSQLBulkCopy](https://github.com/neko3cs/PSSQLBulkCopy)
```

Link target information is stored in `apps/blog/content/link-cards.json`; the build never accesses the targets. After adding a new external link, fetch its information with the command below (it uses hatenablog-parts.com) and commit the updated `link-cards.json` together with the post.

```bash
pnpm --filter blog fetch:link-cards
```

Links whose information could not be fetched are shown as plain links. Links to posts on this site (`/entry/…`) become cards without fetching.

### Posts on X

Paste the `<blockquote>` copied from the post's "Embed" option as a Markdown blockquote. If the last paragraph is "— name (@ID) [date](post URL)", it is rendered as a card. X's JavaScript is not loaded.

```markdown
> 投稿の文章
>
> — ねこ (@neko3cs) [2019年4月10日](https://twitter.com/neko3cs/status/1115953437726740481)
```

## Drafts

- For new posts, open the PR **without** `Draft` (published state). The `Protect main branch` ruleset prevents accidental publication before merge, and omitting `Draft` avoids merging a post with `Draft: true` left on by mistake.
- Set `Draft: true` only when you intentionally need a post in `main` to stay unpublished (such as unpublishing an existing post without deleting it). Fill in `Date` and `URL` even when `Draft: true`.
- A `Draft: true` post does not appear on the site, in the sitemap, or in the feeds, and its body, title, and URL are excluded from the build output (`apps/blog/src/server/exclude-drafts.ts`). However, **the file name (slug) remains in the output JavaScript.** Do not put anything in a slug that must stay private.
