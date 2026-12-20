import { SITE_TITLE } from './site';

/** X（旧 Twitter）の投稿画面を開く URL */
export function xShareUrl(title: string, url: string): string {
  const params = new URLSearchParams({
    text: `${title} #${SITE_TITLE}\n${url}`,
  });
  return `https://x.com/intent/post?${params.toString()}`;
}

/** はてなブックマークの追加画面を開く URL */
export function hatenaBookmarkUrl(title: string, url: string): string {
  const params = new URLSearchParams({ mode: 'confirm', url, title });
  return `https://b.hatena.ne.jp/add?${params.toString()}`;
}

/** SNS 等へ貼り付けるための「タイトル + 改行 + URL」 */
export function shareCopyText(title: string, url: string): string {
  return `${title}\n${url}`;
}
