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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { LoadingStateComponent } from '../../shared/loading-state';
import { ChoiceCard, ChoiceCardsComponent } from '../../shared/choice-cards';
import { IconTab, IconTabsComponent } from '../../shared/icon-tabs';
import { StagedFileComponent } from '../../shared/staged-file';
import { DocumentImportService } from '../../core/document-import.service';
import { PermissionService } from '../../core/permission.service';
import { ProvenanceService } from '../../core/provenance.service';
import { QueryStateService } from '../../core/query-state.service';
import { isNetworkError } from '../../core/command.service';
import { CommandResult } from '../../models/command';
import {
  ImportAvailabilityDto, ImportMode, ImportSessionDto, importWork,
} from '../../models/document-import';
import { acceptFor, fileProblem, fileTypes, ideaTitle, titleFromFile } from './import-source';

/** The modes this page starts; a model is proposed from the Model page. */
type StartMode = Exclude<ImportMode, 'MODEL'>;
type DocumentSource = 'upload' | 'paste';
/** The three forms, each with its own fields and its own error. */
type StartForm = DocumentSource | 'idea';

const MODE_TABS: IconTab[] = [
  { value: 'EXTRACT', label: 'From a document', icon: 'pi pi-file', testid: 'import-mode-document' },
  { value: 'PROPOSE', label: 'From an idea', icon: 'pi pi-lightbulb', testid: 'import-mode-idea' },
];

const DOCUMENT_SOURCES: ChoiceCard[] = [
  { value: 'upload', label: 'Upload a file', hint: 'Text, Markdown, Word (.docx), or PDF',
    icon: 'pi pi-upload', testid: 'import-source-upload' },
  { value: 'paste', label: 'Paste text', hint: 'Use text copied from a document',
    icon: 'pi pi-clipboard', testid: 'import-source-paste' },
];

/** The source system an imported document is recorded under (DocumentImportService.SOURCE_SYSTEM). */
const DOCUMENT_SYSTEM = 'document';

/** #619: what a session is waiting for, in words; empty when there is nothing left to do in it. */
export function sessionWaiting(s: ImportSessionDto): string {
  if (s.status === 'EXTRACTING') return 'Extracting';
  if (s.status === 'FAILED') return 'Failed';
  const { toReview, toApply, toResolve } = importWork(s);
  return [toReview && `${toReview} to review`, toApply && `${toApply} to apply`, toResolve && `${toResolve} to resolve`]
    .filter(Boolean).join(' · ');
}

/**
 * #503: import requirements from a document (#563: text, Markdown, Word or PDF), or #511 draft them
 * from a rough idea. #619: the reviews to go on with come first. Choosing a file or typing only
 * prepares the source, and the panel's button starts the work. The tab is in the URL (mode=idea), and
 * each form keeps its own fields.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-document-import',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, LoadingStateComponent, ChoiceCardsComponent, IconTabsComponent,
    StagedFileComponent, ButtonModule, InputTextModule, TextareaModule, FormsModule, DatePipe, DecimalPipe, RouterLink],
  template: `
    <app-list-page layout="open" title="Import requirements" [showSearch]="false">
      <div class="import-page">
        <app-submit-error [message]="errorMessage()" testid="import-error" [retryable]="loadFailed()" (retry)="load()" />
        @if (loading()) {
          <app-loading-state testid="import-loading" />
        } @else if (sessions().length > 0) {
          <div data-testid="import-sessions">
            @if (waiting().length > 0) {
              <section class="rq-strip" aria-labelledby="import-waiting-title" data-testid="import-waiting">
                <h2 id="import-waiting-title" class="rq-subheading">Continue a review</h2>
                <ul>
                  @for (s of waiting(); track s.id) {
                    <li class="session" data-testid="import-session-row">
                      <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-inbox"></i></span>
                      <p class="session-text">
                        <strong>{{ s.sourceTitle }}</strong> ·
                        <span [attr.data-testid]="kindTestid(s)">{{ kind(s) }}</span> ·
                        <span [class.failed]="s.status === 'FAILED'" data-testid="import-session-waiting">{{ waitingFor(s) }}</span>
                        @if (sharesTitle(s)) { <span> · {{ s.dateCreated | date:'medium' }}</span> }
                      </p>
                      <a class="rq-action-link" [routerLink]="['/projects', projectName, 'imports', s.id]"
                         [attr.aria-label]="linkLabel(s) + ': ' + s.sourceTitle" data-testid="import-session-link">
                        {{ linkLabel(s) }} <i class="pi pi-arrow-right" aria-hidden="true"></i>
                      </a>
                    </li>
                  }
                </ul>
              </section>
            }
            @if (settled().length > 0) {
              <section class="settled" aria-labelledby="import-settled-title" data-testid="import-settled">
                <h2 id="import-settled-title">Nothing left to do</h2>
                <ul>
                  @for (s of settled(); track s.id) {
                    <li data-testid="import-session-row">
                      <a class="rq-item-link" [routerLink]="['/projects', projectName, 'imports', s.id]"
                         data-testid="import-session-link">{{ s.sourceTitle }}</a> ·
                      <span [attr.data-testid]="kindTestid(s)">{{ kind(s) }}</span> ·
                      {{ s.dateCreated | date:'medium' }}
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
        } @else if (!loadFailed()) {
          <p class="hint" data-testid="import-none">No imports in progress.</p>
        }

        @if (canEdit()) {
          <section class="rq-panel" aria-labelledby="import-start-title">
            <div class="start-head">
              <h2 id="import-start-title" class="rq-heading">Start a new import</h2>
              <app-icon-tabs #modeTabs label="Start from" [tabs]="startTabs" [value]="mode()"
                             (valueChange)="setMode($event)" data-testid="import-mode" />
            </div>
            <div role="tabpanel" [id]="modeTabs.panelId" [attr.aria-labelledby]="modeTabs.tabId(mode())">
              @if (availability(); as a) {
                @if (!a.available) {
                  <p class="start-body" role="status" data-testid="import-unavailable">{{ a.reason }}</p>
                } @else if (mode() === 'PROPOSE') {
                  <form (ngSubmit)="startIdea()" data-testid="idea-start-form">
                    <div class="start-body">
                      <app-submit-error [message]="startError()" testid="import-start-error" />
                      <div class="field">
                        <label for="idea-text">Your idea</label>
                        <textarea id="idea-text" name="idea" pTextarea rows="6" [(ngModel)]="idea"
                                  aria-describedby="idea-text-hint" data-testid="idea-text"></textarea>
                        <small id="idea-text-hint" class="hint">Describe who it's for, what they need to do, and why.
                          Up to {{ a.maxTextChars | number }} characters.</small>
                      </div>
                      <div class="field">
                        <span class="label-row"><label for="idea-title">Source title</label>
                          <span class="optional">Optional</span></span>
                        <input id="idea-title" name="title" pInputText [(ngModel)]="ideaSourceTitle" maxlength="255"
                               data-testid="idea-title" placeholder="Use the first line of the idea" />
                      </div>
                    </div>
                    <div class="start-foot">
                      <p>You'll review suggestions and the assumptions behind them before applying them.</p>
                      <p-button label="Draft requirements" icon="pi pi-arrow-right" type="submit"
                                [loading]="starting()" data-testid="idea-start" />
                    </div>
                  </form>
                } @else {
                  <form (ngSubmit)="startDocument()" data-testid="import-start-form">
                    <div class="start-body">
                      <app-submit-error [message]="startError()" testid="import-start-error" />
                      <app-choice-cards legend="Where the document comes from" [options]="documentSources" [across]="true"
                                        [value]="documentSource()" (valueChange)="setDocumentSource($event)" />
                      @if (documentSource() === 'upload') {
                        <app-staged-file [file]="file()" note="Ready to extract" [limits]="limits(a)"
                                         [accept]="acceptFor(a.mediaTypes)" buttonTestid="import-upload"
                                         inputTestid="import-file" (fileSelected)="stageFile($event)" />
                        <div class="field">
                          <label for="import-file-title">Source title</label>
                          <input id="import-file-title" name="fileTitle" pInputText maxlength="255"
                                 [ngModel]="fileTitle()" (ngModelChange)="editedFileTitle.set($event)"
                                 aria-describedby="import-file-title-hint" data-testid="import-title" />
                          <small id="import-file-title-hint" class="hint">{{ revisionHint }}</small>
                        </div>
                      } @else {
                        <div class="field">
                          <label for="import-text-title">Source title</label>
                          <input id="import-text-title" name="textTitle" pInputText maxlength="255" [(ngModel)]="textTitle"
                                 aria-describedby="import-text-title-hint" data-testid="import-title" />
                          <small id="import-text-title-hint" class="hint">{{ revisionHint }}</small>
                        </div>
                        <div class="field">
                          <label for="import-text">Document text</label>
                          <textarea id="import-text" name="text" pTextarea rows="10" [(ngModel)]="text"
                                    aria-describedby="import-text-hint" data-testid="import-text"></textarea>
                          <small id="import-text-hint" class="hint">Up to {{ a.maxTextChars | number }} characters.
                            Markdown headings help split a long document.</small>
                        </div>
                      }
                    </div>
                    <div class="start-foot">
                      <p>{{ documentSource() === 'upload'
                        ? 'File selection prepares the source. Extraction starts when you continue.'
                        : 'Extraction starts when you continue.' }}</p>
                      <p-button label="Extract requirements" icon="pi pi-arrow-right" type="submit"
                                [loading]="starting()" data-testid="import-start" />
                    </div>
                  </form>
                }
              }
            </div>
          </section>
        } @else if (permissionsLoaded()) {
          <p class="hint" data-testid="import-read-only">Starting an import needs permission to edit the project.</p>
        }
      </div>
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; }
    p { margin: 0; }
    .import-page { display: flex; flex-direction: column; gap: var(--rq-space-4); max-width: 66rem; }
    .hint { color: var(--p-text-secondary-color); }

    .session { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3);
      padding: var(--rq-space-2) 0; }
    .session + .session { border-top: 1px solid var(--rq-card-border); }
    .session-text { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; color: var(--p-text-secondary-color); }
    .session-text strong { color: var(--p-text-color); }
    .failed { color: var(--rq-tag-danger-fg); }
    .settled { margin-top: var(--rq-space-3); color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .settled h2 { margin: 0 0 var(--rq-space-1); font-size: inherit; font-weight: var(--rq-font-weight-semibold); }

    .start-head { padding: var(--rq-space-4) var(--rq-space-6) 0; }
    .start-head app-icon-tabs { margin-top: var(--rq-space-2); }
    .start-body { display: flex; flex-direction: column; gap: var(--rq-space-4); padding: var(--rq-space-4) var(--rq-space-6); }
    .field { display: flex; flex-direction: column; gap: var(--rq-space-1); }
    .field label { font-weight: var(--rq-font-weight-semibold); }
    .label-row { display: flex; align-items: center; gap: var(--rq-space-2); }
    .optional { padding: 0.1rem 0.45rem; border-radius: var(--rq-radius-md); background: var(--rq-tag-neutral-bg);
      color: var(--rq-tag-neutral-fg); font-size: var(--rq-font-size-xs); font-weight: var(--rq-font-weight-semibold); }
    .start-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: var(--rq-space-3); padding: var(--rq-space-4) var(--rq-space-6); border-top: 1px solid var(--rq-card-border); }
    .start-foot p { flex: 1 1 16rem; color: var(--p-text-secondary-color); }
    @media (max-width: 40rem) {
      .start-head { padding-inline: var(--rq-space-4); }
      .start-body, .start-foot { padding: var(--rq-space-4); }
    }
  `],
})
export class DocumentImportComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(DocumentImportService);
  private readonly permissionService = inject(PermissionService);
  private readonly provenanceService = inject(ProvenanceService);
  private readonly queryState = inject(QueryStateService);
  private readonly destroyRef = inject(DestroyRef);

  projectName = '';
  readonly startTabs = MODE_TABS;
  readonly documentSources = DOCUMENT_SOURCES;
  readonly acceptFor = acceptFor;
  readonly revisionHint = 'Use the same source title when importing a revision of this document.';

  /** The active mode, which is also the selected tab. */
  readonly mode = signal<StartMode>('EXTRACT');
  readonly documentSource = signal<DocumentSource>('upload');

  // Each form's fields, kept while another one is open.
  readonly file = signal<File | null>(null);
  /** The title typed for the file, or null while the suggested one stands. */
  readonly editedFileTitle = signal<string | null>(null);
  readonly textTitle = signal('');
  readonly text = signal('');
  readonly idea = signal('');
  readonly ideaSourceTitle = signal('');

  /** The titles of the documents imported into the project so far. */
  private readonly documentTitles = signal<ReadonlySet<string>>(new Set());

  /**
   * The file's name without its extension. Until #619 an upload took the whole file name as its title
   * unless one was typed, so a document recorded that way keeps it, and its revision still matches.
   */
  private readonly suggestedFileTitle = computed(() => {
    const name = this.file()?.name ?? '';
    return this.documentTitles().has(name) ? name : titleFromFile(name);
  });
  readonly fileTitle = computed(() => this.editedFileTitle() ?? this.suggestedFileTitle());

  private readonly availabilities = signal<Partial<Record<StartMode, ImportAvailabilityDto>>>({});
  /** The modes whose availability was asked for, each once. */
  private readonly asked = new Set<StartMode>();
  readonly availability = computed(() => this.availabilities()[this.mode()] ?? null);

  readonly sessions = signal<ImportSessionDto[]>([]);
  /** The sessions someone still has to do something about, or that are running or failed. */
  readonly waiting = computed(() => this.sessions().filter(s => sessionWaiting(s) !== ''));
  readonly settled = computed(() => this.sessions().filter(s => sessionWaiting(s) === ''));
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private readonly startErrors = signal<Partial<Record<StartForm, string>>>({});
  private readonly form = computed<StartForm>(() => this.mode() === 'PROPOSE' ? 'idea' : this.documentSource());
  readonly startError = computed(() => this.startErrors()[this.form()] ?? null);
  readonly starting = signal(false);
  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));
  readonly permissionsLoaded = signal(false);

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params =>
      this.show(params.get('mode') === 'idea' ? 'PROPOSE' : 'EXTRACT'));
    void this.loadPermissions();
    void this.loadDocumentTitles();
    void this.load();
  }

  setMode(value: string): void {
    const mode: StartMode = value === 'PROPOSE' ? 'PROPOSE' : 'EXTRACT';
    if (mode === this.mode()) return;
    this.show(mode);
    void this.queryState.update(this.route, { mode: mode === 'PROPOSE' ? 'idea' : null });
  }

  private show(mode: StartMode): void {
    this.mode.set(mode);
    if (this.asked.has(mode)) return;
    this.asked.add(mode);
    void this.loadAvailability(mode);
  }

  setDocumentSource(source: string | null): void {
    this.documentSource.set(source === 'paste' ? 'paste' : 'upload');
  }

  private async loadPermissions(): Promise<void> {
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch {
      // canEdit stays false
    } finally {
      this.permissionsLoaded.set(true);
    }
  }

  private async loadAvailability(mode: StartMode): Promise<void> {
    let availability: ImportAvailabilityDto;
    try {
      availability = await this.service.availability(this.projectName, mode);
    } catch {
      availability = { available: false, reason: 'Could not tell whether imports can run here.',
        maxUploadBytes: 0, maxTextChars: 0, mediaTypes: [] };
    }
    this.availabilities.update(all => ({ ...all, [mode]: availability }));
  }

  /** Only for suggesting a file's title, so a failure leaves the file's name without its extension. */
  private async loadDocumentTitles(): Promise<void> {
    try {
      const { sources } = await this.provenanceService.getProjectSources(this.projectName);
      this.documentTitles.set(new Set(sources.filter(s => s.source.system === DOCUMENT_SYSTEM)
        .map(s => s.source.externalId)));
    } catch {
      // the default title stands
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

  kind(s: ImportSessionDto): string {
    return s.mode === 'PROPOSE' ? 'Idea draft' : s.mode === 'MODEL' ? 'Model' : 'Document';
  }

  kindTestid(s: ImportSessionDto): string {
    return s.mode === 'PROPOSE' ? 'import-session-idea' : s.mode === 'MODEL' ? 'import-session-model'
      : 'import-session-document';
  }

  waitingFor(s: ImportSessionDto): string {
    return sessionWaiting(s);
  }

  linkLabel(s: ImportSessionDto): string {
    if (s.status === 'FAILED') return 'See what failed';
    if (s.status === 'EXTRACTING') return 'See progress';
    if (!this.canEdit()) return 'Open review';
    const work = importWork(s);
    return work.toReview === 0 && work.toApply > 0 ? 'Apply changes' : 'Resume review';
  }

  /** Two imports of one document read the same without their dates. */
  sharesTitle(s: ImportSessionDto): boolean {
    return this.waiting().some(other => other.id !== s.id && other.sourceTitle === s.sourceTitle);
  }

  limits(a: ImportAvailabilityDto): string {
    return `${fileTypes(a.mediaTypes)}, up to ${Math.round(a.maxUploadBytes / 104857.6) / 10} MB.`;
  }

  /** Keeps the file for {@link startDocument}; nothing is sent. One the server would refuse isn't taken. */
  stageFile(file: File): void {
    const limits = this.availability();
    const problem = limits ? fileProblem(file, limits) : null;
    this.setStartError('upload', problem);
    if (problem) return;
    this.file.set(file);
    if (!this.editedFileTitle()?.trim()) this.editedFileTitle.set(null);
  }

  async startDocument(): Promise<void> {
    if (this.documentSource() === 'paste') {
      const title = this.textTitle().trim();
      const text = this.text();
      const problem = !title ? 'Give the source a title.'
        : !text.trim() ? "Paste the document's text." : this.tooLong(text);
      await this.start('paste', problem, () => this.service.startText(this.projectName, title, text));
      return;
    }
    const file = this.file();
    if (!file) {
      this.setStartError('upload', 'Choose a file first.');
      return;
    }
    const title = this.fileTitle().trim() || this.suggestedFileTitle();
    await this.start('upload', null, () => this.service.startFile(this.projectName, file, title));
  }

  async startIdea(): Promise<void> {
    const idea = this.idea();
    const title = this.ideaSourceTitle().trim() || ideaTitle(idea);
    await this.start('idea', idea.trim() ? this.tooLong(idea) : 'Describe the idea first.',
      () => this.service.startIdea(this.projectName, title, idea));
  }

  private tooLong(text: string): string | null {
    const max = this.availability()?.maxTextChars ?? 0;
    return max > 0 && text.length > max
      ? `The text is ${text.length.toLocaleString()} characters. The limit is ${max.toLocaleString()}.` : null;
  }

  private setStartError(form: StartForm, message: string | null): void {
    this.startErrors.update(all => ({ ...all, [form]: message ?? undefined }));
  }

  private async start(form: StartForm, problem: string | null,
                      call: () => Promise<CommandResult<ImportSessionDto>>): Promise<void> {
    if (this.starting()) return;
    this.setStartError(form, problem);
    if (problem) return;
    this.starting.set(true);
    try {
      const result = await call();
      if (isNetworkError(result)) {
        this.setStartError(form, "Requel didn't get an answer, so this may have started. Look under Continue a review"
          + ' before you try again.');
        void this.load();
        return;
      }
      if (!result.success || !result.entity) {
        this.setStartError(form, result.error ?? 'The import could not start.');
        return;
      }
      void this.router.navigate(['/projects', this.projectName, 'imports', result.entity.id]);
    } catch {
      this.setStartError(form, 'The import could not start.');
    } finally {
      this.starting.set(false);
    }
  }
}
