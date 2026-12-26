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
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnDestroy, OnInit, afterNextRender, computed, effect,
  inject, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ActorService } from '../../core/actor.service';
import { AnnouncerService } from '../../core/announcer.service';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { CommandService, isNetworkError, isStaleVersion } from '../../core/command.service';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { EventStreamService } from '../../core/event-stream.service';
import { isNotFound } from '../../core/http-errors';
import { PermissionService } from '../../core/permission.service';
import { ScenarioService } from '../../core/scenario.service';
import { ScenarioUseDto, StepDetailDto } from '../../models/scenario';
import { StreamEventEnvelope } from '../../models/stream';
import {
  actionOf, actorOf, actorRoleChoices, actorRoleFieldsOf, fromActorRoleChoice, readsAs, toActorRoleChoice,
} from '../../shared/actor-role';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppTagComponent } from '../../shared/app-tag';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { EntityEditorComponent, EntityEditorState, EntityEditorTab, EntityEditorTabDirective } from '../../shared/entity-editor';
import { ItemRef, itemRef } from '../../shared/entity-routes';
import { applyCommandErrors, clearServerErrors, notBlank } from '../../shared/form-errors';
import { carriedListState, openedFromList } from '../../shared/list-return';
import { paragraphsOf } from '../../shared/paragraphs';
import { rebaseForm } from '../../shared/rebase-form';
import { SCENARIO_TYPE_OPTIONS, scenarioTypeTone } from '../../shared/scenario-type';
import { TermsUsedComponent } from '../../shared/terms-used';
import { ScenarioReturn, readScenarioReturn, returnScenario, scenarioReturnLink } from '../../shared/use-case-return';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';

/** The part of the page that lists the scenarios, as a link to it names it. */
export const USED_IN_FRAGMENT = 'used-in';

const STALE_VERSION_MESSAGE =
  'This step was changed elsewhere, so nothing was saved. Your changes are still here. Review them, then save again.';
const STALE_AND_UNREAD_MESSAGE =
  'This step was changed elsewhere, so nothing was saved, and its latest version could not be loaded. Try again in a moment.';
const CHANGED_ELSEWHERE = 'This step was changed elsewhere. Your unsaved changes are preserved.';

/** What the form edits. */
function fieldsOf(step: StepDetailDto): { who: string; name: string; scenarioType: string; text: string } {
  return { who: toActorRoleChoice(step), name: step.name, scenarioType: step.scenarioType ?? 'Primary', text: step.text ?? '' };
}

/**
 * A plain step's page (#476, #628). A step has one record however many scenarios use it, so the page says
 * which ones before it is saved, and the save changes it in all of them. Opened from a scenario, it goes
 * back to the step's row there.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-step-editor',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, ReactiveFormsModule, ButtonModule, InputText, SelectModule, TextareaModule, AppFieldComponent,
    AppFieldControlDirective, AppTagComponent, AutoGrowDirective, EntityEditorComponent, EntityEditorTabDirective, TermsUsedComponent],
  template: `
    <div class="step-editor" data-testid="step-editor">
      <app-entity-editor [entityKey]="step()?.entityKey ?? null" [title]="title()" entityLabel="Step" [loadingLines]="3"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'steps']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="step-error"
                         [updateAvailable]="updateAvailable()" updateTestid="step-update-banner"
                         [projectName]="projectName" entityType="Step" [entityId]="stepId()" testid="step-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)" (issueResolved)="onIssueResolved()"
                         [display]="true" [tabs]="tabs" [canEdit]="canEdit()">
        <ng-container ngProjectAs="[lead]">
          @if (returnLink(); as link) {
            <a class="rq-action-link back-link" [routerLink]="link.commands" [queryParams]="link.queryParams" [state]="listState"
               data-testid="step-back-to-scenario">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Back to {{ returnTo()!.name }}
            </a>
          } @else if (!notFound()) {
            <a class="rq-action-link back-link" [routerLink]="listReturn.commands" [queryParams]="listReturn.queryParams"
               [state]="{ returning: true }" data-testid="step-back">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Steps
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
          @if (canEdit()) {
            <p-button [label]="shared() ? 'Save shared step' : 'Save step'" icon="pi pi-check" data-testid="step-save"
                      [loading]="saving()" [disabled]="form.invalid || form.pristine || saving()" (onClick)="onSave()" />
          }
        </ng-container>
        <ng-container ngProjectAs="[summary]">
          <div class="rq-item-summary">
            @if (shared()) { <app-tag tone="primary" label="Shared step" data-testid="step-shared-tag" /> }
            @if (usedIn().length) {
              <a class="rq-action-link" [routerLink]="[]" [queryParams]="{ tab: null }" queryParamsHandling="merge" [fragment]="usedInFragment"
                 [state]="listState" data-testid="step-used-in-count" (click)="showUsedIn()">
                Used in {{ usedIn().length }} {{ usedIn().length === 1 ? 'scenario' : 'scenarios' }}
                <i class="pi pi-arrow-down" aria-hidden="true"></i></a>
            }
          </div>
        </ng-container>

        <ng-template rqEditorTab="step" rqEditorTabFor="edit">
          <div class="rq-item-sections">
            @if (shared()) {
              <p class="scope" data-testid="step-shared-hint">
                <i class="pi pi-info-circle" aria-hidden="true"></i>
                Saving changes this step in {{ usedIn().length === 2 ? 'both scenarios' : 'all ' + usedIn().length + ' scenarios' }}.
              </p>
            }
            <form class="rq-panel step-form" [formGroup]="form" (ngSubmit)="onSave()" aria-label="Step">
              <div class="step-fields">
                <!-- #468: who does it, apart from the wording; with an actor the name is the action. -->
                <app-field label="Who does it" controlId="stepWho" [control]="form.controls.who" [stacked]="true" [divider]="false"
                           [submitted]="submitted()">
                  <p-select appFieldControl inputId="stepWho" data-testid="step-who" formControlName="who" [options]="roleChoices()"
                            optionLabel="label" optionValue="value" styleClass="w-full" />
                </app-field>
                <app-field [label]="form.controls.who.value ? 'Action' : 'Name'" controlId="stepName" [control]="form.controls.name"
                           [stacked]="true" [divider]="false" [submitted]="submitted()" [errorMessages]="nameErrors">
                  <input id="stepName" pInputText appFieldControl class="w-full" formControlName="name" data-testid="step-name"
                         [attr.maxlength]="nameMaxLength" [placeholder]="form.controls.who.value ? 'ends the room' : 'Step description...'" />
                </app-field>
                <app-field label="Type" controlId="stepType" [control]="form.controls.scenarioType" [stacked]="true" [divider]="false"
                           [submitted]="submitted()">
                  <p-select appFieldControl inputId="stepType" data-testid="step-type" formControlName="scenarioType" [options]="typeOptions"
                            optionLabel="label" optionValue="value" styleClass="w-full" />
                </app-field>
              </div>
              <ng-container [ngTemplateOutlet]="reads" />
              <app-field label="Notes" controlId="stepText" [control]="form.controls.text" [stacked]="true" [divider]="false" [submitted]="submitted()">
                <textarea id="stepText" pTextarea appFieldControl formControlName="text" rows="4" appAutoGrow data-testid="step-text"
                          placeholder="Additional details or notes..."></textarea>
              </app-field>
              <app-terms-used [projectName]="projectName" [name]="form.controls.name.value" [text]="form.controls.text.value" />
              <!-- Enter in a field saves, as the button in the header does. -->
              <button type="submit" hidden tabindex="-1" aria-hidden="true"></button>
            </form>
            <ng-container [ngTemplateOutlet]="uses" />
          </div>
        </ng-template>
        <ng-template rqEditorTab="step" rqEditorTabFor="read">
          <div class="rq-item-sections">
            <div class="rq-panel" data-testid="step-reader">
              <dl class="facts">
                <div><dt>Who does it</dt><dd data-testid="step-reader-who">{{ who() }}</dd></div>
                <div><dt>Type</dt><dd>{{ step()?.scenarioType }}</dd></div>
              </dl>
              <div class="reader-reads"><ng-container [ngTemplateOutlet]="reads" /></div>
              <div class="rq-prose">
                @for (paragraph of paragraphs(); track $index) {
                  <p>{{ paragraph }}</p>
                } @empty {
                  <p class="rq-prose-empty">This step has no notes.</p>
                }
                <app-terms-used [projectName]="projectName" [name]="step()?.name" [text]="step()?.text" />
              </div>
            </div>
            <ng-container [ngTemplateOutlet]="uses" />
          </div>
        </ng-template>
      </app-entity-editor>

      <ng-template #reads>
        @if (readings().length) {
          <ul class="reads-as" data-testid="step-reads-as">
            @for (r of readings(); track r.key) {
              <li data-testid="step-reads-as-row">
                <span class="reads-as-where">Reads as{{ r.where ? ' in ' + r.where : '' }}</span>&ngsp;
                <span class="reads-as-text">{{ r.text }}</span>
              </li>
            }
          </ul>
        }
      </ng-template>

      <ng-template #uses>
        <section class="rq-panel" aria-labelledby="stepUsedInTitle" data-testid="step-used-in">
          <h2 id="stepUsedInTitle" class="rq-subheading used-title" tabindex="-1">Used in</h2>
          <ul class="used-in">
            @for (s of usedIn(); track s.id) {
              <li data-testid="step-used-in-row">
                <span class="used-name">{{ s.name }}</span>
                @if (s.scenarioType) { <app-tag [tone]="typeTone(s.scenarioType)" [label]="s.scenarioType" /> }
                <a class="rq-action-link used-open" data-testid="step-used-in-link" [routerLink]="scenarioLink(s)" [queryParams]="scenarioParams(s)"
                   [attr.aria-label]="'Open scenario ' + s.name">Open scenario <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
              </li>
            } @empty {
              <li class="used-none">Not used by any scenario.</li>
            }
          </ul>
        </section>
      </ng-template>
    </div>
  `,
  styles: [`
    .back-link { margin-bottom: var(--rq-space-3); }
    .scope { display: flex; align-items: center; gap: var(--rq-space-3); margin: 0; padding: var(--rq-space-3) var(--rq-space-4);
      border: 1px solid var(--rq-tag-info-border); border-radius: var(--rq-radius-lg); background: var(--rq-tint-bg); font-weight: var(--rq-font-weight-semibold); }
    .scope .pi { color: var(--p-primary-color); }
    .step-form { container-type: inline-size; padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-4); }
    .step-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 0.8fr); gap: 0 var(--rq-space-4); }
    @container (max-width: 44rem) { .step-fields { grid-template-columns: minmax(0, 1fr); } }
    .reads-as { display: flex; flex-direction: column; gap: var(--rq-space-2); margin: var(--rq-space-2) 0; padding: var(--rq-space-3) var(--rq-space-4);
      border-radius: var(--rq-radius-md); background: var(--rq-tint-bg); list-style: none; }
    .reads-as li { display: flex; flex-direction: column; overflow-wrap: anywhere; }
    .reads-as-where { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .reads-as-text { font-weight: var(--rq-font-weight-semibold); }
    .facts { display: flex; flex-wrap: wrap; gap: var(--rq-space-3) var(--rq-space-8); margin: 0; padding: var(--rq-space-4) var(--rq-space-6) 0; }
    .facts dt { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .facts dd { margin: 0; font-weight: var(--rq-font-weight-semibold); }
    .reader-reads { padding: 0 var(--rq-space-6); }
    .used-title { padding: var(--rq-space-4); }
    .used-title:focus { outline: none; }
    .used-in { margin: 0; padding: 0; list-style: none; }
    .used-in li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4);
      border-top: 1px solid var(--rq-card-border); }
    .used-name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .used-open { margin-left: auto; white-space: nowrap; }
    .used-none { color: var(--p-text-secondary-color); }
  `],
})
export class StepEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly typeOptions = SCENARIO_TYPE_OPTIONS;
  readonly typeTone = scenarioTypeTone;
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;
  readonly nameErrors = { required: 'A step needs a name.' };
  readonly usedInFragment = USED_IN_FRAGMENT;
  readonly tabs: EntityEditorTab[] = [{ key: 'step', label: 'Step' }];

  /** The step as it was last read or saved. */
  readonly step = signal<StepDetailDto | null>(null);
  readonly stepId = signal<number | null>(null);
  /** The action, under which its actor is a field; the breadcrumb has them together. */
  readonly title = computed(() => {
    const step = this.step();
    return step ? actionOf(step.name, step) : 'Step';
  });
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const step = this.step();
    if (step) {
      this.artifactName.set(step.displayName ?? step.name);
    }
  });
  readonly usedIn = computed(() => this.step()?.usedIn ?? []);
  readonly shared = computed(() => this.usedIn().length > 1);
  readonly paragraphs = computed(() => paragraphsOf(this.step()?.text));
  readonly who = computed(() => actorOf(this.step(), null) ?? 'In the wording');

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** #525: the step read answered 404 (deleted, or never existed). */
  readonly notFound = signal(false);
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly retryable = signal(false);
  /** The step was changed elsewhere while the form had unsaved changes: show the reload banner. */
  readonly updateAvailable = signal(false);
  // Steps are edited under the Scenario permission (EditScenarioStep requires Scenario[Edit]).
  readonly canEdit = computed(() => this.permissionService.canEdit('Scenario'));

  readonly form = new FormGroup({
    /** #468: '' (the wording says), PRIMARY_ACTOR, SYSTEM or NAMED:<actor>. */
    who: new FormControl('', { nonNullable: true }),
    name: new FormControl('', {
      validators: [notBlank(), Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    scenarioType: new FormControl('Primary', { nonNullable: true }),
    text: new FormControl('', { nonNullable: true }),
  });

  /** #468: the project's actors, for the "Who does it" choices. */
  private readonly actorService = inject(ActorService);
  readonly actorNames = signal<string[]>([]);
  /** #468: the form's values as signals, for the live "Reads as" lines. */
  private readonly formValue = signal(this.form.getRawValue());
  readonly roleChoices = computed(() => actorRoleChoices(this.actorNames(), this.singlePrimary()));
  /**
   * #468: how the step reads in each of its use cases, from the form as it is now: the server's
   * use cases and their primary actors, the role and action as typed. With no use case, once.
   */
  readonly readings = computed(() => {
    const { who, name } = this.formValue();
    const fields = actorRoleFieldsOf(who);
    if (!fields.actorRole) return [];
    const readsIn = this.step()?.readsIn ?? [];
    if (!readsIn.length) {
      return [{ key: 'none', text: readsAs(name, fields, null), where: null as string | null }];
    }
    return readsIn.map(r => ({ key: String(r.useCaseId),
      text: readsAs(name, fields, r.primaryActorName), where: r.useCaseName }));
  });
  private readonly singlePrimary = computed(() => {
    const primaries = new Set((this.step()?.readsIn ?? []).map(r => r.primaryActorName)
      .filter((p): p is string => !!p));
    return primaries.size === 1 ? [...primaries][0] : null;
  });

  projectName = '';
  /** #648: the id or key of the address, until the first read says which id it has. */
  private pageRef: ItemRef | null = null;
  /** Goes up with each address, so an answer for the step before this one is dropped. */
  private visit = 0;
  private followedId: number | null = null;

  /** The list to go back to, as it was when the step was opened from it (#505, #632). */
  listReturn: { commands: unknown[]; queryParams: Params } = { commands: [], queryParams: {} };
  protected readonly listState = carriedListState();
  /** #628: the scenario it was opened from, once it is known to use the step. */
  private readonly returnFrom = signal<ScenarioReturn | null>(null);
  readonly returnTo = computed(() => returnScenario(this.returnFrom(), this.step()));
  readonly returnLink = computed(() => {
    const [back, scenario] = [this.returnFrom(), this.returnTo()];
    return back && scenario ? scenarioReturnLink(this.projectName, back, scenario, this.step()?.entityKey) : null;
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private scenarioService: ScenarioService,
    private commandService: CommandService,
    private permissionService: PermissionService,
    private messageService: MessageService,
    private eventStreamService: EventStreamService,
    private announcer: AnnouncerService,
  ) {}

  ngOnInit(): void {
    this.eventStreamService.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => void this.onEvent(e));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formValue.set(this.form.getRawValue()));
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.returnFrom.set(readScenarioReturn(params)));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.visit++;
      this.projectName = params.get('name') ?? '';
      this.pageRef = itemRef(params.get('stepId'));
      this.listReturn = openedFromList(this.router, this.projectName, 'steps')
        ?? { commands: ['/projects', this.projectName, 'steps'], queryParams: {} };
      // Another step can open in the same page, and nothing of the last one may end up in it.
      this.form.markAsPristine();
      this.updateAvailable.set(false);
      this.errorMessage.set(null);
      this.retryable.set(false);
      this.submitted.set(false);
      this.saving.set(false);
      this.notFound.set(false);
      this.loadError.set(null);
      this.stepId.set(typeof this.pageRef === 'number' ? this.pageRef : null);
      this.step.set(null);
      this.loading.set(true);
      void this.open();
    });
  }

  private async open(): Promise<void> {
    const visit = this.visit;
    void this.loadActors();
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch {
      if (visit !== this.visit) return;
      this.loadError.set('Failed to load step.');
      this.loading.set(false);
      return;
    }
    if (visit !== this.visit) return;
    if (this.pageRef == null) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    if (await this.loadStep() && this.route.snapshot?.fragment === USED_IN_FRAGMENT) this.showUsedIn();
  }

  private async loadActors(): Promise<void> {
    const visit = this.visit;
    let names: string[] = [];
    try {
      names = (await this.actorService.listActors(this.projectName)).map(a => a.name);
    } catch {
      // The other choices still work.
    }
    if (visit === this.visit) this.actorNames.set(names);
  }

  ngOnDestroy(): void {
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Step', this.followedId);
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  retryLoad(): void {
    this.loading.set(true);
    this.loadError.set(null);
    void this.open();
  }

  /** Discard local changes and take the latest server state (from the update banner). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.errorMessage.set(null);
    this.form.markAsPristine();
    if (await this.loadStep(false) && !this.hasUnsavedChanges()) this.announcer.announce('Step reloaded.');
  }

  /**
   * Reads the step and takes it ({@link takeStep}).
   *
   * @param skeleton show the loading and error states; off for a read behind the page
   * @returns whether the step was read
   */
  private async loadStep(skeleton = true, warning?: string): Promise<boolean> {
    const visit = this.visit;
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const step = await this.scenarioService.getStep(this.projectName, this.stepId() ?? this.pageRef!);
      if (visit !== this.visit) return false;
      // An answer from before a save can come after it.
      if (step.version >= (this.step()?.version ?? 0)) this.takeStep(step, warning);
      this.follow(step.id);
      return true;
    } catch (e) {
      if (visit !== this.visit) return false;
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load step.');
      } else {
        this.errorMessage.set('Failed to load step.');
      }
      return false;
    } finally {
      if (skeleton && visit === this.visit) {
        this.loading.set(false);
      }
    }
  }

  /**
   * Takes the step as the server has it now, with any unsaved changes on top of it, so that a save undoes
   * nobody's change. It warns when someone else changed the same field.
   */
  private takeStep(step: StepDetailDto, warning = CHANGED_ELSEWHERE): void {
    const before = this.step();
    this.stepId.set(step.id);
    this.step.set(step);
    if (!this.hasUnsavedChanges()) {
      this.form.reset(fieldsOf(step));
      this.formValue.set(this.form.getRawValue());
      this.submitted.set(false);
    } else if (before && rebaseForm(this.form, fieldsOf(before), fieldsOf(step)) && !this.updateAvailable()) {
      this.updateAvailable.set(true);
      this.announcer.announce(warning);
    }
  }

  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Step', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('Step', id);
  }

  private async onEvent(envelope: StreamEventEnvelope): Promise<void> {
    if (envelope.targetType !== 'Step' || this.stepId() == null || envelope.targetId !== this.stepId()) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This step was deleted in another session.');
      return;
    }
    await this.loadStep(false);
  }

  /**
   * #486: an issue was resolved below; a rewrite renames this step. Reload it, keeping unsaved
   * edits (the change events skip the session that made the change).
   */
  async onIssueResolved(): Promise<void> {
    await this.loadStep(false, 'Resolving the issue changed this step. Your unsaved changes are preserved.');
  }

  /** Goes to the list of scenarios; from the other tab, once this one is shown. */
  showUsedIn(): void {
    setTimeout(() => afterNextRender(() => {
      const title = this.host.nativeElement.querySelector<HTMLElement>('#stepUsedInTitle');
      title?.scrollIntoView?.({ block: 'start' });
      title?.focus({ preventScroll: true });
    }, { injector: this.injector }));
  }

  scenarioLink(s: ScenarioUseDto): unknown[] {
    return ['/projects', this.projectName, 'scenarios', s.entityKey ?? s.id];
  }

  /** The scenario opens on the step; the one this page was opened from also keeps its way back. */
  scenarioParams(s: ScenarioUseDto): Params {
    return this.returnTo()?.id === s.id ? this.returnLink()!.queryParams : { step: this.step()?.entityKey ?? null };
  }

  async onSave(): Promise<void> {
    if (!this.canEdit() || this.saving()) return;
    this.submitted.set(true);
    clearServerErrors(this.form);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const visit = this.visit;
    this.saving.set(true);
    this.errorMessage.set(null);
    this.retryable.set(false);
    const sent = this.form.getRawValue();
    const result = await this.commandService.execute<StepDetailDto>('EditScenarioStep', {
      projectName: this.projectName,
      stepId: this.stepId(),
      version: this.step()?.version,
      name: sent.name.trim(),
      // #468: the role; NONE clears it, so the wording names the actor.
      ...fromActorRoleChoice(sent.who),
      scenarioTypeName: sent.scenarioType,
      // '' clears; null would leave the notes as they are (#316).
      text: sent.text,
    });
    if (visit !== this.visit) return;
    this.saving.set(false);
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Step saved', life: 3000 });
      // What was typed while the save was on its way isn't saved yet.
      if (JSON.stringify(sent) === JSON.stringify(this.form.getRawValue())) this.form.markAsPristine();
      this.updateAvailable.set(false);
      // Someone else can have saved after this did, and their step be here first.
      if (result.entity && result.entity.version >= (this.step()?.version ?? 0)) this.takeStep(result.entity);
      else if (this.step()) this.takeStep(this.step()!);
      return;
    }
    if (isStaleVersion(result)) {
      this.errorMessage.set(await this.loadStep(false) ? STALE_VERSION_MESSAGE : STALE_AND_UNREAD_MESSAGE);
      return;
    }
    const unresolved = applyCommandErrors(this.form, result.violations);
    this.retryable.set(isNetworkError(result));
    if (unresolved.length) {
      this.errorMessage.set(unresolved.join('; '));
    } else if (!result.violations?.length) {
      this.errorMessage.set(await this.nameTaken(sent.name, result.code) ?? result.error ?? 'Save failed.');
    }
  }

  /** For a name another step or scenario has, words for this page: the server's are for callers of the API. */
  private async nameTaken(name: string, code: string | undefined): Promise<string | null> {
    if (code !== 'CONFLICT') return null;
    const by = await this.scenarioService.nameTakenBy(this.projectName, name, this.stepId()).catch(() => null);
    return by && `${by === 'step' ? 'Another step' : 'A scenario'} in this project is already named '${name.trim()}'. Choose a different name.`;
  }
}
