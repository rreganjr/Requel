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
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FileUploadButtonComponent } from './file-upload-button';

/**
 * #619: a file chosen but not sent: its name and a way to change it, or a button to choose one.
 * Choosing only hands the file to the page; the page's own button sends it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-staged-file',
  standalone: true,
  imports: [FileUploadButtonComponent],
  template: `
    <div class="staged" [class.empty]="!file()" data-testid="staged-file">
      <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-file"></i></span>
      <div class="staged-text" aria-live="polite">
        <p class="staged-name" data-testid="staged-file-name">{{ file()?.name ?? 'No file selected' }}</p>
        <p class="staged-note">{{ file() ? note() : limits() }}</p>
      </div>
      <app-file-upload-button [label]="file() ? 'Change file' : 'Choose a file'" [icon]="''" [outlined]="true"
                              [accept]="accept()" [buttonTestid]="buttonTestid()" [inputTestid]="inputTestid()"
                              (fileSelected)="fileSelected.emit($event)" />
    </div>
    @if (file()) { <p class="staged-limits">{{ limits() }}</p> }
  `,
  styles: [`
    :host { display: block; }
    p { margin: 0; }
    .staged { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-lg); background: var(--rq-canvas-bg); }
    .staged.empty { border-style: dashed; }
    .staged-text { flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
    .staged-name { font-weight: var(--rq-font-weight-bold); }
    .staged-note, .staged-limits { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .staged-limits { margin-top: var(--rq-space-1); }
  `],
})
export class StagedFileComponent {
  readonly file = input<File | null>(null);
  /** Under the name of a chosen file. */
  readonly note = input('File selected');
  /** The types and size the server takes. */
  readonly limits = input('');
  readonly accept = input('');
  readonly buttonTestid = input<string | null>(null);
  readonly inputTestid = input<string | null>(null);
  readonly fileSelected = output<File>();
}
