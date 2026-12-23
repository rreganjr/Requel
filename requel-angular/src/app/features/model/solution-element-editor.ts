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
import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnDestroy, OnInit, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { SelectModule } from '@openng/optimus-ui/select';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState } from '../../shared/entity-editor';
import { AppCardComponent } from '../../shared/app-card';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { ReviewStatusComponent } from '../../shared/review-status';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { TermsUsedComponent } from '../../shared/terms-used';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { isNotFound } from '../../core/http-errors';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { SolutionElementService } from '../../core/solution-element.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { EventStreamService } from '../../core/event-stream.service';
import { AnnouncerService } from '../../core/announcer.service';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import { ModelRelationshipDto } from '../../models/model-relationship';
import {
  CHILD_KIND, hasTechnology, SOLUTION_ELEMENT_KIND_LABELS, SolutionElementDto, SolutionElementKind,
} from '../../models/solution-element';
import { allowedParents } from './model-rules';
import { C4ViewsComponent } from './c4-views';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ItemRef, itemRef } from '../../shared/entity-routes';

const KINDS: readonly SolutionElementKind[] = ['SYSTEM', 'CONTAINER', 'COMPONENT', 'MODULE'];

const STALE_VERSION_MESSAGE =
  'This element was changed elsewhere. Your copy has been refreshed - review the values and continue.';

/**
 * #584: one editor for every kind of solution element. The fields follow the kind: technology
 * for containers and below, external for systems. A new element's kind and parent come from the
 * Model page (`?kind=CONTAINER&parentId=7`); after that the kind is fixed and the parent changes
 * only by a move.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-solution-element-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, AppCardComponent, AppFieldComponent,
            AppFieldControlDirective, ReviewStatusComponent, AiReviewButtonComponent, TermsUsedComponent,
            RouterLink, ReactiveFormsModule, FormsModule, ButtonModule, InputText, TextareaModule,
            CheckboxModule, DialogModule, SelectModule, ConfirmDialogModule, C4ViewsComponent],
  providers: [ConfirmationService],
  template: `
    <div class="solution-element-editor" data-testid="element-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="title()" entityLabel="Solution element"
                         [state]="editorState()" [loadError]="loadError()"
                         [listLink]="['/projects', projectName, 'model']" listLabel="Back to the model"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="element-error"
                         [updateAvailable]="updateAvailable()" updateTestid="element-update-banner"
                         [projectName]="projectName" entityType="SolutionElement" [entityId]="elementId"
                         [showAnnotations]="!isNew()" testid="element-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)" (issueResolved)="onIssueResolved()">
        <ng-container ngProjectAs="[actions]">
          <p-button label="Model" icon="pi pi-list" severity="secondary" data-testid="element-back"
                    [outlined]="true" (onClick)="onBack()" />
          @if (!isNew() && canDelete()) {
            <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="element-delete"
                      [outlined]="true" (onClick)="onDelete()" />
          }
        </ng-container>
        @if (!isNew()) {
          <app-review-status ngProjectAs="[status]" [projectName]="projectName" entityType="SolutionElement"
                             [entityId]="elementId" [version]="version" [review]="review()"
                             (changed)="onReviewChanged($event)" />
        }
        <ng-template rqEditorBody>
          <app-card>
            <dl class="placement">
              <dt>Kind</dt>
              <dd data-testid="element-kind">{{ kindLabel() }}</dd>
              @if (kind() !== 'SYSTEM') {
                <dt>In</dt>
                <dd>
                  @if (parent(); as p) {
                    <a class="entity-link" data-testid="element-parent"
                       [routerLink]="['/projects', projectName, 'model', 'elements', p.entityKey ?? p.id]">{{ p.name }}</a>
                  } @else {
                    <span class="muted" data-testid="element-parent">-</span>
                  }
                  @if (!isNew() && canEdit()) {
                    <p-button label="Move to…" icon="pi pi-arrows-alt" size="small" [text]="true"
                              data-testid="element-move" (onClick)="openMove()" />
                  }
                </dd>
              }
            </dl>

            <app-field label="Name" controlId="name" [control]="form.controls.name"
                       [errorMessages]="nameErrors" [submitted]="submitted()">
              <input appFieldControl pInputText [formControl]="form.controls.name" id="name"
                     [attr.maxlength]="nameMaxLength" placeholder="Element name" data-testid="element-name" />
            </app-field>

            @if (showTechnology()) {
              <app-field label="Technology" controlId="technology" [control]="form.controls.technology"
                         [submitted]="submitted()">
                <input appFieldControl pInputText [formControl]="form.controls.technology" id="technology"
                       maxlength="255" placeholder="Such as Spring Boot or PostgreSQL" data-testid="element-technology" />
              </app-field>
            }

            @if (kind() === 'SYSTEM') {
              <div class="external-row">
                <p-checkbox [formControl]="form.controls.external" [binary]="true" inputId="external"
                            data-testid="element-external" />
                <label for="external">External: a system the project uses but doesn't build</label>
              </div>
            }

            <app-field label="Description" controlId="text" [control]="form.controls.text" [divider]="false"
                       [submitted]="submitted()">
              <textarea appFieldControl pTextarea [formControl]="form.controls.text" id="text" rows="4"
                        appAutoGrow placeholder="What this part does" data-testid="element-text"></textarea>
            </app-field>
            <app-terms-used [projectName]="projectName" [name]="form.controls.name.value" [text]="form.controls.text.value" />

            <div class="form-actions">
              @if (canEdit()) {
                <p-button [label]="isNew() ? 'Create' : 'Save'" icon="pi pi-check" data-testid="element-save"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              }
              @if (!isNew()) {
                <app-ai-review-button entityType="SolutionElement" [entityId]="elementId"
                                      [dirty]="hasUnsavedChanges()" />
              }
            </div>
          </app-card>

          @if (!isNew()) {
            <section class="section" data-testid="element-children">
              <div class="section-header">
                <h2 class="rq-section-title">Contains</h2>
                @if (canEdit()) {
                  <p-button [label]="'Add ' + childLabel()" icon="pi pi-plus" size="small" [outlined]="true"
                            data-testid="element-add-child" (onClick)="onAddChild()" />
                }
              </div>
              @if (children().length) {
                <ul class="plain-list">
                  @for (c of children(); track c.id) {
                    <li><a class="entity-link" data-testid="element-child-link"
                           [routerLink]="['/projects', projectName, 'model', 'elements', c.entityKey ?? c.id]">{{ c.name }}</a></li>
                  }
                </ul>
              } @else {
                <p class="muted">Nothing inside it yet.</p>
              }
            </section>

            <section class="section" data-testid="element-relationships">
              <div class="section-header">
                <h2 class="rq-section-title">Relationships</h2>
                @if (canEditRelationships()) {
                  <p-button label="New relationship from here" icon="pi pi-plus" size="small" [outlined]="true"
                            data-testid="element-new-relationship" (onClick)="onNewRelationship()" />
                  <p-button label="New relationship to here" icon="pi pi-plus" size="small" [outlined]="true"
                            data-testid="element-new-relationship-to" (onClick)="onNewRelationship('to')" />
                }
              </div>
              @if (relationships().length) {
                <ul class="plain-list">
                  @for (r of relationships(); track r.id) {
                    <li data-testid="element-relationship-row">
                      <a class="entity-link" [routerLink]="['/projects', projectName, 'model', 'relationships', r.entityKey ?? r.id]">{{ r.from.name }} → {{ r.to.name }}</a>
                      @if (r.technology) { <span class="muted"> · {{ r.technology }}</span> }
                    </li>
                  }
                </ul>
              } @else {
                <p class="muted">No relationships at this element.</p>
              }
            </section>

            <!-- #585: a system the project builds shows its own C4 views. -->
            @if (kind() === 'SYSTEM' && !element()?.external) {
              <app-c4-views [projectName]="projectName" [systemId]="elementId" [refreshKey]="viewsRefresh()" />
            }
          }
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <p-dialog header="Move to…" [modal]="true" [(visible)]="moveVisible" [style]="{ width: '420px' }"
                    data-testid="element-move-dialog">
            @if (moveOptions().length) {
              <label for="move-parent" class="move-label">New parent for {{ elementName() }}</label>
              <p-select inputId="move-parent" [options]="moveOptions()" optionLabel="label" optionValue="value"
                        [ngModel]="moveTarget()" (ngModelChange)="moveTarget.set($event)"
                        placeholder="Choose a parent" appendTo="body" styleClass="move-select"
                        data-testid="element-move-select" />
            } @else {
              <p class="muted" data-testid="element-move-none">There is nowhere else this element can go.</p>
            }
            <ng-template #footer>
              <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="moveVisible = false" />
              <p-button label="Move" icon="pi pi-check" data-testid="element-move-confirm"
                        [disabled]="moveTarget() == null || moving()" [loading]="moving()" (onClick)="onMove()" />
            </ng-template>
          </p-dialog>
          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>
    </div>
  `,
  styles: [`
    .placement { display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1rem; margin: 0 0 1rem; max-width: 700px; }
    .placement dt { font-weight: 600; }
    .placement dd { margin: 0; display: flex; align-items: center; gap: 0.5rem; }
    .external-row { display: flex; align-items: center; gap: 0.5rem; margin: 0.5rem 0 1rem; }
    .form-actions { margin-top: 1rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .section { margin-top: 2rem; }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
    .plain-list { margin: 0; padding-left: 1.25rem; }
    .plain-list li { margin: 0.25rem 0; }
    .entity-link { color: var(--p-primary-color); text-decoration: underline; }
    .muted { color: var(--p-text-muted-color); }
    .move-label { display: block; margin-bottom: 0.5rem; }
  `]
})
export class SolutionElementEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  readonly element = signal<SolutionElementDto | null>(null);
  readonly elementName = signal('');
  readonly isNew = signal(false);
  readonly kind = signal<SolutionElementKind>('SYSTEM');
  /** The parent: the loaded element's, or for a new one the element named by ?parentId. */
  readonly parent = signal<{ id: number; name: string; entityKey?: string | null } | null>(null);
  readonly allElements = signal<SolutionElementDto[]>([]);
  readonly relationships = signal<ModelRelationshipDto[]>([]);
  readonly review = signal<ReviewDto | null>(null);
  readonly entityKey = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly notFound = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly retryable = signal(false);
  readonly updateAvailable = signal(false);
  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly moving = signal(false);
  readonly moveTarget = signal<number | null>(null);
  /** #585: bumped on every load, so the system's views follow its changes. */
  readonly viewsRefresh = signal(0);
  moveVisible = false;

  readonly canEdit = computed(() => this.permissionService.canEdit('SolutionElement'));
  readonly canDelete = computed(() => this.permissionService.canDelete('SolutionElement'));
  readonly canEditRelationships = computed(() => this.permissionService.canEdit('ModelRelationship'));
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  readonly kindLabel = computed(() => SOLUTION_ELEMENT_KIND_LABELS[this.kind()] ?? this.kind());
  readonly title = computed(() => this.isNew() ? 'New ' + this.kindLabel().toLowerCase() : this.elementName());
  readonly showTechnology = computed(() => hasTechnology(this.kind()));
  readonly childLabel = computed(() => SOLUTION_ELEMENT_KIND_LABELS[CHILD_KIND[this.kind()]].toLowerCase());
  readonly children = computed(() => this.element()?.children ?? []);
  /** The parents a move may pick, labelled with their kind. */
  readonly moveOptions = computed(() => {
    const e = this.element();
    if (!e) return [];
    return allowedParents(e, this.allElements()).map(p => ({
      label: `${p.name} (${SOLUTION_ELEMENT_KIND_LABELS[p.kind]})`, value: p.id,
    }));
  });

  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;
  readonly nameErrors = { required: 'An element needs a name.' };
  readonly form = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)], nonNullable: true,
    }),
    text: new FormControl('', { nonNullable: true }),
    technology: new FormControl('', { nonNullable: true }),
    external: new FormControl(false, { nonNullable: true }),
  });

  elementId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  version: number | null = null;
  projectName = '';
  private sseBound = false;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly elementService = inject(SolutionElementService);
  private readonly relationshipService = inject(ModelRelationshipService);
  private readonly commandService = inject(CommandService);
  private readonly permissionService = inject(PermissionService);
  private readonly projectService = inject(ProjectService);
  private readonly eventStreamService = inject(EventStreamService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);
  private readonly announcer = inject(AnnouncerService);
  private readonly artifactName = inject(ArtifactNameService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly leafNameSync = effect(() => {
    const name = this.elementName();
    if (name && !this.isNew()) this.artifactName.set(name);
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      const idParam = params.get('elementId') ?? '';
      if (idParam === 'new') {
        const query = this.route.snapshot.queryParamMap;
        const kind = query.get('kind') as SolutionElementKind | null;
        const parentId = Number(query.get('parentId'));
        this.isNew.set(true);
        this.element.set(null);
        this.elementId = null;
        this.version = null;
        this.review.set(null);
        this.kind.set(kind && KINDS.includes(kind) ? kind : 'SYSTEM');
        this.parent.set(null);
        this.submitted.set(false);
        this.form.reset({ name: '', text: '', technology: '', external: false });
        this.loading.set(false);
        this.loadError.set(null);
        this.notFound.set(false);
        await this.permissionService.loadForProject(this.projectName);
        if (this.kind() !== 'SYSTEM' && Number.isFinite(parentId) && parentId > 0) {
          await this.loadElements();
          const p = this.allElements().find(e => e.id === parentId);
          if (p) this.parent.set({ id: p.id, name: p.name, entityKey: p.entityKey });
        }
        return;
      }
      this.isNew.set(false);
      this.pageRef = itemRef(idParam);
      if (this.pageRef == null) {
        this.loading.set(false);
        this.notFound.set(true);
        return;
      }
      this.elementId = typeof this.pageRef === 'number' ? this.pageRef : null;
      await this.permissionService.loadForProject(this.projectName);
      await this.loadElement();
    });
  }

  ngOnDestroy(): void {
    if (this.elementId) {
      void this.eventStreamService.removeSubscription('SolutionElement', this.elementId);
    }
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  canSave(): boolean {
    if (this.saving() || this.form.invalid) return false;
    if (this.isNew()) return this.kind() === 'SYSTEM' || this.parent() != null;
    return this.form.dirty;
  }

  retryLoad(): void {
    void this.loadElement();
  }

  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.form.markAsPristine();
    await this.loadElement(false);
    this.announcer.announce('Element reloaded.');
  }

  onIssueResolved(): void {
    const dirty = this.hasUnsavedChanges();
    void this.loadElement(false);
    if (dirty) this.updateAvailable.set(true);
  }

  onReviewChanged(entity: ReviewedEntity): void {
    this.version = entity.version;
    this.takeReview(entity);
  }

  private takeReview(dto: { review?: ReviewDto | null; entityKey?: string | null } | null | undefined): void {
    if (dto && dto.review !== undefined) this.review.set(dto.review ?? null);
    if (dto?.entityKey) this.entityKey.set(dto.entityKey);
  }

  private async loadElements(): Promise<void> {
    try {
      this.allElements.set(await this.elementService.listElements(this.projectName));
    } catch {
      this.allElements.set([]);
    }
  }

  private async loadElement(skeleton = true): Promise<void> {
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const [e, all, relationships] = await Promise.all([
        this.elementService.getElement(this.projectName, this.elementId ?? this.pageRef!),
        this.elementService.listElements(this.projectName).catch(() => [] as SolutionElementDto[]),
        this.relationshipService.listRelationships(this.projectName).catch(() => [] as ModelRelationshipDto[]),
      ]);
      this.elementId = e.id;
      this.element.set(e);
      this.version = e.version;
      this.kind.set(e.kind);
      this.parent.set(e.parent?.id != null ? { id: e.parent.id, name: e.parent.name, entityKey: e.parent.entityKey } : null);
      this.takeReview(e);
      this.allElements.set(all);
      this.viewsRefresh.update(n => n + 1);
      this.relationships.set(relationships.filter(r =>
        (r.from.entityType === 'SolutionElement' && r.from.id === e.id)
        || (r.to.entityType === 'SolutionElement' && r.to.id === e.id)));
      if (!this.hasUnsavedChanges()) {
        this.elementName.set(e.name);
        this.form.reset({ name: e.name, text: e.text ?? '', technology: e.technology ?? '',
          external: !!e.external });
      }
    } catch (err) {
      if (skeleton && isNotFound(err)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load the element.');
      } else {
        this.showError('Failed to load the element.');
      }
    } finally {
      if (skeleton) this.loading.set(false);
    }
    this.bindEvents();
  }

  private bindEvents(): void {
    if (!this.elementId || this.sseBound) return;
    this.sseBound = true;
    void this.eventStreamService.addSubscription('SolutionElement', this.elementId);
    this.eventStreamService.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(envelope => {
      if (envelope.targetType !== 'SolutionElement' || envelope.targetId !== this.elementId) return;
      if (envelope.eventType === 'TargetDeleted') {
        this.announcer.announce('This element was deleted in another session.');
        return;
      }
      const dirty = this.hasUnsavedChanges();
      void this.loadElement(false);
      if (dirty) this.updateAvailable.set(true);
    });
  }

  private showError(message: string | null): void {
    this.errorMessage.set(message);
    this.retryable.set(false);
  }

  async onSave(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.form);
    try {
      const { name, text, technology, external } = this.form.getRawValue();
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        solutionElementId: this.elementId,
        name,
        description: text,
      };
      if (this.isNew()) {
        input['kind'] = this.kind();
        input['parentId'] = this.parent()?.id ?? null;
      }
      if (this.showTechnology()) input['technology'] = technology;
      if (this.kind() === 'SYSTEM') input['external'] = external;
      if (this.version != null) input['version'] = this.version;

      const result = await this.commandService.execute('EditSolutionElement', input);
      if (!result.success) {
        if (isStaleVersion(result) && this.elementId != null) {
          await this.loadElement(false);
          this.showError(STALE_VERSION_MESSAGE);
          return;
        }
        const unresolved = applyCommandErrors(this.form, result.violations);
        this.showError(unresolved.length ? unresolved.join('; ') : refusalMessage(result, 'Save failed.'));
        this.retryable.set(isNetworkError(result));
        return;
      }
      const saved = result.entity as SolutionElementDto | null;
      this.form.markAsPristine();
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: `${this.kindLabel()} saved.` });
      if (this.isNew()) {
        this.projectService.notifyTreeChanged();
        if (saved) {
          this.router.navigate(['/projects', this.projectName, 'model', 'elements', saved.entityKey ?? saved.id], { replaceUrl: true });
        }
        return;
      }
      if (saved) {
        this.version = saved.version;
        this.takeReview(saved);
        this.elementName.set(saved.name);
        this.element.set(saved);
      }
    } catch {
      this.showError('Save failed.');
    } finally {
      this.saving.set(false);
    }
  }

  openMove(): void {
    this.moveTarget.set(null);
    this.moveVisible = true;
  }

  async onMove(): Promise<void> {
    const target = this.moveTarget();
    if (target == null || this.elementId == null) return;
    this.moving.set(true);
    try {
      const result = await this.commandService.execute('MoveSolutionElement', {
        projectName: this.projectName,
        solutionElementId: this.elementId,
        parentId: target,
      });
      if (result.success) {
        this.moveVisible = false;
        const to = this.allElements().find(e => e.id === target)?.name ?? 'its new parent';
        this.messageService.add({ severity: 'success', summary: 'Moved', detail: `Moved to ${to}.` });
        this.announcer.announce(`${this.elementName()} moved to ${to}.`);
        this.projectService.notifyTreeChanged();
        await this.loadElement(false);
      } else {
        this.showError(refusalMessage(result, 'The move failed.'));
        this.moveVisible = false;
      }
    } finally {
      this.moving.set(false);
    }
  }

  onAddChild(): void {
    this.router.navigate(['/projects', this.projectName, 'model', 'elements', 'new'],
      { queryParams: { kind: CHILD_KIND[this.kind()], parentId: this.elementId } });
  }

  /** "New relationship from here", or #609 "to here": the form opens with that end chosen. */
  onNewRelationship(end: 'from' | 'to' = 'from'): void {
    this.router.navigate(['/projects', this.projectName, 'model', 'relationships', 'new'],
      { queryParams: end === 'from'
        ? { fromType: 'SolutionElement', fromId: this.elementId }
        : { toType: 'SolutionElement', toId: this.elementId } });
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: `Delete ${this.elementName()} and everything inside it? The relationships at them are deleted too.`,
      accept: async () => {
        const result = await this.commandService.execute('DeleteSolutionElement', {
          projectName: this.projectName,
          solutionElementId: this.elementId,
          version: this.version,
        });
        if (result.success) {
          this.projectService.notifyTreeChanged();
          this.form.markAsPristine();
          this.router.navigate(['/projects', this.projectName, 'model']);
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      },
    });
  }

  onBack(): void {
    this.router.navigate(['/projects', this.projectName, 'model']);
  }
}
