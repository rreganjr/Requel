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
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, OnInit, computed,
  inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { AssistantDefinitionsService } from '../../core/assistant-definitions.service';
import { PermissionService } from '../../core/permission.service';
import { ListPageComponent } from '../../shared/list-page';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { escapeHtml } from '../../shared/escape-html';
import { carriedListState, openedFromList } from '../../shared/list-return';
import { DefinitionCompareComponent } from '../assistants/definition-compare';
import {
  CONTEXT_PROVIDERS, CORPUS_PROVIDERS, CORPUS_SET_KINDS, DEFINITION_RISK, DefinitionDraft, EXTRACT_PROVIDERS,
  EXTRACT_TARGETS, isImportKind,
  DefinitionKind, DefinitionScope, coverageLabel, definitionLayer, definitionsLink, definitionsPath,
  ProjectDefinitionDto, REVIEWABLE_TYPES, kindLabel, layerVersion,
} from '../../models/assistant-definition';
import { CommandResult, FieldViolation } from '../../models/command';
import { isStaleVersion } from '../../core/command.service';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { AutoGrowDirective } from '../../shared/auto-grow';

/** Rough characters the server allows for instructions: requel.ai.max-input-tokens × 4. */
const INSTRUCTION_CHARS = 64000;

/**
 * One of a project's assistant definitions (issue #264), at
 * /projects/:name/definitions/:key, or a new one at .../definitions/new (#370: or an
 * organization's at /organizations/:name/definitions/:key, with route data
 * `definitionScope: 'organization'`). A bundled definition is
 * shown read-only with Customize. A copy is edited in the form, and with `view=compare` (#638) shown
 * beside what would apply if it were reverted. A refused save shows each problem on its field; a stale
 * one says someone else changed it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-definition-editor',
  standalone: true,
  imports: [AutoGrowDirective, FormsModule, AppFieldComponent, AppFieldControlDirective, RouterLink, ButtonModule, CheckboxModule, InputTextModule, SelectModule,
            TextareaModule, ListPageComponent, SubmitErrorComponent, ConfirmDialogModule, DefinitionCompareComponent],
  providers: [ConfirmationService],
  template: `
    <app-list-page [title]="title()" layout="open" [showSearch]="false" [description]="summary()">
      <a before class="rq-action-link back" [routerLink]="back().commands" [queryParams]="back().queryParams"
         [state]="{ returning: true }" data-testid="definition-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> AI definitions
      </a>
      <ng-container ngProjectAs="[actions]">
        @if (target(); as t) {
          @if (comparing()) {
            <p-button [label]="revertLabel()" severity="secondary" [outlined]="true" [loading]="saving()"
                      (onClick)="askRevert()" data-testid="definition-revert" />
            <a class="p-button" [routerLink]="[]" [state]="carried" data-testid="definition-edit">
              <i class="pi pi-pencil" aria-hidden="true"></i> Edit {{ scope().kind }} copy
            </a>
          } @else {
            <a class="p-button p-button-outlined" [routerLink]="[]" [queryParams]="{ view: 'compare' }" [state]="carried"
               data-testid="definition-compare">
              <i class="pi pi-arrows-h" aria-hidden="true"></i> Compare with {{ layerName(t) }}
            </a>
          }
        }
      </ng-container>
      @if (!canManage()) {
        <p class="hint" data-testid="definition-forbidden">
          You don't have permission to manage AI definitions in this project.
        </p>
      } @else {
        @if (!comparing()) { <p class="hint" data-testid="definition-risk">{{ risk }}</p> }
        <app-submit-error [message]="errorMessage()" testid="definition-error"
                          [retryable]="loadFailed()" (retry)="load()" />
        @if (loaded() && comparing()) {
          @if (hasUnsavedChanges()) {
            <p class="hint" data-testid="definition-compare-unsaved">Your unsaved changes aren't in this comparison. They are
              still in the form.</p>
          }
          <app-definition-compare [definition]="current()!" [target]="target()!" [scope]="scope()" />
        } @else if (loaded()) {
          @if (readOnly()) {
            <p class="hint" data-testid="definition-bundled-note">
              This is {{ current()?.source === 'ORGANIZATION' ? "the organization's" : 'the bundled' }}
              definition. Customize it to change it for this {{ scope().kind }}.
            </p>
            <p-button label="Customize" size="small" (onClick)="fork()" [loading]="saving()"
                      data-testid="definition-fork" />
          }
          @if (!isNew() && layer()?.note; as note) {
            <p class="newer" data-testid="definition-newer">
              {{ note }}. This copy was made from v{{ current()?.forkedFromVersion }}. Revert and
              customize again to start from it.
            </p>
          }
          <form class="definition-form" (ngSubmit)="save()" data-testid="definition-form">
            @if (isNew()) {
              <app-field label="Kind" controlId="def-kind">
                <p-select inputId="def-kind" name="kind" [options]="kinds" optionLabel="label"
                          optionValue="value" [(ngModel)]="draft.kind" (onChange)="kindChanged()"
                          data-testid="definition-kind" />
                @if (fieldErrors()['kind']) { <small class="field-error" data-testid="error-kind">{{ fieldErrors()['kind'] }}</small> }
              </app-field>
              <app-field label="Key" controlId="def-key">
                <input appFieldControl pInputText id="def-key" name="key" [(ngModel)]="draft.key"
                       data-testid="definition-key" />
                @if (fieldErrors()['key']) { <small class="field-error" data-testid="error-key">{{ fieldErrors()['key'] }}</small> }
              </app-field>
            } @else {
              <p class="hint" data-testid="definition-identity">
                {{ kindLabel(draft.kind) }} · {{ draft.key }} · v{{ current()?.version }}
              </p>
            }

            <app-field label="Name" controlId="def-name">
              <input appFieldControl pInputText id="def-name" name="displayName"
                     [(ngModel)]="draft.displayName" [disabled]="readOnly()"
                     data-testid="definition-name" />
              @if (fieldErrors()['displayName']) { <small class="field-error">{{ fieldErrors()['displayName'] }}</small> }
            </app-field>

            <fieldset>
              <legend>{{ draft.kind === 'CORPUS' ? 'Sets it analyzes' : 'Entity types' }}
                ({{ draft.kind === 'POLICY' ? 'none: every type' : 'none: the fallback' }})</legend>
              @for (t of scopeOptions(); track t) {
                <span class="check">
                  <p-checkbox [inputId]="'scope-' + t" [binary]="true" [ngModel]="draft.scope.includes(t)"
                              [ngModelOptions]="{ standalone: true }" [disabled]="readOnly()"
                              (ngModelChange)="toggle(draft.scope, t, $event)"
                              [attr.data-testid]="'scope-' + t" />
                  <label [for]="'scope-' + t">{{ t }}</label>
                </span>
              }
              @if (fieldErrors()['scope']) { <small class="field-error" data-testid="error-scope">{{ fieldErrors()['scope'] }}</small> }
            </fieldset>

            <fieldset>
              <legend>Context it reads</legend>
              @for (p of providerOptions(); track p) {
                <span class="check">
                  <p-checkbox [inputId]="'provider-' + p" [binary]="true"
                              [ngModel]="draft.contextProviders.includes(p)"
                              [ngModelOptions]="{ standalone: true }" [disabled]="readOnly()"
                              (ngModelChange)="toggle(draft.contextProviders, p, $event)"
                              [attr.data-testid]="'provider-' + p" />
                  <label [for]="'provider-' + p">{{ p }}</label>
                </span>
              }
              @if (fieldErrors()['contextProviders']) { <small class="field-error" data-testid="error-contextProviders">{{ fieldErrors()['contextProviders'] }}</small> }
            </fieldset>

            <app-field label="Instructions" controlId="def-instructions">
              <textarea appFieldControl pTextarea id="def-instructions" name="instructions" rows="12"
                        [(ngModel)]="draft.instructions" [disabled]="readOnly()"
                        data-testid="definition-instructions"></textarea>
              <span class="count" data-testid="instructions-count">
                {{ draft.instructions.length }} / {{ instructionChars }} characters</span>
              @if (fieldErrors()['instructions']) { <small class="field-error" data-testid="error-instructions">{{ fieldErrors()['instructions'] }}</small> }
            </app-field>

            <fieldset>
              <legend>Finding types</legend>
              @for (v of draft.vocabulary; track $index) {
                <div class="vocab-row">
                  <input pInputText class="vocab-type" [name]="'vocab-type-' + $index" [(ngModel)]="v.type"
                         placeholder="TYPE" [disabled]="readOnly()" aria-label="Finding type"
                         [attr.data-testid]="'vocab-type-' + $index" />
                  <textarea pTextarea class="vocab-desc" rows="2" appAutoGrow
                            [name]="'vocab-desc-' + $index" [(ngModel)]="v.description"
                            placeholder="What it means" [disabled]="readOnly()"
                            aria-label="What the finding type means"
                            [attr.data-testid]="'vocab-desc-' + $index"></textarea>
                  @if (!readOnly()) {
                    <p-button icon="pi pi-times" [text]="true" size="small"
                              ariaLabel="Remove finding type" (onClick)="removeVocabulary($index)"
                              [attr.data-testid]="'vocab-remove-' + $index" />
                  }
                </div>
              }
              @if (!readOnly()) {
                <p-button label="Add finding type" icon="pi pi-plus" [text]="true" size="small"
                          (onClick)="addVocabulary()" data-testid="vocab-add" />
              }
              @if (fieldErrors()['vocabulary']) { <small class="field-error" data-testid="error-vocabulary">{{ fieldErrors()['vocabulary'] }}</small> }
            </fieldset>

            <fieldset>
              <legend>Where it runs</legend>
              <span class="check">
                <p-checkbox inputId="def-local" name="localOnly" [binary]="true"
                            [(ngModel)]="draft.localOnly" [disabled]="readOnly()"
                            data-testid="definition-local-only" />
                <label for="def-local">Local AI provider only (never send this work off the server)</label>
              </span>
            </fieldset>
            @if (otherErrors().length > 0) {
              <ul class="field-error" data-testid="definition-other-errors">
                @for (e of otherErrors(); track $index) { <li>{{ e }}</li> }
              </ul>
            }

            @if (!readOnly()) {
              <div class="form-actions">
                <p-button type="submit" [label]="isNew() ? 'Create' : 'Save'" [loading]="saving()"
                          data-testid="definition-save" />
                @if (!isNew() && layer()?.hasBelow) {
                  <p-button [label]="revertLabel()" severity="secondary" [outlined]="true"
                            (onClick)="askRevert()" [disabled]="saving()" data-testid="definition-revert" />
                }
                @if (!isNew() && !layer()?.hasBelow) {
                  <p-button label="Delete" severity="danger" [outlined]="true"
                            (onClick)="askRemove()" [disabled]="saving()" data-testid="definition-delete" />
                }
              </div>
            }
          </form>
        }
      }
    </app-list-page>
    @if (confirming()) { <p-confirmDialog /> }
  `,
  styles: [`
    .hint { margin: 0 0 0.75rem; color: var(--p-text-muted-color); }
    .newer { color: var(--rq-tag-warning-fg); }
    /* #527: the editor width and the shared field rows (app-field), like the other editors. */
    .definition-form { display: flex; flex-direction: column; max-width: var(--rq-editor-max); }
    app-field input, app-field textarea, app-field p-select { width: 100%; }
    /* Checkbox groups keep fieldset + legend (a group has no single label), drawn as rows. */
    fieldset { border: 0; border-bottom: 1px solid var(--rq-field-divider); margin: 0;
      padding: var(--rq-space-3) 0; display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; }
    legend { padding: 0; margin-bottom: var(--rq-space-2); font-size: var(--rq-text-label-size);
      font-weight: var(--rq-text-label-weight); }
    .check { display: inline-flex; gap: 0.35rem; align-items: center; }
    /* A finding type: the code wide enough for the longest bundled one (34 characters, plus the
       input's padding), the
       description a textarea between two and six lines; on a narrow window they stack. */
    .vocab-row { display: flex; flex-wrap: wrap; gap: 0.5rem; flex-basis: 100%; align-items: flex-start; }
    .vocab-type { flex: 0 1 calc(35ch + 1.75rem); min-width: 0; font-family: var(--p-font-family-mono, monospace); }
    .vocab-desc { flex: 1 1 16rem; min-width: 0; min-height: 3.5em; max-height: 9em;
      overflow-y: auto !important; resize: vertical; }
    .count { display: block; color: var(--p-text-muted-color); font-size: 0.8rem; margin-top: 0.25rem; }
    .field-error { display: block; color: var(--rq-field-error-fg); }
    .form-actions { display: flex; gap: 0.5rem; margin-top: var(--rq-space-4); }
    .back { margin-bottom: var(--rq-space-3); }
  `]
})
export class ProjectDefinitionEditorComponent implements OnInit, DirtyCheckable {
  readonly current = signal<ProjectDefinitionDto | null>(null);
  /** #638: what applies if this copy is reverted; null when there is nothing to revert. */
  readonly target = signal<ProjectDefinitionDto | null>(null);
  readonly loaded = signal(false);
  readonly loadFailed = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly otherErrors = signal<string[]>([]);
  readonly isNew = signal(false);
  /** #370: a project's definition, or an organization's (SystemAdmin, gated by the route). */
  readonly scope = signal<DefinitionScope>({ kind: 'project', name: '' });
  readonly path = computed(() => definitionsPath(this.scope()));
  /** #638: the page is the comparison with {@link target} (`view=compare`), when there is one. */
  private readonly view = signal<string | null>(null);
  readonly comparing = computed(() => this.view() === 'compare' && this.target() !== null);
  /** The list this was opened from, as it was, or the list. */
  readonly back = computed<{ commands: string[]; queryParams: Params }>(() => {
    const scope = this.scope();
    return (scope.kind === 'project' ? openedFromList(this.router, scope.name, 'assistants')
      : openedFromList(this.router, scope.name, 'definitions', 'organizations')) ?? definitionsLink(scope);
  });
  /** Under the title: what it is in effect for. */
  readonly summary = computed(() => {
    const d = this.current();
    if (!d || this.isNew()) return '';
    return d.enabled === false ? `Off in ${this.scope().name}, so not in effect.`
      : d.inEffectFor.length ? `In effect for ${lowerFirst(coverageLabel(d.inEffectFor))} in ${this.scope().name}.`
      : `Not in effect in ${this.scope().name}: other definitions cover its types.`;
  });
  readonly confirming = signal(false);
  readonly carried = carriedListState();
  readonly canManage = computed(() => this.scope().kind === 'organization'
    || this.permissionService.canEdit('AssistantDefinition'));
  readonly layer = computed(() => {
    const d = this.current();
    return d == null ? null : definitionLayer(d, this.scope().kind);
  });
  readonly readOnly = computed(() => !this.isNew() && this.layer()?.writable === false);
  readonly revertLabel = computed(() => {
    const target = this.target();
    return target ? `Revert to ${this.layerName(target)}` : 'Revert';
  });
  readonly title = computed(() => this.isNew() ? 'New AI definition'
    : this.current()?.displayName ?? 'AI definition');

  readonly kinds = [
    { label: 'Policy (a rule checked on every entity it applies to)', value: 'POLICY' },
    { label: 'Review (one per entity type)', value: 'REVIEW' },
    { label: 'Consistency review (relationships across a set)', value: 'CORPUS' },
  ];
  readonly risk = DEFINITION_RISK;
  readonly instructionChars = INSTRUCTION_CHARS;
  readonly kindLabel = kindLabel;

  draft: DefinitionDraft = ProjectDefinitionEditorComponent.empty('POLICY');
  /** The draft as last loaded or saved, for the unsaved-changes guard. */
  private saved = JSON.stringify(this.draft);
  protected projectName = '';
  private key = '';
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AssistantDefinitionsService);
  private readonly permissionService = inject(PermissionService);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  static empty(kind: DefinitionKind): DefinitionDraft {
    return {
      kind, key: '', displayName: '', scope: [],
      contextProviders: kind === 'CORPUS' ? ['corpus-index', 'corpus-candidates'] : ['entity'],
      contextBudgets: {}, instructions: '',
      vocabulary: [{ type: '', description: '', category: 'quality' }], localOnly: false,
    };
  }

  ngOnInit(): void {
    const organization = this.route.snapshot?.data?.['definitionScope'] === 'organization';
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      this.key = params.get('key') ?? '';
      this.scope.set({ kind: organization ? 'organization' : 'project', name: this.projectName });
      if (!organization) {
        await this.permissionService.loadForProject(this.projectName);
      }
      if (this.canManage()) {
        await this.load();
      }
    });
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const was = this.comparing();
        this.view.set(params.get('view'));
        // The link that was followed is gone; the one back is in its place.
        if (this.loaded() && was !== this.comparing()) {
          setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(
            this.comparing() ? '[data-testid="definition-edit"]' : '[data-testid="definition-compare"]')?.focus());
        }
      });
  }

  /** The layer a revert goes to, in a word: "bundled" or "organization". */
  layerName(d: ProjectDefinitionDto): string {
    return d.source === 'ORGANIZATION' ? 'organization' : 'bundled';
  }

  /** True when the form differs from what was last loaded or saved (dirtyCheckGuard). */
  hasUnsavedChanges(): boolean {
    return !this.readOnly() && JSON.stringify(this.draft) !== this.saved;
  }

  scopeOptions(): string[] {
    return this.draft.kind === 'CORPUS' ? CORPUS_SET_KINDS
      : isImportKind(this.draft.kind) ? EXTRACT_TARGETS : REVIEWABLE_TYPES;
  }

  providerOptions(): string[] {
    return this.draft.kind === 'CORPUS' ? CORPUS_PROVIDERS
      : isImportKind(this.draft.kind) ? EXTRACT_PROVIDERS : CONTEXT_PROVIDERS;
  }

  async load(): Promise<void> {
    this.errorMessage.set(null);
    this.loadFailed.set(false);
    if (this.key === 'new') {
      this.isNew.set(true);
      this.draft = ProjectDefinitionEditorComponent.empty('POLICY');
      this.saved = JSON.stringify(this.draft);
      this.loaded.set(true);
      return;
    }
    this.isNew.set(false);
    try {
      const detail = await this.service.get(this.scope(), this.key);
      this.show(detail.definition);
      this.target.set(detail.revertsTo ?? null);
      this.loaded.set(true);
    } catch {
      this.loadFailed.set(true);
      this.errorMessage.set('Failed to load the AI definition.');
    }
    this.cdr.markForCheck();
  }

  kindChanged(): void {
    this.draft = { ...ProjectDefinitionEditorComponent.empty(this.draft.kind),
      key: this.draft.key, displayName: this.draft.displayName,
      instructions: this.draft.instructions, vocabulary: this.draft.vocabulary };
  }

  toggle(list: string[], value: string, on: boolean): void {
    const at = list.indexOf(value);
    if (on && at < 0) list.push(value);
    if (!on && at >= 0) list.splice(at, 1);
  }

  addVocabulary(): void {
    this.draft.vocabulary.push({ type: '', description: '', category: 'quality' });
  }

  removeVocabulary(index: number): void {
    this.draft.vocabulary.splice(index, 1);
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.clearErrors();
    try {
      const result = this.isNew()
        ? await this.service.create(this.scope(), this.draft)
        : await this.service.edit(this.scope(), this.current()!.lockVersion, this.draft);
      if (result.success && result.entity) {
        this.messageService.add({ severity: 'success', life: 3000,
          summary: this.isNew() ? `Created "${result.entity.displayName}"` : 'Saved' });
        if (this.isNew()) {
          this.saved = JSON.stringify(this.draft);
          this.router.navigate(this.path().concat(result.entity.key));
        } else {
          // A write doesn't answer with the project's switch, which it leaves as it was.
          const enabled = this.current()?.enabled ?? null;
          this.show({ ...result.entity, enabled, inEffectFor: enabled === false ? [] : result.entity.inEffectFor });
        }
      } else {
        this.showFailure(result.violations, result.error, isStaleVersion(result));
      }
    } finally {
      this.saving.set(false);
      this.cdr.markForCheck();
    }
  }

  async fork(): Promise<void> {
    this.saving.set(true);
    this.clearErrors();
    try {
      const result = await this.service.fork(this.scope(), this.key);
      if (result.success) {
        await this.load();
      } else {
        this.showFailure(result.violations, result.error, isStaleVersion(result));
      }
    } finally {
      this.saving.set(false);
    }
  }

  /** #638: a revert says what it deletes and what applies after it. */
  askRevert(): void {
    const [current, target] = [this.current(), this.target()];
    if (!current || !target) return;
    this.confirm({
      header: `Revert to ${layerVersion(target.source, target.version)}?`,
      message: `This deletes the ${this.scope().kind}'s copy (v${current.version}). `
        + (current.enabled === false
          ? `The ${layerVersion(target.source, target.version)} definition takes its place, still switched off in ${this.scope().name}.`
          : `The ${layerVersion(target.source, target.version)} definition then applies in ${this.scope().name}.`),
      acceptLabel: 'Revert', accept: () => void this.revert(),
    });
  }

  askRemove(): void {
    this.confirm({
      header: 'Delete this definition?',
      message: `"${this.current()?.displayName}" stops applying in ${this.scope().name}. The issues it raised stay.`,
      acceptLabel: 'Delete', accept: () => void this.remove(),
    });
  }

  /** The button that asked, to give the focus back when the page stays. */
  private opener: HTMLElement | null = null;

  private focusOpener(): void {
    setTimeout(() => this.opener?.focus());
  }

  private confirm(question: Confirmation): void {
    const active = document.activeElement;
    this.opener = active instanceof HTMLElement ? active : null;
    this.confirming.set(true);
    // Once the dialog is there to hear it.
    setTimeout(() => this.confirmationService.confirm({
      rejectLabel: 'Cancel', rejectButtonStyleClass: 'p-button-outlined p-button-secondary',
      reject: () => {
        this.confirming.set(false);
        this.focusOpener();
      },
      ...question,
      message: escapeHtml(question.message ?? ''),
      accept: () => {
        this.confirming.set(false);
        question.accept?.();
      },
    }));
  }

  /**
   * The copy's own version stops a revert of a copy someone else changed. A change to the layer below
   * doesn't touch it, so what a revert brings back is read again first: if it isn't what was shown, the
   * page shows it and nothing is reverted.
   */
  async revert(): Promise<void> {
    const shown = this.target();
    this.saving.set(true);
    this.clearErrors();
    try {
      const detail = await this.service.get(this.scope(), this.key);
      const target = detail.revertsTo ?? null;
      if (target?.source !== shown?.source || target?.version !== shown?.version) {
        this.target.set(target);
        this.errorMessage.set(target
          ? `What a revert brings back has changed: it is ${layerVersion(target.source, target.version)} now. Compare again, then revert.`
          : 'There is nothing below this copy to revert to any more.');
        this.focusOpener();
        return;
      }
    } catch {
      this.errorMessage.set("Couldn't check what a revert brings back. Nothing was changed. Try again.");
      this.focusOpener();
      return;
    } finally {
      this.saving.set(false);
    }
    await this.drop(() => this.service.revert(this.scope(), this.key, this.current()!.lockVersion),
      `Reverted to ${shown ? layerVersion(shown.source, shown.version) : 'the definition below'}`);
  }

  async remove(): Promise<void> {
    await this.drop(() => this.service.delete(this.scope(), this.key,
      this.current()!.lockVersion), 'Deleted');
  }

  private async drop(write: () => Promise<CommandResult>,
                     done: string): Promise<void> {
    this.saving.set(true);
    this.clearErrors();
    try {
      const result = await write();
      if (result.success) {
        this.messageService.add({ severity: 'success', summary: done, life: 3000 });
        this.saved = JSON.stringify(this.draft);
        this.router.navigate(this.back().commands, { queryParams: this.back().queryParams, state: { returning: true } });
      } else {
        this.showFailure(result.violations, result.error, isStaleVersion(result));
        this.focusOpener();
      }
    } finally {
      this.saving.set(false);
    }
  }

  private show(definition: ProjectDefinitionDto): void {
    this.current.set(definition);
    this.draft = {
      kind: definition.kind, key: definition.key, displayName: definition.displayName,
      scope: [...definition.scope], contextProviders: [...definition.contextProviders],
      contextBudgets: { ...definition.contextBudgets }, instructions: definition.instructions,
      vocabulary: definition.vocabulary.map(v => ({ ...v })), localOnly: definition.localOnly,
    };
    this.saved = JSON.stringify(this.draft);
  }

  private clearErrors(): void {
    this.errorMessage.set(null);
    this.fieldErrors.set({});
    this.otherErrors.set([]);
  }

  /** Each problem on its field; the rest listed under the form. */
  private showFailure(violations: FieldViolation[] | null, error: string | null,
                      stale: boolean): void {
    // #482: only a stale version means someone else changed it; another 409 (a key already
    // taken, a business rule) shows the server's message.
    if (stale) {
      this.errorMessage.set('Someone else changed this definition. Reload it and make your'
        + ' change again.');
      return;
    }
    if (!violations || violations.length === 0) {
      this.errorMessage.set(error ?? 'The change failed.');
      return;
    }
    const known = new Set(['key', 'kind', 'displayName', 'scope', 'contextProviders',
      'instructions', 'vocabulary']);
    const byField: Record<string, string> = {};
    const other: string[] = [];
    for (const v of violations) {
      if (v.field && known.has(v.field)) {
        byField[v.field] = byField[v.field] ? `${byField[v.field]} ${v.message}` : v.message;
      } else {
        other.push(v.message);
      }
    }
    this.fieldErrors.set(byField);
    this.otherErrors.set(other);
  }
}

function lowerFirst(text: string): string {
  return text[0].toLowerCase() + text.slice(1);
}
