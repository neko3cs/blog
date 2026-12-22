// content/entry/ の記事の frontmatter と、ファイルの置き場所を確かめる（Issue #20）。
// 入力の間違いを公開する前に見つけるため、デプロイの前（.github/workflows/deploy.yml）で実行する。
// PR でも実行されるので、通らない PR はマージしない。
//
// 使い方: pnpm check:frontmatter

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import fm from 'front-matter';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY_DIR = join(ROOT, 'content/entry');
const CATEGORIES_FILE = 'content/categories.yml';
const URL_PREFIX = 'https://blog.neko3cs.net/entry/';

const errors = [];
const seenUrls = new Map();

// カテゴリの一覧。記事の Category は、ここから選ぶ（表記の揺れを防ぐ。新しいカテゴリは、先にここへ足す）。
// YAML を読むためだけに依存を増やさないよう、frontmatter として front-matter（js-yaml）に読ませる
let categories;
try {
  categories = fm(`---\n${readFileSync(join(ROOT, CATEGORIES_FILE), 'utf8')}\n---\n`).attributes
    .items;
} catch (error) {
  errors.push(`${CATEGORIES_FILE}: 読めません（${error.message.split('\n')[0]}）`);
}
if (categories !== undefined) {
  if (
    !Array.isArray(categories) ||
    !categories.every((name) => typeof name === 'string' && name.trim() !== '')
  ) {
    errors.push(`${CATEGORIES_FILE}: items は、空でない文字の一覧にしてください`);
    categories = undefined;
  } else {
    for (const name of categories.filter((name, index) => categories.indexOf(name) !== index)) {
      errors.push(`${CATEGORIES_FILE}: カテゴリが重複しています: ${name}`);
    }
  }
}
const knownCategories = new Set(categories ?? []);

const files = readdirSync(ENTRY_DIR, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.md'))
  .sort();

for (const file of files) {
  const fail = (message) => errors.push(`content/entry/${file}: ${message}`);

  let attributes;
  let body;
  try {
    ({ attributes, body } = fm(readFileSync(join(ENTRY_DIR, file), 'utf8')));
  } catch (error) {
    fail(`frontmatter を読めません（${error.message.split('\n')[0]}）`);
    continue;
  }

  if (typeof attributes.Title !== 'string' || attributes.Title.trim() === '') {
    fail('Title（タイトル）がありません');
  }

  const date = new Date(attributes.Date);
  if (attributes.Date === undefined || Number.isNaN(date.getTime())) {
    fail(`Date（公開日時）が日時として読めません: ${JSON.stringify(attributes.Date)}`);
  }

  if (attributes.Category !== undefined) {
    const valid =
      Array.isArray(attributes.Category) &&
      attributes.Category.every((name) => typeof name === 'string' && name.trim() !== '');
    if (!valid) {
      fail('Category（カテゴリ）は、空でない文字の一覧にしてください');
    } else if (categories !== undefined) {
      for (const name of attributes.Category.filter((name) => !knownCategories.has(name))) {
        fail(
          `Category（カテゴリ）の「${name}」が ${CATEGORIES_FILE} にありません（表記を合わせるか、新しいカテゴリなら一覧に足してください）`,
        );
      }
    }
  }

  if (attributes.Draft !== undefined && typeof attributes.Draft !== 'boolean') {
    fail(`Draft（下書き）は true か false にしてください: ${JSON.stringify(attributes.Draft)}`);
  }

  // 記事のファイルのパスが、そのまま記事の URL のパスになる（src/app/entries.ts の loadEntry）。
  // ずれると、記事のページが作られない
  const url = attributes.URL;
  if (typeof url !== 'string' || !url.startsWith(URL_PREFIX)) {
    fail(`URL は ${URL_PREFIX} で始めてください: ${JSON.stringify(url)}`);
  } else {
    const expected = `${URL_PREFIX}${file.replace(/\.md$/, '')}`;
    if (url !== expected) {
      fail(`URL がファイルの場所と合いません（${expected} にしてください）: ${url}`);
    }
    if (seenUrls.has(url)) {
      fail(`URL が ${seenUrls.get(url)} と重複しています: ${url}`);
    } else {
      seenUrls.set(url, `content/entry/${file}`);
    }
  }

  // 記事のタイトルが <h1> になるため、本文の見出しは ## から始める（README の「記事の置き場所」）。
  // コードブロックの中の # は、見出しではない。書きかけの下書きは、公開するときに直せばよいので対象にしない
  let inFence = false;
  for (const line of attributes.Draft === true ? [] : body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
    } else if (!inFence && line.startsWith('# ')) {
      fail(`本文の見出しは ## から始めてください: ${line.trim()}`);
      break;
    }
  }
}

// 日付形式のURLからの転送（public/_redirects）。移転先の記事がなくなると、古いURLが 404 になるため確かめる。
// 転送元に今も記事があると、転送が記事より優先されて、記事が表示されなくなる
const redirects = readFileSync(join(ROOT, 'public/_redirects'), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line !== '' && !line.startsWith('#'))
  .map((line) => line.split(/\s+/));
const entryPaths = new Set([...seenUrls.keys()].map((url) => new URL(url).pathname));
for (const [from, to] of redirects) {
  if (entryPaths.has(from)) {
    errors.push(
      `public/_redirects: 転送元 ${from} に記事があります（転送が優先され、記事が表示されません）`,
    );
  }
  if (!entryPaths.has(to)) {
    errors.push(`public/_redirects: 転送先 ${to} の記事がありません（${from} が 404 になります）`);
  }
}

if (errors.length > 0) {
  console.error(`✘ ${errors.length} 件の問題があります\n\n${errors.join('\n')}`);
  process.exit(1);
}
console.log(
  `✔ ${files.length} 件の記事の frontmatter と置き場所に問題はありません（転送 ${redirects.length} 件も、移転先の記事があります）`,
);
