import { Component, DestroyRef, inject } from '@angular/core';

import { EntryArticle } from '../../entry-article';
import { injectRouteSegments } from '../../route-segments';

const COPY_FEEDBACK_MS = 2000;
const COPY_LABEL_DEFAULT = 'タイトルとURLをコピー';
const COPY_LABEL_DONE = 'コピーしました';

@Component({
  imports: [EntryArticle],
  template: `
    <main (click)="onMainClick($event)">
      <!--
        記事は静的なので、ブラウザでは再実行（ハイドレーション）しない。
        本文・Markdown 変換・シンタックスハイライトの JS はブラウザに送られない。
        共有のコピーボタンだけ、この親要素でのイベント委譲で処理する。
      -->
      @defer (hydrate never) {
        <app-entry-article [path]="path" />
      }
    </main>
  `,
})
export default class EntryPage {
  // /entry/2020/03/30/002449 → "2020/03/30/002449"。content/entry/ 以下のファイルパスと一致する
  readonly path = injectRouteSegments().slice(1).join('/');

  private copyResetTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.copyResetTimer !== undefined) {
        clearTimeout(this.copyResetTimer);
      }
    });
  }

  protected async onMainClick(event: MouseEvent): Promise<void> {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLButtonElement>('button[data-copy-text]');
    const text = button?.getAttribute('data-copy-text');
    if (!button || !text) {
      return;
    }

    const copied = await this.writeToClipboard(text);
    if (!copied) {
      return;
    }

    this.showCopiedFeedback(button);
  }

  private async writeToClipboard(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Clipboard API が使えない・拒否された場合はフォールバックへ進む
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  }

  private showCopiedFeedback(button: HTMLButtonElement): void {
    const copyIcon = button.querySelector('[data-copy-icon]');
    const copiedIcon = button.querySelector('[data-copied-icon]');
    const label = button.querySelector('[data-copy-label]');
    const status = button.parentElement?.querySelector('[data-copy-status]');

    button.setAttribute('data-copied', 'true');
    copyIcon?.classList.add('hidden');
    copiedIcon?.classList.remove('hidden');
    if (label) {
      label.textContent = COPY_LABEL_DONE;
    }
    if (status) {
      status.textContent = 'タイトルとURLをコピーしました';
    }

    if (this.copyResetTimer !== undefined) {
      clearTimeout(this.copyResetTimer);
    }
    this.copyResetTimer = setTimeout(() => {
      button.removeAttribute('data-copied');
      copyIcon?.classList.remove('hidden');
      copiedIcon?.classList.add('hidden');
      if (label) {
        label.textContent = COPY_LABEL_DEFAULT;
      }
      if (status) {
        status.textContent = '';
      }
      this.copyResetTimer = undefined;
    }, COPY_FEEDBACK_MS);
  }
}
