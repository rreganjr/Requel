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
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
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
  IMPORT_STATUS_LABELS, ImportAvailabilityDto, ImportMode, ImportSessionDto, ImportStatus,
} from '../../models/document-import';

/** #563: the file extensions of each media type an import accepts. */
const EXTENSIONS: Record<string, string[]> = {
  'text/markdown': ['.md', '.markdown'],
  'text/plain': ['.txt'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/pdf': ['.pdf'],
};

/** #563: the file input's accept list for the media types the server reads. */
export function acceptFor(mediaTypes: string[]): string {
  return mediaTypes.flatMap(type => [...(EXTENSIONS[type] ?? []), type]).join(',');
}

/** #563: the extensions an upload may have, for the hint under the button. */
export function fileTypes(mediaTypes: string[]): string {
  return mediaTypes.flatMap(type => EXTENSIONS[type]?.slice(0, 1) ?? []).join(', ');
}

/** #511: the title of an idea left untitled: its first line, cut to a word boundary. */
export function ideaTitle(idea: string, max = 80): string {
  const line = (idea ?? '').trim().split(/\r?\n/)[0]?.trim() ?? '';
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > max / 2 ? cut.slice(0, space) : cut).trim() + '…';
}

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
 * #503: import requirements from a text or Markdown document (#563: or Word or PDF): upload a file or paste the text,
 * and the project's AI provider extracts candidates to review. #511: or draft them from a rough
 * idea ({@code ?mode=idea}). Lists the imports in progress, to resume one.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-document-import',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, LoadingStateComponent, AppTagComponent,
    FileUploadButtonComponent, ButtonModule, InputTextModule, TextareaModule, FormsModule, DatePipe, DecimalPipe, RouterLink],
  template: `
    <app-list-page title="Import requirements" [eyebrow]="projectName" [showSearch]="false">
      <div class="modes" role="group" aria-label="Start from" data-testid="import-mode">
        <button pButton type="button" size="small" [outlined]="mode() !== 'EXTRACT'"
                [attr.aria-pressed]="mode() === 'EXTRACT'" (click)="setMode('EXTRACT')"
                data-testid="import-mode-document">
          <i class="pi pi-file" pButtonIcon aria-hidden="true"></i>
          <span pButtonLabel>From a document</span>
        </button>
        <button pButton type="button" size="small" [outlined]="mode() !== 'PROPOSE'"
                [attr.aria-pressed]="mode() === 'PROPOSE'" (click)="setMode('PROPOSE')"
                data-testid="import-mode-idea">
          <i class="pi pi-lightbulb" pButtonIcon aria-hidden="true"></i>
          <span pButtonLabel>From an idea</span>
        </button>
      </div>
      @if (mode() === 'PROPOSE') {
        <p class="hint">
          Describe a rough idea in a few sentences: Requel's AI assistant drafts the goals,
          stories, actors, use cases and glossary terms it implies. Each one either quotes your
          words or is marked inferred with the assumption it rests on, and you review them before
          anything is created.
        </p>
      } @else {
        <p class="hint">
          Import a text, Markdown, Word (.docx) or PDF document: Requel's AI assistant finds the goals, stories, actors,
          use cases and glossary terms in it, and you review them before anything is created. Each
          one is linked to the document, so importing a revised version with the same title updates
          them.
        </p>
      }

      @if (availability(); as a) {
        @if (!a.available) {
          <p class="unavailable" role="status" data-testid="import-unavailable">{{ a.reason }}</p>
        } @else if (canEdit() && mode() === 'PROPOSE') {
          <form class="start" (ngSubmit)="startIdea()" data-testid="idea-start-form">
            <app-submit-error [message]="startError()" testid="import-start-error" />
            <div class="field">
              <label for="idea-text">Your idea</label>
              <textarea id="idea-text" name="idea" pTextarea rows="6" [(ngModel)]="text"
                        data-testid="idea-text"
                        placeholder="Who it's for, what they need to do, and why"></textarea>
              <small class="hint">Up to {{ a.maxTextChars | number }} characters.</small>
            </div>
            <div class="field">
              <label for="idea-title">Title</label>
              <input id="idea-title" name="title" pInputText [(ngModel)]="title" maxlength="255"
                     data-testid="idea-title" [placeholder]="ideaTitle(text) || 'What the idea is called'" />
              <small class="hint">The drafted requirements are linked to it. The idea's first line is
                used when left empty.</small>
            </div>
            <div class="actions">
              <p-button label="Draft requirements" icon="pi pi-sparkles" type="submit"
                        [loading]="starting()" [disabled]="!text.trim()"
                        data-testid="idea-start" />
            </div>
          </form>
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
              <app-file-upload-button label="Upload a file" icon="pi pi-upload"
                                      [accept]="acceptFor(a.mediaTypes)"
                                      [loading]="starting()" buttonTestid="import-upload"
                                      inputTestid="import-file" (fileSelected)="startFile($event)" />
              <small class="hint" data-testid="import-file-types">{{ fileTypes(a.mediaTypes) }},
                up to {{ a.maxUploadBytes / 1048576 | number: '1.0-1' }} MB.</small>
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
              @if (s.mode === 'MODEL') {
                <app-tag tone="neutral" label="Model" data-testid="import-session-model" />
              }
              @if (s.mode === 'PROPOSE') {
                <app-tag tone="neutral" label="Idea" data-testid="import-session-idea" />
              }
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
    .modes { display: flex; gap: var(--rq-space-2); margin-bottom: var(--rq-space-3); }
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
  readonly mode = signal<ImportMode>('EXTRACT');
  private readonly availabilities = signal<Partial<Record<ImportMode, ImportAvailabilityDto>>>({});
  readonly availability = computed(() => this.availabilities()[this.mode()] ?? null);
  readonly ideaTitle = ideaTitle;
  readonly acceptFor = acceptFor;
  readonly fileTypes = fileTypes;
  readonly sessions = signal<ImportSessionDto[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly startError = signal<string | null>(null);
  readonly starting = signal(false);
  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    if (this.route.snapshot.queryParamMap?.get('mode') === 'idea') {
      this.mode.set('PROPOSE');
      // the New project wizard hands over an idea it could not start, and why
      const state = (globalThis.history?.state ?? {}) as { idea?: unknown; error?: unknown };
      if (typeof state.idea === 'string') this.text = state.idea;
      if (typeof state.error === 'string') this.startError.set(state.error);
    }
    void this.permissionService.loadForProject(this.projectName);
    void this.loadAvailability();
    void this.load();
  }

  setMode(mode: ImportMode): void {
    if (mode === this.mode()) return;
    this.mode.set(mode);
    this.startError.set(null);
    if (!this.availabilities()[mode]) void this.loadAvailability();
  }

  async loadAvailability(): Promise<void> {
    const mode = this.mode();
    let availability: ImportAvailabilityDto;
    try {
      availability = await this.service.availability(this.projectName, mode);
    } catch {
      availability = { available: false, reason: 'Could not tell whether imports can run here.',
        maxUploadBytes: 0, maxTextChars: 0, mediaTypes: [] };
    }
    this.availabilities.update(all => ({ ...all, [mode]: availability }));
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

  async startIdea(): Promise<void> {
    if (!this.text.trim()) {
      this.startError.set('Describe the idea first.');
      return;
    }
    const title = this.title.trim() || ideaTitle(this.text);
    await this.start(() => this.service.startIdea(this.projectName, title, this.text));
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
