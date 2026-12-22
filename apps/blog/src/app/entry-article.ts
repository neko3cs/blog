import { Component, computed, inject, input, OnInit, PendingTasks, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import { Entry, loadEntry } from './entries';
import { injectSeo } from './seo';
import { toDescriptionFromHtml } from '../lib/description';
import { hatenaBookmarkUrl, shareCopyText, xShareUrl } from '../lib/share';
import { SITE_URL, categoryPath, formatDate, ogImagePath } from '../lib/site';
import { blogPostingJsonLd, breadcrumbJsonLd } from '../lib/structured-data';

/**
 * 記事本文。親ページの @defer (hydrate never) の中でだけ使い、
 * プリレンダー時にだけ実行される（ブラウザには読み込まれない）。
 */
@Component({
  selector: 'app-entry-article',
  template: `
    @if (entry(); as entry) {
      <!-- 記事は白い背景に直接置き、見出しまわりは本文と同じ幅で左揃えにする -->
      <article class="bg-bg-card px-6 pt-14 pb-24 md:pt-20">
        <div class="mx-auto max-w-[692px]">
          <header>
            <p class="apple-eyebrow">{{ categories().join(' · ') }}</p>
            <time [attr.datetime]="publishedAt()?.toISOString()" class="mt-1 block text-sm font-semibold text-text-sub">
              {{ dateLabel() }}
            </time>
            <h1 class="mt-4 text-[28px] leading-[1.25] font-bold text-pretty md:text-[40px] md:leading-[1.2]">
              {{ entry.attributes.Title }}
            </h1>
          </header>

          <div class="article-body mt-10 md:mt-12" [innerHTML]="html()"></div>

          <footer class="mt-16 space-y-8 border-t border-border/60 pt-8">
            <section aria-label="この記事を共有">
              <p class="apple-eyebrow">共有</p>
              <div class="mt-3 flex flex-wrap gap-2">
                <a
                  [href]="xUrl()"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="apple-pill gap-2"
                >
                  <svg class="size-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
                    />
                  </svg>
                  <span>Xで共有</span>
                </a>
                <a
                  [href]="hatenaUrl()"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="apple-pill gap-2"
                >
                  <svg class="size-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M4 5h6.1c1.7 0 2.95.36 3.74 1.09.79.72 1.19 1.72 1.19 2.99 0 .93-.24 1.72-.71 2.36-.47.64-1.12 1.07-1.95 1.29.98.2 1.74.66 2.28 1.38.54.72.81 1.61.81 2.68 0 1.41-.45 2.51-1.36 3.31-.91.8-2.21 1.2-3.9 1.2H4V5zm3.3 6.17h2.3c.73 0 1.27-.15 1.63-.46.36-.31.54-.76.54-1.35 0-.62-.17-1.08-.52-1.37-.35-.3-.89-.45-1.62-.45H7.3v3.63zm0 2.57v4.03h2.64c.74 0 1.3-.17 1.69-.51.39-.34.59-.85.59-1.52 0-.66-.2-1.16-.59-1.49-.39-.34-.96-.51-1.71-.51H7.3zM18.35 5h3.15l-.45 10.7h-2.25L18.35 5zm1.58 12.6a1.85 1.85 0 1 1 0 3.7 1.85 1.85 0 0 1 0-3.7z"
                    />
                  </svg>
                  <span>はてなブックマーク</span>
                </a>
                <button
                  type="button"
                  class="apple-pill cursor-pointer gap-2 data-[copied=true]:bg-accent/10 data-[copied=true]:text-accent"
                  [attr.data-copy-text]="copyText()"
                >
                  <svg
                    data-copy-icon
                    class="size-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <svg
                    data-copied-icon
                    class="hidden size-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span data-copy-label>タイトルとURLをコピー</span>
                </button>
                <span class="sr-only" role="status" aria-live="polite" data-copy-status></span>
              </div>
            </section>

            @if (categories().length > 0) {
              <section aria-label="カテゴリ">
                <p class="apple-eyebrow">カテゴリ</p>
                <div class="mt-3 flex flex-wrap gap-2">
                  @for (name of categories(); track name) {
                    <a [href]="categoryPath(name)" class="apple-pill">{{ name }}</a>
                  }
                </div>
              </section>
            }
          </footer>
        </div>
      </article>
    }
  `,
})
export class EntryArticle implements OnInit {
  /** "2020/03/30/002449" のような URL パス */
  readonly path = input.required<string>();

  private readonly applySeo = injectSeo();
  private readonly pendingTasks = inject(PendingTasks);
  private readonly sanitizer = inject(DomSanitizer);

  readonly entry = signal<Entry | undefined>(undefined);
  readonly html = signal<SafeHtml>('');
  readonly categories = computed(() => this.entry()?.attributes.Category ?? []);
  readonly publishedAt = computed(() => {
    const date = this.entry()?.attributes.Date;
    return date ? new Date(date) : undefined;
  });
  readonly dateLabel = computed(() => {
    const date = this.publishedAt();
    return date ? formatDate(date) : '';
  });
  readonly articleUrl = computed(() => `${SITE_URL}/entry/${this.path()}`);
  readonly xUrl = computed(() =>
    xShareUrl(this.entry()?.attributes.Title ?? '', this.articleUrl()),
  );
  readonly hatenaUrl = computed(() =>
    hatenaBookmarkUrl(this.entry()?.attributes.Title ?? '', this.articleUrl()),
  );
  readonly copyText = computed(() =>
    shareCopyText(this.entry()?.attributes.Title ?? '', this.articleUrl()),
  );

  protected readonly categoryPath = categoryPath;

  ngOnInit(): void {
    // プリレンダーが記事の読み込み完了を待つよう PendingTasks に登録する
    this.pendingTasks.run(async () => {
      const entry = await loadEntry(this.path());
      if (!entry) {
        return;
      }
      // 自分のリポジトリの Markdown からビルド時に生成した HTML なので、そのまま信頼して埋め込む
      this.html.set(this.sanitizer.bypassSecurityTrustHtml(entry.html));
      const article = {
        title: entry.attributes.Title,
        path: `/entry/${this.path()}`,
        description: toDescriptionFromHtml(entry.html),
        publishedTime: new Date(entry.attributes.Date),
        categories: entry.attributes.Category ?? [],
      };
      this.applySeo({
        ...article,
        type: 'article',
        image: ogImagePath(article.path),
        jsonLd: [blogPostingJsonLd(article), breadcrumbJsonLd(article)],
      });
      this.entry.set(entry);
    });
  }
}
