/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';

/**
 * #542: an entity's key, such as `GO-7Q2K9M`, the way a commit, test or task cites it, with a
 * button that copies it. Shown under the editor title; lists show the key on its own.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-entity-key',
  standalone: true,
  imports: [ButtonModule],
  template: `
    <span class="entity-key" [attr.data-testid]="testid()">
      <code class="entity-key__code" [attr.data-testid]="testid() + '-value'">{{ key() }}</code>
      <p-button icon="pi pi-copy" [text]="true" [rounded]="true" size="small" severity="secondary"
                [ariaLabel]="'Copy key ' + key()" [attr.data-testid]="testid() + '-copy'"
                (onClick)="copy()" />
      <span class="entity-key__status" aria-live="polite" [attr.data-testid]="testid() + '-status'">
        {{ copied() ? 'Copied' : '' }}
      </span>
    </span>
  `,
  styles: [`
    .entity-key { display: inline-flex; align-items: center; gap: var(--rq-space-1); }
    .entity-key__code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: var(--rq-font-size-sm);
      padding: 0.125rem var(--rq-space-2);
      border-radius: var(--rq-radius-sm);
      background: var(--p-surface-100);
      color: var(--p-text-color);
    }
    .entity-key__status { font-size: var(--rq-font-size-xs); color: var(--rq-text-muted-color); }
  `],
})
export class EntityKeyComponent {
  readonly key = input.required<string>();
  readonly testid = input('entity-key');
  readonly copied = signal(false);

  async copy(): Promise<void> {
    const key = this.key();
    let success = false;
    // navigator.clipboard exists only in secure contexts (HTTPS or localhost); on plain HTTP it
    // is undefined, so fall back to execCommand, as the API token page does.
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(key);
        success = true;
      } else {
        success = this.legacyCopy(key);
      }
    } catch {
      success = this.legacyCopy(key);
    }
    if (success) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    }
  }

  private legacyCopy(text: string): boolean {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    let success = false;
    try {
      success = document.execCommand('copy');
    } catch {
      success = false;
    }
    document.body.removeChild(textarea);
    return success;
  }
}
