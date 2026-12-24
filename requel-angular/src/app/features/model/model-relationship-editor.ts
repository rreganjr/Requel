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
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnDestroy, OnInit, signal, ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState } from '../../shared/entity-editor';
import { AppCardComponent } from '../../shared/app-card';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { ReviewStatusComponent } from '../../shared/review-status';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { isNotFound } from '../../core/http-errors';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { SolutionElementService } from '../../core/solution-element.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { ActorService } from '../../core/actor.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { EventStreamService } from '../../core/event-stream.service';
import { AnnouncerService } from '../../core/announcer.service';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ModelRelationshipDto } from '../../models/model-relationship';
import { SolutionElementDto } from '../../models/solution-element';
import { forbiddenEnds } from './model-rules';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ItemRef, itemRef } from '../../shared/entity-routes';
import { carriedListState, returnToList } from '../../shared/list-return';

const STALE_VERSION_MESSAGE =
  'This relationship was changed elsewhere. Your copy has been refreshed - review the values and continue.';

/**
 * #584: a relationship between an actor and an element, or two elements. On create the From and
 * To pickers hide the ends the rules forbid (#583) and the ones that already have a relationship
 * that way; once created the ends are fixed, and the technology, description and use cases can
 * change.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-relationship-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, AppCardComponent, AppFieldComponent,
            AppFieldControlDirective, ReviewStatusComponent, AiReviewButtonComponent, EntitySelectorDialogComponent,
            RelationshipSectionComponent, RouterLink, NgTemplateOutlet, ReactiveFormsModule, ButtonModule, InputText, TextareaModule,
            ConfirmDialogModule],
  providers: [ConfirmationService],
  template: `
    <div class="relationship-editor" data-testid="relationship-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="title()" entityLabel="Relationship"
                         [state]="editorState()" [loadError]="loadError()"
                         [listLink]="['/projects', projectName, 'model']" listLabel="Back to the model"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="relationship-error"
                         [updateAvailable]="updateAvailable()" updateTestid="relationship-update-banner"
                         [projectName]="projectName" entityType="ModelRelationship" [entityId]="relationshipId"
                         [showAnnotations]="!isNew()" testid="relationship-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)" (issueResolved)="onIssueResolved()">
        <ng-container ngProjectAs="[actions]">
          <p-button label="Model" icon="pi pi-list" severity="secondary" data-testid="relationship-back"
                    [outlined]="true" (onClick)="onBack()" />
          @if (!isNew() && canDelete()) {
            <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="relationship-delete"
                      [outlined]="true" (onClick)="onDelete()" />
          }
        </ng-container>
        @if (!isNew()) {
          <app-review-status ngProjectAs="[status]" [projectName]="projectName" entityType="ModelRelationship"
                             [entityId]="relationshipId" [version]="version" [review]="review()"
                             (changed)="onReviewChanged($event)" />
        }
        <ng-template rqEditorBody>
          <app-card>
            <dl class="ends">
              <dt>From</dt>
              <dd>
                <ng-container [ngTemplateOutlet]="endView" [ngTemplateOutletContext]="{ $implicit: from(), which: 'from' }" />
              </dd>
              @if (canEdit() && from() && to()) {
                <dt><span class="rq-visually-hidden">Direction</span></dt>
                <dd>
                  <p-button label="Swap" icon="pi pi-arrow-right-arrow-left" size="small" [text]="true"
                            data-testid="relationship-swap" [disabled]="saving()" (onClick)="onSwap()" />
                </dd>
              }
              <dt>To</dt>
              <dd>
                <ng-container [ngTemplateOutlet]="endView" [ngTemplateOutletContext]="{ $implicit: to(), which: 'to' }" />
              </dd>
            </dl>
            @if (isNew()) {
              <p class="muted hint" data-testid="relationship-hint">Ends are actors or solution elements. Use cases aren't ends; cite the ones this relationship helps realize below. Two actors can't be related, nor an element to itself or to an element inside it or containing it.</p>
            }

            <app-field label="Technology" controlId="technology" [control]="form.controls.technology"
                       [submitted]="submitted()">
              <input appFieldControl pInputText [formControl]="form.controls.technology" id="technology"
                     maxlength="255" placeholder="Such as HTTPS or JDBC" data-testid="relationship-technology" />
            </app-field>
            <app-field label="Description" controlId="text" [control]="form.controls.text" [divider]="false"
                       [submitted]="submitted()">
              <textarea appFieldControl pTextarea [formControl]="form.controls.text" id="text" rows="3"
                        appAutoGrow placeholder="What flows along it" data-testid="relationship-text"></textarea>
            </app-field>

            <div class="form-actions">
              @if (canEdit()) {
                <p-button [label]="isNew() ? 'Create' : 'Save'" icon="pi pi-check" data-testid="relationship-save"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              }
              @if (!isNew()) {
                <app-ai-review-button entityType="ModelRelationship" [entityId]="relationshipId"
                                      [dirty]="hasUnsavedChanges()" />
              }
            </div>
          </app-card>

          <app-relationship-section #useCasesSection
            title="Use cases it realizes" [showHeading]="true"
            [items]="useCases()" [headers]="['Name']"
            [canAdd]="canEdit()" [canRemove]="canEdit()"
            addLabel="Add Use Case" addTestid="relationship-add-use-case"
            removeTestid="relationship-remove-use-case" rowTestid="relationship-use-case-row"
            testid="relationship-use-cases"
            emptyText="No use cases yet."
            [removeAriaLabel]="useCaseRemoveAria" [trackBy]="trackById"
            (add)="showUseCaseSelector = true" (remove)="onRemoveUseCase($event)">
            <ng-template #row let-u>
              <td><a class="entity-link" data-testid="relationship-use-case-link"
                     [routerLink]="['/projects', projectName, 'use-cases', u.entityKey ?? u.id]">{{ u.name }}</a></td>
            </ng-template>
          </app-relationship-section>
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <app-entity-selector-dialog
            [entityTypes]="endTypes" [title]="choosing === 'from' ? 'Choose the From end' : 'Choose the To end'"
            [projectName]="projectName" [excludeRefs]="excludedEnds()"
            [visible]="showEndSelector"
            (selected)="onEndSelected($event)" (closed)="showEndSelector = false" />
          <app-entity-selector-dialog
            entityType="UseCase" [projectName]="projectName" [excludeIds]="useCaseIds()"
            [visible]="showUseCaseSelector"
            (selected)="onUseCaseSelected($event)" (closed)="showUseCaseSelector = false" />
          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>
    </div>

    <ng-template #endView let-end let-which="which">
      @if (end) {
        @if (endLink(end); as link) {
          <a class="entity-link" [attr.data-testid]="'relationship-' + which" [state]="modelState" [routerLink]="link">{{ end.name }}</a>
        } @else {
          <span [attr.data-testid]="'relationship-' + which">{{ end.name }}</span>
        }
        <span class="muted">({{ end.entityType === 'Actor' ? 'actor' : 'solution element' }})</span>
      } @else {
        <span class="muted" [attr.data-testid]="'relationship-' + which">Not chosen</span>
      }
      @if (canEdit()) {
        <p-button [label]="end ? 'Change' : 'Choose…'" size="small" [text]="true"
                  [attr.data-testid]="'relationship-choose-' + which" (onClick)="openEndSelector(which)" />
      }
    </ng-template>
  `,
  styles: [`
    .ends { display: grid; grid-template-columns: max-content 1fr; gap: 0.5rem 1rem; margin: 0 0 1rem; max-width: 700px; }
    .ends dt { font-weight: 600; align-self: center; }
    .ends dd { margin: 0; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .hint { font-size: 0.875rem; margin: 0 0 1rem; }
    .form-actions { margin-top: 1rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .entity-link { color: var(--p-primary-color); text-decoration: underline; }
    .muted { color: var(--p-text-muted-color); }
  `]
})
export class ModelRelationshipEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  readonly relationship = signal<ModelRelationshipDto | null>(null);
  readonly relationshipName = signal('');
  readonly isNew = signal(false);
  readonly from = signal<EntityReferenceDto | null>(null);
  readonly to = signal<EntityReferenceDto | null>(null);
  readonly useCases = signal<EntityReferenceDto[]>([]);
  readonly useCaseIds = computed(() => this.useCases().map(u => u.id).filter((id): id is number => id != null));
  readonly actors = signal<EntityReferenceDto[]>([]);
  readonly elements = signal<SolutionElementDto[]>([]);
  readonly existing = signal<ModelRelationshipDto[]>([]);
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
  /** Which end the selector is choosing. */
  choosing: 'from' | 'to' = 'from';
  private readonly choosingSignal = signal<'from' | 'to'>('from');
  showEndSelector = false;
  showUseCaseSelector = false;
  readonly endTypes = ['Actor', 'SolutionElement'];
  @ViewChild('useCasesSection') useCasesSection?: RelationshipSectionComponent<EntityReferenceDto>;

  readonly canEdit = computed(() => this.permissionService.canEdit('ModelRelationship'));
  readonly canDelete = computed(() => this.permissionService.canDelete('ModelRelationship'));
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  readonly title = computed(() => {
    if (!this.isNew()) return this.relationshipName();
    const f = this.from(), t = this.to();
    return f && t ? `New relationship: ${f.name} → ${t.name}` : 'New relationship';
  });
  /** The ends the selector hides: those the rules forbid opposite the other end. */
  readonly excludedEnds = computed(() => {
    const which = this.choosingSignal();
    const other = which === 'from' ? this.to() : this.from();
    return forbiddenEnds(other, which, this.actors(), this.elements(), this.existing());
  });

  readonly form = new FormGroup({
    text: new FormControl('', { nonNullable: true }),
    technology: new FormControl('', { nonNullable: true }),
  });

  relationshipId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  version: number | null = null;
  projectName = '';
  /** #621: where on the Model page this was opened from, kept while moving between its editors. */
  protected readonly modelState = carriedListState();
  private sseBound = false;
  useCaseRemoveAria = (u: EntityReferenceDto): string => 'Remove use case ' + u.name;
  trackById = (r: EntityReferenceDto) => r.id;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly elementService = inject(SolutionElementService);
  private readonly relationshipService = inject(ModelRelationshipService);
  private readonly actorService = inject(ActorService);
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
    const name = this.relationshipName();
    if (name && !this.isNew()) this.artifactName.set(name);
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      const idParam = params.get('relationshipId') ?? '';
      if (idParam === 'new') {
        this.isNew.set(true);
        this.relationship.set(null);
        this.relationshipId = null;
        this.version = null;
        this.review.set(null);
        this.from.set(null);
        this.to.set(null);
        this.useCases.set([]);
        this.submitted.set(false);
        this.form.reset({ text: '', technology: '' });
        this.loading.set(false);
        this.loadError.set(null);
        this.notFound.set(false);
        await this.permissionService.loadForProject(this.projectName);
        await this.loadChoices();
        this.prefillFromQuery();
        return;
      }
      this.isNew.set(false);
      this.pageRef = itemRef(idParam);
      if (this.pageRef == null) {
        this.loading.set(false);
        this.notFound.set(true);
        return;
      }
      this.relationshipId = typeof this.pageRef === 'number' ? this.pageRef : null;
      await this.permissionService.loadForProject(this.projectName);
      await this.loadRelationship();
      // #609: Change and Swap on a saved relationship check the same end rules.
      if (this.canEdit()) await this.loadChoices();
    });
  }

  ngOnDestroy(): void {
    if (this.relationshipId) {
      void this.eventStreamService.removeSubscription('ModelRelationship', this.relationshipId);
    }
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  canSave(): boolean {
    if (this.saving()) return false;
    if (this.isNew()) return this.from() != null && this.to() != null;
    return this.form.dirty;
  }

  /** An end's page: an actor's editor, or an element's under the model. */
  endLink(end: EntityReferenceDto): unknown[] | null {
    if (end.id == null) return null;
    return end.entityType === 'Actor'
      ? ['/projects', this.projectName, 'actors', end.entityKey ?? end.id]
      : ['/projects', this.projectName, 'model', 'elements', end.entityKey ?? end.id];
  }

  /** The actors, elements and relationships the pickers' rules need. */
  private async loadChoices(): Promise<void> {
    const [actors, elements, existing] = await Promise.all([
      this.actorService.listActors(this.projectName).catch(() => []),
      this.elementService.listElements(this.projectName).catch(() => [] as SolutionElementDto[]),
      this.relationshipService.listRelationships(this.projectName).catch(() => [] as ModelRelationshipDto[]),
    ]);
    this.actors.set(actors.map(a => ({ entityType: 'Actor', id: a.id, name: a.name })));
    this.elements.set(elements);
    this.existing.set(existing);
  }

  /** "New relationship from here" (or #609 "to here") on an element passes that end in the query. */
  private prefillFromQuery(): void {
    const query = this.route.snapshot.queryParamMap;
    for (const which of ['from', 'to'] as const) {
      const type = query.get(which + 'Type');
      const id = Number(query.get(which + 'Id'));
      if (!type || !Number.isFinite(id)) continue;
      const end = this.endRef(type, id);
      if (end) (which === 'from' ? this.from : this.to).set(end);
    }
  }

  private endRef(type: string, id: number | null): EntityReferenceDto | undefined {
    return type === 'Actor'
      ? this.actors().find(a => a.id === id)
      : this.elements().filter(e => e.id === id).map(e => ({ entityType: 'SolutionElement', id: e.id, name: e.name }))[0];
  }

  retryLoad(): void {
    void this.loadRelationship();
  }

  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.form.markAsPristine();
    await this.loadRelationship(false);
    this.announcer.announce('Relationship reloaded.');
  }

  onIssueResolved(): void {
    const dirty = this.hasUnsavedChanges();
    void this.loadRelationship(false);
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

  private apply(r: ModelRelationshipDto, form: boolean): void {
    this.relationship.set(r);
    this.version = r.version;
    this.from.set(r.from);
    this.to.set(r.to);
    this.useCases.set(r.useCases ?? []);
    this.takeReview(r);
    this.relationshipName.set(r.name);
    if (form) {
      this.form.reset({ text: r.text ?? '', technology: r.technology ?? '' });
    }
  }

  private async loadRelationship(skeleton = true): Promise<void> {
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const r = await this.relationshipService.getRelationship(this.projectName, this.relationshipId ?? this.pageRef!);
      this.relationshipId = r.id;
      this.apply(r, !this.hasUnsavedChanges());
    } catch (err) {
      if (skeleton && isNotFound(err)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load the relationship.');
      } else {
        this.showError('Failed to load the relationship.');
      }
    } finally {
      if (skeleton) this.loading.set(false);
    }
    this.bindEvents();
  }

  private bindEvents(): void {
    if (!this.relationshipId || this.sseBound) return;
    this.sseBound = true;
    void this.eventStreamService.addSubscription('ModelRelationship', this.relationshipId);
    this.eventStreamService.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(envelope => {
      if (envelope.targetType !== 'ModelRelationship' || envelope.targetId !== this.relationshipId) return;
      if (envelope.eventType === 'TargetDeleted') {
        this.announcer.announce('This relationship was deleted in another session.');
        return;
      }
      const dirty = this.hasUnsavedChanges();
      void this.loadRelationship(false);
      if (dirty) this.updateAvailable.set(true);
    });
  }

  private showError(message: string | null): void {
    this.errorMessage.set(message);
    this.retryable.set(false);
  }

  openEndSelector(which: 'from' | 'to'): void {
    this.choosing = which;
    this.choosingSignal.set(which);
    this.showEndSelector = true;
  }

  onEndSelected(end: EntityReferenceDto): void {
    this.showEndSelector = false;
    if (!this.isNew()) {
      // #609: a saved relationship's end changes at once, under the same rules.
      const from = this.choosing === 'from' ? end : this.from();
      const to = this.choosing === 'to' ? end : this.to();
      if (from && to) void this.saveEnds(from, to, 'End changed.');
      return;
    }
    if (this.choosing === 'from') {
      this.from.set(end);
    } else {
      this.to.set(end);
    }
  }

  /**
   * #609: exchange the ends. A new relationship swaps them in the form; a saved one saves the
   * swap, keeping its description, technology and use cases. Refused first, with the reason, when
   * a relationship already goes the other way.
   */
  async onSwap(): Promise<void> {
    const from = this.from(), to = this.to();
    if (!from || !to) return;
    if (this.isNew()) {
      this.from.set(to);
      this.to.set(from);
      return;
    }
    await this.saveEnds(to, from, 'Swapped.');
  }

  /** The problem with these ends for this relationship, by the rules the pickers use, or null. */
  private endsProblem(from: EntityReferenceDto, to: EntityReferenceDto): string | null {
    const others = this.existing().filter(r => r.id !== this.relationshipId);
    const clash = others.find(r => r.from.entityType === from.entityType && r.from.id === from.id
      && r.to.entityType === to.entityType && r.to.id === to.id);
    if (clash) return `${from.name} → ${to.name} already exists.`;
    const forbidden = forbiddenEnds(from, 'to', this.actors(), this.elements(), []);
    if (forbidden.some(f => f.entityType === to.entityType && f.id === to.id)) {
      return `${from.name} and ${to.name} can't be related.`;
    }
    return null;
  }

  private async saveEnds(from: EntityReferenceDto, to: EntityReferenceDto, done: string): Promise<void> {
    const problem = this.endsProblem(from, to);
    if (problem) {
      this.showError(problem);
      return;
    }
    this.saving.set(true);
    this.showError(null);
    try {
      const input: Record<string, unknown> = {
        projectName: this.projectName, relationshipId: this.relationshipId,
        fromType: from.entityType, fromId: from.id, toType: to.entityType, toId: to.id,
      };
      if (this.version != null) input['version'] = this.version;
      const result = await this.commandService.execute('EditModelRelationship', input);
      if (!result.success) {
        if (isStaleVersion(result) && this.relationshipId != null) {
          await this.loadRelationship(false);
          this.showError(STALE_VERSION_MESSAGE);
          return;
        }
        this.showError(refusalMessage(result, 'The ends could not be changed.'));
        return;
      }
      const saved = result.entity as ModelRelationshipDto | null;
      if (saved) {
        this.relationship.set(saved);
        this.version = saved.version;
        this.from.set(saved.from);
        this.to.set(saved.to);
        this.relationshipName.set(saved.name);
        this.takeReview(saved);
        this.existing.update(list => list.map(r => r.id === saved.id ? saved : r));
      }
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: done });
      this.announcer.announce(done);
    } finally {
      this.saving.set(false);
    }
  }

  async onSave(): Promise<void> {
    this.submitted.set(true);
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.form);
    try {
      const { text, technology } = this.form.getRawValue();
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        relationshipId: this.relationshipId,
        description: text,
        technology,
      };
      if (this.isNew()) {
        input['fromType'] = this.from()?.entityType;
        input['fromId'] = this.from()?.id;
        input['toType'] = this.to()?.entityType;
        input['toId'] = this.to()?.id;
        // #609: the use cases chosen before it existed are cited as it's created.
        input['useCaseIds'] = this.useCaseIds();
      }
      if (this.version != null) input['version'] = this.version;
      const result = await this.commandService.execute('EditModelRelationship', input);
      if (!result.success) {
        if (isStaleVersion(result) && this.relationshipId != null) {
          await this.loadRelationship(false);
          this.showError(STALE_VERSION_MESSAGE);
          return;
        }
        const unresolved = applyCommandErrors(this.form, result.violations);
        this.showError(unresolved.length ? unresolved.join('; ') : refusalMessage(result, 'Save failed.'));
        this.retryable.set(isNetworkError(result));
        return;
      }
      const saved = result.entity as ModelRelationshipDto | null;
      this.form.markAsPristine();
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Relationship saved.' });
      if (this.isNew()) {
        this.projectService.notifyTreeChanged();
        if (saved) {
          this.router.navigate(['/projects', this.projectName, 'model', 'relationships', saved.entityKey ?? saved.id],
            { replaceUrl: true, state: this.modelState });
        }
        return;
      }
      if (saved) this.apply(saved, false);
    } catch {
      this.showError('Save failed.');
    } finally {
      this.saving.set(false);
    }
  }

  /** Association results carry the relationship; an older one than we hold is ignored. */
  private applyAssociationResult(entity: ModelRelationshipDto | null): void {
    if (!entity || (this.version != null && entity.version < this.version)) return;
    this.version = entity.version;
    this.useCases.set(entity.useCases ?? []);
    this.takeReview(entity);
  }

  async onUseCaseSelected(useCase: EntityReferenceDto): Promise<void> {
    this.showUseCaseSelector = false;
    if (this.isNew()) {
      // #609: held here until Create sends them.
      this.useCases.update(list => [...list, useCase]);
      this.useCasesSection?.announceAdded(useCase.name);
      return;
    }
    const result = await this.commandService.execute('AddUseCaseToRelationship', {
      projectName: this.projectName, relationshipId: this.relationshipId, useCaseId: useCase.id,
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as ModelRelationshipDto | null);
      this.useCasesSection?.announceAdded(useCase.name);
    } else {
      this.showError(refusalMessage(result, 'Failed to add the use case.'));
    }
  }

  async onRemoveUseCase(useCase: EntityReferenceDto): Promise<void> {
    if (this.isNew()) {
      this.useCases.update(list => list.filter(u => u.id !== useCase.id));
      this.useCasesSection?.announceRemoved(useCase.name);
      return;
    }
    const result = await this.commandService.execute('RemoveUseCaseFromRelationship', {
      projectName: this.projectName, relationshipId: this.relationshipId, useCaseId: useCase.id,
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as ModelRelationshipDto | null);
      this.useCasesSection?.announceRemoved(useCase.name);
    } else {
      this.showError(refusalMessage(result, 'Failed to remove the use case.'));
    }
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: `Delete the relationship ${this.relationshipName()}? Its ends and use cases stay.`,
      accept: async () => {
        const result = await this.commandService.execute('DeleteModelRelationship', {
          projectName: this.projectName, relationshipId: this.relationshipId, version: this.version,
        });
        if (result.success) {
          this.projectService.notifyTreeChanged();
          this.form.markAsPristine();
          returnToList(this.router, this.projectName, 'model');
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      },
    });
  }

  onBack(): void {
    returnToList(this.router, this.projectName, 'model');
  }
}
