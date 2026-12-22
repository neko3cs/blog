import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const tools = ['textlint', 'markdownlint-cli2'];
const [selected, ...extra] = process.argv.slice(2);
if ((selected && !tools.includes(selected)) || extra.length) {
  console.error(
    '引数なしで pnpm lint:posts、pnpm textlint、pnpm markdownlint のいずれかを実行してください。',
  );
  process.exit(1);
}
const posts = 'apps/blog/content/entry/*.md';
const base =
  process.env.POST_LINT_BASE ||
  (git('branch', '-r', '--list', 'origin/main') ? 'origin/main' : 'main');
const ancestor = git('merge-base', base, 'HEAD');

// 作業ツリーと分岐点を比較する。未追跡の記事は git diff に出ないので別途追加する。
const files = [
  git('diff', '--name-only', '-z', '--diff-filter=ACMR', ancestor, '--', posts),
  git('ls-files', '-z', '--others', '--exclude-standard', '--', posts),
].flatMap((paths) => paths.split('\0').filter(Boolean));

if (!files.length) {
  console.log('新規・更新記事はありません。');
  process.exit(0);
}

console.log('検査する記事\n' + files.join('\n'));
for (const tool of selected ? [selected] : tools) {
  // Windows でもシェルを介さずにファイル名を渡す。
  const dir = join('node_modules', tool);
  const { bin } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const result = spawnSync(process.execPath, [join(dir, bin[tool]), ...files], {
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = 1;
}
