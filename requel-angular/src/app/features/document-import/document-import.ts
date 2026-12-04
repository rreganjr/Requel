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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { LoadingStateComponent } from '../../shared/loading-state';
import { AppTagComponent } from '../../shared/app-tag';
import { FileUploadButtonComponent } from '../../shared/file-upload-button';
import { RqTone } from '../../shared/severity';
import { DocumentImportService } from '../../core/document-import.service';
import { PermissionService } from '../../core/permission.service';
import { CommandResult } from '../../models/command';
import {
  IMPORT_STATUS_LABELS, ImportAvailabilityDto, ImportSessionDto, ImportStatus,
} from '../../models/document-import';

/** The tag tone of a session's status. */
export function importStatusTone(status: ImportStatus): RqTone {
  switch (status) {
    case 'READY': return 'info';
    case 'FAILED': return 'danger';
    case 'APPLIED': return 'warning';
    default: return 'neutral';
  }
}

/**
 * #503: import requirements from a text or Markdown document: upload a file or paste the text,
 * and the project's AI provider extracts candidates to review. Lists the imports in progress, to
 * resume one.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-document-import',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, LoadingStateComponent, AppTagComponent,
    FileUploadButtonComponent, ButtonModule, InputTextModule, TextareaModule, FormsModule, DatePipe, DecimalPipe, RouterLink],
  template: `
    <app-list-page title="Import requirements" [eyebrow]="projectName" [showSearch]="false">
      <p class="hint">
        Import a text or Markdown document: Requel's AI assistant finds the goals, stories, actors,
        use cases and glossary terms in it, and you review them before anything is created. Each
        one is linked to the document, so importing a revised version with the same title updates
        them.
      </p>

      @if (availability(); as a) {
        @if (!a.available) {
          <p class="unavailable" role="status" data-testid="import-unavailable">{{ a.reason }}</p>
        } @else if (canEdit()) {
          <form class="start" (ngSubmit)="startText()" data-testid="import-start-form">
            <app-submit-error [message]="startError()" testid="import-start-error" />
            <div class="field">
              <label for="import-title">Title</label>
              <input id="import-title" name="title" pInputText [(ngModel)]="title" maxlength="255"
                     data-testid="import-title" placeholder="What the document is called" />
              <small class="hint">Required for pasted text. A file's name is used when left empty.</small>
            </div>
            <div class="upload">
              <app-file-upload-button label="Upload a .md or .txt file" icon="pi pi-upload"
                                      accept=".md,.markdown,.txt,text/markdown,text/plain"
                                      [loading]="starting()" buttonTestid="import-upload"
                                      inputTestid="import-file" (fileSelected)="startFile($event)" />
              <span class="or">or paste the text:</span>
            </div>
            <div class="field">
              <label for="import-text">Document text</label>
              <textarea id="import-text" name="text" pTextarea rows="10" [(ngModel)]="text"
                        data-testid="import-text"></textarea>
              <small class="hint">Up to {{ a.maxTextChars | number }} characters. Markdown headings help
                split a long document.</small>
            </div>
            <div class="actions">
              <p-button label="Extract requirements" icon="pi pi-sparkles" type="submit"
                        [loading]="starting()" [disabled]="!text.trim() || !title.trim()"
                        data-testid="import-start" />
            </div>
          </form>
        }
      }

      <h2 class="section-title">Imports in progress</h2>
      <app-submit-error [message]="errorMessage()" testid="import-error" [retryable]="loadFailed()" (retry)="load()" />
      @if (loading()) {
        <app-loading-state testid="import-loading" />
      } @else if (sessions().length === 0) {
        <p class="hint" data-testid="import-none">No imports in progress.</p>
      } @else {
        <ul class="sessions" data-testid="import-sessions">
          @for (s of sessions(); track s.id) {
            <li data-testid="import-session-row">
              <a [routerLink]="['/projects', projectName, 'imports', s.id]" data-testid="import-session-link">{{ s.sourceTitle }}</a>
              <app-tag [tone]="tone(s.status)" [label]="statusLabel(s.status)" />
              <span class="meta">
                @if (s.status !== 'EXTRACTING' && s.status !== 'FAILED') {
                  {{ s.candidateCount }} candidates, {{ s.accepted }} accepted, {{ s.pending }} to review ·
                }
                {{ s.dateCreated | date:'medium' }}{{ s.createdBy ? ' by ' + s.createdBy : '' }}
              </span>
            </li>
          }
        </ul>
      }
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .hint { color: var(--p-text-secondary-color); margin: 0 0 var(--rq-space-3); }
    .unavailable { padding: var(--rq-space-3); border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-border-radius-md); }
    .start { display: flex; flex-direction: column; gap: var(--rq-space-2); margin-bottom: var(--rq-space-4); max-width: 60rem; }
    .field { display: flex; flex-direction: column; gap: var(--rq-space-1); }
    .field label { font-weight: 600; }
    .upload { display: flex; align-items: center; gap: var(--rq-space-3); flex-wrap: wrap; }
    .actions { display: flex; justify-content: flex-end; }
    .section-title { font-size: 1.1rem; margin: var(--rq-space-4) 0 var(--rq-space-2); }
    .sessions { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: var(--rq-space-2); }
    .sessions li { display: flex; align-items: center; gap: var(--rq-space-2); flex-wrap: wrap; }
    .meta { color: var(--p-text-secondary-color); }
  `],
})
export class DocumentImportComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(DocumentImportService);
  private readonly permissionService = inject(PermissionService);

  projectName = '';
  title = '';
  text = '';
  readonly availability = signal<ImportAvailabilityDto | null>(null);
  readonly sessions = signal<ImportSessionDto[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly startError = signal<string | null>(null);
  readonly starting = signal(false);
  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    void this.permissionService.loadForProject(this.projectName);
    void this.loadAvailability();
    void this.load();
  }

  async loadAvailability(): Promise<void> {
    try {
      this.availability.set(await this.service.availability(this.projectName));
    } catch {
      this.availability.set({ available: false, reason: 'Could not tell whether imports can run here.',
        maxUploadBytes: 0, maxTextChars: 0, mediaTypes: [] });
    }
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.errorMessage.set(null);
    try {
      this.sessions.set(await this.service.list(this.projectName));
    } catch {
      this.loadFailed.set(true);
      this.errorMessage.set('Failed to load the imports.');
    } finally {
      this.loading.set(false);
    }
  }

  tone(status: ImportStatus): RqTone {
    return importStatusTone(status);
  }

  statusLabel(status: ImportStatus): string {
    return IMPORT_STATUS_LABELS[status] ?? status;
  }

  async startText(): Promise<void> {
    if (!this.text.trim() || !this.title.trim()) {
      this.startError.set('Give the document a title and paste its text.');
      return;
    }
    await this.start(() => this.service.startText(this.projectName, this.title.trim(), this.text));
  }

  async startFile(file: File): Promise<void> {
    await this.start(() => this.service.startFile(this.projectName, file, this.title));
  }

  private async start(call: () => Promise<CommandResult<ImportSessionDto>>): Promise<void> {
    this.startError.set(null);
    this.starting.set(true);
    try {
      const result = await call();
      if (!result.success || !result.entity) {
        this.startError.set(result.error ?? 'The import could not start.');
        return;
      }
      void this.router.navigate(['/projects', this.projectName, 'imports', result.entity.id]);
    } finally {
      this.starting.set(false);
    }
  }
}
