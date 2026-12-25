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
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, effect, inject, signal,
  untracked, viewChild,
} from '@angular/core';
import { Location, NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppTagComponent } from '../../shared/app-tag';
import { AppFormWizardComponent, AppWizardStepComponent, WizardCommitRequest } from '../../shared/app-form-wizard';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ChoiceCard, ChoiceCardsComponent } from '../../shared/choice-cards';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { IconTab, IconTabsComponent } from '../../shared/icon-tabs';
import { PageHeaderComponent } from '../../shared/page-header';
import { StagedFileComponent } from '../../shared/staged-file';
import { DraftTag, TagDraftComponent } from '../../shared/tag-draft';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { AuthService } from '../../core/auth.service';
import { CommandService, isNetworkError, refusalMessage } from '../../core/command.service';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { DocumentImportService } from '../../core/document-import.service';
import { DomainService } from '../../core/domain.service';
import { ProjectService } from '../../core/project.service';
import { TagService } from '../../core/tag.service';
import { UserService } from '../../core/user.service';
import { CommandResult } from '../../models/command';
import { ImportAvailabilityDto, ImportMode, ImportSessionDto } from '../../models/document-import';
import { DOMAIN_VERSION_CHANGED, DomainSummaryDto, domainEntityCount } from '../../models/domain';
import { ProjectDto } from '../../models/project';
import { tagLabel } from '../../models/tag';
import { OrganizationDto } from '../../models/user';
import { DomainCountsComponent } from '../domains/domain-counts';
import { DomainPreviewComponent } from '../domains/domain-preview';
import { DomainRead } from '../domains/domain-read';
import { DomainReadStateComponent } from '../domains/domain-read-state';
import { acceptFor, detailsFromIdea, fileProblem, fileTypes, titleFromFile } from '../document-import/import-source';

type StartingPoint = 'empty' | 'source' | 'domain';
type SourceKind = 'idea' | 'document';

/** What happens to the project after it is created, each on its own so one failure doesn't undo another. */
type SetupKey = 'domain' | 'tags' | 'import';
interface SetupStep {
  key: SetupKey;
  label: string;
  state: 'waiting' | 'running' | 'done' | 'failed';
  error?: string;
}

/** A project's details, as EditProject takes them. */
interface ProjectDetails {
  name: string;
  description: string;
  organizationId: number | null;
  organizationName: string | null;
}

/**
 * #619: the New project wizard. Starting point is first: an empty project, a domain, or an idea or a
 * document, which adds a Source step. Then Project details and, last, Tags.
 *
 * Nothing is written before the last button. It creates the project once and then does the rest: the
 * domain, the tags, the draft or the extraction. If one of those fails the project is kept, and the page
 * says what failed and retries only that, holding the idea or the file until it is done or left.
 *
 * #644: a domain is chosen from its preview, which `domain=<key>` in the URL opens in place of the wizard.
 * The version previewed is the one added, so one that changes before then is previewed again.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-new-project',
  standalone: true,
  imports: [PageHeaderComponent, AppFormWizardComponent, AppWizardStepComponent, ChoiceCardsComponent, IconTabsComponent,
    StagedFileComponent, TagDraftComponent, AppFieldComponent, AppFieldControlDirective, AutoGrowDirective,
    DomainPreviewComponent, DomainCountsComponent, AppTagComponent, DomainReadStateComponent, NgTemplateOutlet, FormsModule, ReactiveFormsModule, RouterLink, ButtonModule, InputText, SelectModule,
    TextareaModule],
  template: `
    <div class="new-project" data-testid="new-project">
      @if (previewKey() !== null) {
        <section #preview tabindex="-1" class="preview" aria-label="Domain preview" data-testid="project-domain-preview">
          <button type="button" class="rq-action-link back" data-testid="project-domain-preview-back" (click)="closePreview()">
            <i class="pi pi-arrow-left" aria-hidden="true"></i> New project
          </button>
          <app-domain-read-state [read]="previewed" (retry)="previewed.load(previewKey()!)" />
          @if (previewed.domain(); as d) {
            <app-domain-preview [domain]="d" note="Explore the answers here. After the project is created, answer the questions in">
              @if (offers(d.key)) {
                <p-button actions label="Use this domain" icon="pi pi-check" data-testid="project-domain-use"
                          (onClick)="useDomain(d.key, d.version)" />
              }
            </app-domain-preview>
          }
        </section>
      } @else {
        <div class="rq-display title"><app-page-header title="New project" /></div>
      }

      @if (!recovering()) {
        <!-- Only hidden while a domain is previewed, so the draft and the step stay as they were. -->
        <app-form-wizard [hidden]="previewKey() !== null" layout="top" [activeKey]="wizardStep" (activeKeyChange)="onStepChange($event)"
                         navLabel="New project steps"
                         (stepCommit)="onStepCommit($event)" (cancelled)="onCancel()" (finished)="open()"
                         data-testid="project-wizard">
          <app-wizard-step key="start" label="Starting point" heading="How do you want to start?"
                           [continueLabel]="start() === 'source' ? 'Continue to source' : 'Continue to project details'">
            <ng-template>
              <app-choice-cards legend="How do you want to start?" [options]="startingPoints()"
                                [value]="start()" (valueChange)="setStart($event)" />
              @if (start() === 'domain') {
                <section class="domain" aria-labelledby="project-domains-title">
                  <h3 id="project-domains-title" class="rq-subheading">Choose a domain</h3>
                  <p class="hint">Preview one to see what it adds, then use it.</p>
                  <ul class="rq-panel domains">
                    @for (d of domains(); track d.key) {
                      <li [class.chosen]="d.key === domainKey()" [attr.data-testid]="'project-domain-' + d.key">
                        <div class="domain-text">
                          <p class="domain-name"><strong>{{ d.name }}</strong>
                            <app-tag tone="neutral" [label]="'Version ' + d.version" />
                            @if (d.key === domainKey()) {
                              <app-tag tone="success" icon="pi pi-check" label="Selected" data-testid="project-domain-selected" />
                            }
                          </p>
                          @if (d.description) { <p class="hint">{{ d.description }}</p> }
                          <app-domain-counts [domain]="d" />
                        </div>
                        <p-button label="Preview domain" icon="pi pi-arrow-right" iconPos="right" [outlined]="true"
                                  [ariaLabel]="'Preview domain: ' + d.name"
                                  [attr.data-testid]="'project-domain-open-' + d.key" (onClick)="openPreview(d.key)" />
                      </li>
                    }
                  </ul>
                </section>
              }
            </ng-template>
          </app-wizard-step>

          @if (start() === 'source') {
            <app-wizard-step key="source" label="Source" heading="Add a source"
                             description="Use an idea or a document to draft requirements for this project."
                             continueLabel="Continue to project details">
              <ng-template>
                <app-icon-tabs #tabs label="Source" [tabs]="sourceTabs" [value]="source()"
                               (valueChange)="setSource($event)" />
                <div role="tabpanel" class="source" [id]="tabs.panelId" [attr.aria-labelledby]="tabs.tabId(source())">
                  <ng-container [ngTemplateOutlet]="sourceFields" />
                </div>
              </ng-template>
            </app-wizard-step>
          }

          <app-wizard-step key="details" label="Project details" [form]="detailsForm"
                           description="Name the project and check the details before creating it."
                           continueLabel="Continue to tags">
            <ng-template>
              @if (filledFrom(); as from) {
                <div class="rq-strip strip" data-testid="project-filled-from">
                  <i [class]="from.icon" aria-hidden="true"></i>
                  <div><p class="strip-title">{{ from.title }}</p><p class="hint">{{ from.text }}</p></div>
                </div>
              }
              <app-field label="Project name" controlId="name" [control]="detailsForm.controls.name" [stacked]="true"
                         [divider]="false" [errorMessages]="nameErrors" [submitted]="submitted()">
                <input appFieldControl pInputText class="wide" [formControl]="detailsForm.controls.name" id="name"
                       [attr.maxlength]="nameMaxLength" data-testid="project-name" />
              </app-field>
              <app-field label="Organization" controlId="projectOrgInput" [control]="detailsForm.controls.organization"
                         [stacked]="true" [optional]="true" [divider]="false" [submitted]="submitted()">
                <p-select appFieldControl class="wide" inputId="projectOrgInput" data-testid="project-org"
                          [formControl]="detailsForm.controls.organization" [options]="orgOptions()"
                          optionLabel="label" optionValue="value" [editable]="true"
                          placeholder="Select or enter an organization" />
              </app-field>
              <app-field label="Description" controlId="description" [control]="detailsForm.controls.description"
                         [stacked]="true" [optional]="true" [divider]="false" [submitted]="submitted()">
                <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.description" id="description"
                          rows="4" appAutoGrow data-testid="project-description"></textarea>
              </app-field>
            </ng-template>
          </app-wizard-step>

          <app-wizard-step key="tags" label="Tags" [optional]="true" [continueLabel]="createLabel()"
                           description="Add tags now or leave this blank to add them later.">
            <ng-template>
              <app-tag-draft [(tags)]="tags" />
              <div class="rq-strip strip" data-testid="project-summary">
                <i [class]="summary().icon" aria-hidden="true"></i>
                <div><p class="strip-title">{{ summary().title }}</p><p class="hint">{{ summary().text }}</p></div>
              </div>
            </ng-template>
          </app-wizard-step>
        </app-form-wizard>
      } @else {
        <section class="rq-panel recovery" aria-labelledby="recovery-title" data-testid="project-recovery">
          <h2 #recoveryTitle id="recovery-title" class="rq-heading" tabindex="-1">{{ created()?.name }} was created</h2>
          <p class="hint">
            @if (failed().length > 0) {
              The project is ready to use, but {{ failed().length === 1 ? 'one step' : 'some steps' }} didn't finish.
              Retry here, or open the project and do it later.
            } @else { Finishing the setup. }
          </p>
          <ul class="setup">
            @for (s of setup(); track s.key) {
              <li [attr.data-testid]="'project-setup-' + s.key" [attr.data-state]="s.state">
                <i class="setup-icon" [class]="stateIcon(s)" aria-hidden="true"></i>
                <div class="setup-text">
                  <p class="strip-title">{{ s.label }}<span class="rq-visually-hidden">: {{ stateText(s) }}</span></p>
                  @if (s.error) { <p class="problem" role="alert">{{ s.error }}</p> }
                  @if (s.state === 'failed' && s.key === 'tags') { <app-tag-draft [(tags)]="tags" /> }
                  @if (s.state === 'failed' && s.key === 'import') {
                    <ng-container [ngTemplateOutlet]="sourceFields" />
                    @if (source() === 'document') {
                      <p class="hint">If you reload this page, choose the file again from Import from a document.</p>
                    }
                  }
                </div>
                @if (s.state === 'failed' && s.key === 'domain' && domainOutdated()) {
                  <a class="p-button p-button-outlined" [routerLink]="['/projects', created()?.name, 'domains', domainKey()]"
                     data-testid="project-review-domain">Review domain</a>
                } @else if (s.state === 'failed') {
                  <p-button label="Retry" icon="pi pi-refresh" [outlined]="true" [ariaLabel]="'Retry: ' + s.label"
                            [disabled]="working()" [attr.data-testid]="'project-retry-' + s.key"
                            (onClick)="retry(s.key)" />
                }
              </li>
            }
          </ul>
          <div class="recovery-actions">
            @if (sessionId() !== null) {
              <a class="p-button" [routerLink]="['/projects', created()?.name, 'imports', sessionId()]"
                 data-testid="project-open-review">Review requirements</a>
            }
            <a class="p-button" [class.p-button-outlined]="sessionId() !== null"
               [routerLink]="['/projects', created()?.name]" data-testid="project-open">Open project</a>
          </div>
        </section>
      }
    </div>

    <!-- The chosen source: on the Source step, and again beside Retry when its import didn't start. -->
    <ng-template #sourceFields>
      @if (availability()?.available === false) {
        <p class="unavailable" role="status" data-testid="project-source-unavailable">{{ availability()?.reason }}</p>
      }
      @if (source() === 'idea') {
        <label for="project-idea" class="field-label">Your idea</label>
        <textarea id="project-idea" pTextarea rows="6" class="idea" [ngModel]="idea()" (ngModelChange)="idea.set($event)"
                  aria-describedby="project-idea-hint" data-testid="project-idea"
                  placeholder="Who it's for, what they need to do, and why"></textarea>
        <p class="hint" id="project-idea-hint">
          @if (!created()) { The first line can become the project name. You can edit it in Project details. }
          @else { Describe who it's for, what they need to do, and why. }
        </p>
      } @else {
        <app-staged-file [file]="file()" [limits]="fileLimits()" [accept]="accept()" buttonTestid="project-file-choose"
                         inputTestid="project-file" (fileSelected)="setFile($event)" />
        @if (!created()) {
          <p class="hint">The file name suggests a project name. Requel extracts requirements after you create the
            project.</p>
        }
      }
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    p { margin: 0; }
    .new-project { max-width: 64rem; }
    .title { margin-bottom: var(--rq-space-6); }
    .hint { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .domain, .source { margin-top: var(--rq-space-4); }
    .preview:focus { outline: none; }
    /* The wizard's own display would win over the attribute. */
    app-form-wizard[hidden] { display: none; }
    .back { margin-bottom: var(--rq-space-3); }
    .domains { margin: var(--rq-space-3) 0 0; padding: 0; list-style: none; }
    .domains li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4); }
    .domains li + li { border-top: 1px solid var(--rq-card-border); }
    .domains li.chosen { background: var(--rq-tint-bg); }
    .domain-text { flex: 1 1 16rem; min-width: 0; display: flex; flex-direction: column; gap: var(--rq-space-1); overflow-wrap: anywhere; }
    .domain-name { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2); }
    .field-label { display: block; font-weight: var(--rq-font-weight-semibold); }
    .field-label, .idea { margin-bottom: var(--rq-space-1); }
    .idea, .wide { width: 100%; box-sizing: border-box; }
    .unavailable { margin-bottom: var(--rq-space-3); padding: var(--rq-space-3); border: 1px solid var(--rq-card-border);
      border-radius: var(--rq-radius-md); }
    .strip { display: flex; align-items: flex-start; gap: var(--rq-space-3); margin-block: var(--rq-space-4); overflow-wrap: anywhere; }
    .strip > i { margin-top: 0.2rem; color: var(--p-primary-color); }
    .strip-title { font-weight: var(--rq-font-weight-bold); }
    .recovery { padding: var(--rq-space-6); }
    .recovery h2:focus-visible { outline: var(--rq-focus-ring-width) solid var(--rq-focus-ring-color);
      outline-offset: var(--rq-focus-ring-offset); }
    .setup { list-style: none; margin: var(--rq-space-4) 0; padding: 0; }
    .setup li { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--rq-space-3);
      padding: var(--rq-space-3) 0; border-top: 1px solid var(--rq-card-border); }
    .setup-text { flex: 1 1 16rem; min-width: 0; display: flex; flex-direction: column; gap: var(--rq-space-2); }
    .setup-icon { margin-top: 0.2rem; }
    .pi-check-circle { color: var(--rq-tag-success-fg); }
    .pi-exclamation-circle, .problem { color: var(--rq-field-error-fg); }
    .recovery-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
  `],
})
export class NewProjectComponent implements OnInit, DirtyCheckable {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly commands = inject(CommandService);
  private readonly projects = inject(ProjectService);
  private readonly users = inject(UserService);
  private readonly domainService = inject(DomainService);
  private readonly tagService = inject(TagService);
  private readonly imports = inject(DocumentImportService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly location = inject(Location);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly wizard = viewChild(AppFormWizardComponent);
  private readonly tagDraft = viewChild(TagDraftComponent);
  private readonly recoveryTitle = viewChild<ElementRef<HTMLElement>>('recoveryTitle');

  // ---- the draft: everything entered, kept while moving between steps ----------------------------
  wizardStep = 'start';
  readonly start = signal<StartingPoint>('empty');
  readonly source = signal<SourceKind>('idea');
  readonly idea = signal('');
  readonly file = signal<File | null>(null);
  readonly domainKey = signal<string | null>(null);
  /** #644: the version of that domain the user previewed, the only one that is added. */
  readonly domainVersion = signal<number | null>(null);
  readonly tags = signal<DraftTag[]>([]);
  readonly submitted = signal(false);
  readonly detailsForm = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)], nonNullable: true,
    }),
    /** An organization from the list, or the name typed for one. */
    organization: new FormControl<OrganizationDto | string | null>(null),
    description: new FormControl('', { nonNullable: true }),
  });
  /** What the source last suggested, to tell a field left as it was from one the user edited. */
  private readonly suggested = signal({ name: '', description: '' });

  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;
  readonly nameErrors = { required: 'A project needs a name.' };
  readonly sourceTabs: IconTab[] = [
    { value: 'idea', label: 'Enter an idea', icon: 'pi pi-lightbulb', testid: 'project-source-idea' },
    { value: 'document', label: 'Upload a document', icon: 'pi pi-upload', testid: 'project-source-document' },
  ];

  // ---- what the server offers --------------------------------------------------------------------
  readonly organizations = signal<OrganizationDto[]>([]);
  readonly orgOptions = computed(() => this.organizations().map(org => ({ label: org.name, value: org })));
  readonly domains = signal<DomainSummaryDto[]>([]);
  private readonly domainsFailed = signal(false);
  readonly domain = computed(() => this.domains().find(d => d.key === this.domainKey()) ?? null);

  // ---- #644: previewing a domain -----------------------------------------------------------------
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  /** The domain being previewed, from the URL; none once the project exists. */
  readonly previewKey = computed(() => this.created() ? null : this.params().get('domain'));
  readonly previewed = new DomainRead();
  private readonly preview = viewChild<ElementRef<HTMLElement>>('preview');
  /** The preview was opened from here, so Back is the way out of it. */
  private openedPreview = false;

  private readonly availabilities = signal<Partial<Record<ImportMode, ImportAvailabilityDto>>>({});
  readonly mode = computed<ImportMode>(() => this.source() === 'idea' ? 'PROPOSE' : 'EXTRACT');
  readonly availability = computed(() => this.availabilities()[this.mode()] ?? null);
  readonly accept = computed(() => acceptFor(this.availabilities().EXTRACT?.mediaTypes ?? []));
  readonly fileLimits = computed(() => {
    const a = this.availabilities().EXTRACT;
    return a?.mediaTypes?.length
      ? `${fileTypes(a.mediaTypes)}, up to ${Math.round(a.maxUploadBytes / 104857.6) / 10} MB` : '';
  });

  readonly startingPoints = computed<ChoiceCard[]>(() => {
    const { PROPOSE: idea, EXTRACT: document } = this.availabilities();
    const sourceOff = idea?.available === false && document?.available === false;
    return [
      { value: 'empty', label: 'Empty project', hint: 'Add requirements yourself after the project is created.',
        icon: 'pi pi-folder', testid: 'project-start-empty' },
      { value: 'source', label: 'Idea or document', icon: 'pi pi-lightbulb', testid: 'project-start-source',
        disabled: sourceOff, hint: sourceOff ? idea?.reason ?? document?.reason ?? "This isn't available."
          : 'Describe an idea or upload a document, then review suggested requirements.' },
      { value: 'domain', label: 'Domain', icon: 'pi pi-box', testid: 'project-start-domain',
        disabled: this.domains().length === 0, hint: this.domains().length === 0
          ? (this.domainsFailed() ? "Requel couldn't load the domains. Reload to try again."
            : 'This server has no domains to start from.')
          : 'Start with requirements and questions for a type of project.' },
    ];
  });

  readonly filledFrom = computed(() => {
    const from = this.suggested();
    if (this.start() !== 'source' || !from.name) return null;
    return this.source() === 'idea'
      ? { icon: 'pi pi-lightbulb', title: 'Filled in from your idea',
          text: 'You can edit the project name and description below.' }
      : { icon: 'pi pi-file', title: 'Named after your file', text: 'You can edit the project name below.' };
  });

  readonly createLabel = computed(() => this.start() === 'domain' ? 'Create project with domain'
    : this.start() === 'empty' ? 'Create project'
    : this.source() === 'idea' ? 'Create project & draft' : 'Create project & extract');

  /** The last step's line on what the button is about to do. A method: the form isn't a signal. */
  summary(): { icon: string; title: string; text: string } {
    const name = this.detailsForm.controls.name.value.trim();
    if (this.start() === 'domain') {
      const domain = this.domain();
      return { icon: 'pi pi-box', title: `${name} · ${domain ? `${domain.name}, version ${this.domainVersion()}` : 'Domain'}`,
        text: "Requel creates the project first, then adds the domain's requirements and questions." };
    }
    if (this.start() === 'source') {
      return this.source() === 'idea'
        ? { icon: 'pi pi-lightbulb', title: `${name} · Idea draft`,
            text: 'Requel creates the project first, then opens your draft for review.' }
        : { icon: 'pi pi-file', title: `${name} · ${this.file()?.name ?? 'Document'}`,
            text: 'Requel creates the project first, then opens the extracted requirements for review.' };
    }
    return { icon: 'pi pi-folder', title: `${name} · Empty project`, text: 'Requel creates the project and opens it.' };
  }

  // ---- after the last button -----------------------------------------------------------------------
  readonly created = signal<{ id: number; name: string } | null>(null);
  readonly setup = signal<SetupStep[]>([]);
  readonly failed = computed(() => this.setup().filter(s => s.state === 'failed'));
  readonly recovering = signal(false);
  readonly working = signal(false);
  readonly sessionId = signal<number | null>(null);
  /** #644: the domain changed after the last check, so it is reviewed in the project rather than retried. */
  readonly domainOutdated = signal(false);
  /** What the last create sent, when it got no answer and so may have worked. */
  private unansweredCreate: ProjectDetails | null = null;
  /** The last import start got no answer, so it may have worked. */
  private importUnanswered = false;
  private readonly tagged = new Set<string>();
  private leaving = false;
  private left = false;

  constructor() {
    // The focus goes into the preview, and back to the domain it was opened from.
    let shown: string | null = null;
    effect(() => {
      const key = this.previewKey();
      untracked(() => {
        const from = shown;
        shown = key;
        if (key !== null) void this.previewed.load(key);
        if (key === from) return;
        afterNextRender(() => {
          const wizard = this.host.nativeElement;
          const target = key !== null ? this.preview()?.nativeElement
            : wizard.querySelector<HTMLElement>(`[data-testid="project-domain-open-${CSS.escape(from!)}"] button`)
              ?? wizard.querySelector<HTMLElement>('[data-testid^="wizard-panel-"]'); // another step, or no domains listed
          target?.focus();
        }, { injector: this.injector });
      });
    });
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => { this.left = true; });
    this.users.listOrganizations().then(orgs => this.organizations.set(orgs), () => undefined);
    this.domainService.list().then(all => this.domains.set(all.filter(d => !d.hidden)),
      () => this.domainsFailed.set(true));
    void this.loadAvailability('PROPOSE');
    void this.loadAvailability('EXTRACT');
  }

  private async loadAvailability(mode: ImportMode): Promise<void> {
    let availability: ImportAvailabilityDto;
    try {
      availability = await this.imports.serverAvailability(mode);
    } catch {
      availability = { available: false, reason: "Requel couldn't check whether this is available. Reload to try again.",
        maxUploadBytes: 0, maxTextChars: 0, mediaTypes: [] };
    }
    this.availabilities.update(all => ({ ...all, [mode]: availability }));
  }

  /**
   * Anything entered and not created yet. Once the project exists, only an idea or a file whose import
   * didn't start would be lost: a domain or a tag can be added from the project.
   */
  hasUnsavedChanges(): boolean {
    if (this.leaving) return false;
    if (this.created()) return this.working() || this.failed().some(s => s.key === 'import');
    return this.start() !== 'empty' || !!this.idea().trim() || !!this.file() || this.tags().length > 0
      || this.detailsForm.dirty;
  }

  setStart(value: string | null): void {
    this.start.set((value as StartingPoint) ?? 'empty');
  }

  /** Whether a new project can start from the domain: a hidden one can be read, but not added. */
  offers(key: string): boolean {
    return this.domains().some(d => d.key === key);
  }

  openPreview(key: string): void {
    this.openedPreview = true;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { domain: key } });
  }

  /** Back to the wizard as it was. Without the entry before it, as after a reload, the URL is changed instead. */
  closePreview(): void {
    if (this.previewKey() === null) return;
    if (this.openedPreview) this.location.back();
    else void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    this.openedPreview = false;
  }

  /** Chooses the domain at the version previewed. It is added when the project is created. */
  useDomain(key: string, version: number): void {
    this.start.set('domain');
    this.domainKey.set(key);
    this.domainVersion.set(version);
    const seen = this.previewed.domain();
    if (seen?.key === key) { // the list may be older than the preview
      this.domains.update(list => list.map(d => d.key !== key ? d : { ...d, name: seen.name, description: seen.description,
        version, starterItemCount: domainEntityCount(seen.base), initialQuestionCount: seen.questions.length }));
    }
    this.wizard()?.errorMessage.set(null); // it asked for this
    this.closePreview();
  }

  setSource(value: string): void {
    this.source.set(value as SourceKind);
  }

  setFile(file: File): void {
    this.file.set(file);
  }

  /** Each step checks what it holds. Only the last one writes. */
  async onStepCommit(request: WizardCommitRequest): Promise<void> {
    switch (request.step.key) {
      case 'start':
      case 'source': {
        const problem = request.step.key === 'start' ? this.startProblem() : this.sourceProblem();
        if (problem) request.fail(problem);
        else request.complete();
        return;
      }
      case 'details':
        this.submitted.set(true);
        request.complete();
        return;
      default:
        if (this.tagDraft()?.addTyped() === false) {
          request.fail('Finish the tag you started, or clear it.');
          return;
        }
        await this.create(request);
    }
  }

  /** However a step is left, by its button, by Back or from the row of steps, the details follow the source. */
  onStepChange(key: string): void {
    this.wizardStep = key;
    if (this.start() !== 'source') {
      this.suggest({ name: '', description: '' });
    } else if (!this.sourceProblem()) {
      this.suggest(this.source() === 'idea' ? detailsFromIdea(this.idea())
        : { name: titleFromFile(this.file()!.name), description: '' });
    }
  }

  /** Fill in the details left blank, or still as the source before suggested them, when the source changed. */
  private suggest(next: { name: string; description: string }): void {
    const before = this.suggested();
    if (next.name === before.name && next.description === before.description) return;
    for (const field of ['name', 'description'] as const) {
      const control = this.detailsForm.controls[field];
      if (!control.value.trim() || control.value === before[field]) control.setValue(next[field]);
    }
    this.suggested.set(next);
  }

  /** Why the starting point can't be used, or null. */
  private startProblem(): string | null {
    return this.start() === 'domain' && !this.domain() ? 'Choose a domain.' : null;
  }

  /** Why the source can't be used, or null. */
  private sourceProblem(): string | null {
    const limits = this.availability();
    if (limits && !limits.available) return limits.reason ?? "This isn't available.";
    if (this.source() === 'idea') {
      const length = this.idea().trim().length;
      if (length === 0) return 'Describe your idea first.';
      return limits?.maxTextChars && length > limits.maxTextChars
        ? `The idea is ${length} characters. The limit is ${limits.maxTextChars}.` : null;
    }
    const file = this.file();
    if (!file) return 'Choose a file first.';
    return limits ? fileProblem(file, limits) : null;
  }

  // ---- creating ------------------------------------------------------------------------------------

  private async create(request: WizardCommitRequest): Promise<void> {
    if (this.working()) return;
    // Going back, or using the row of steps, can leave one that no longer passes; find out before the
    // project exists.
    const startProblem = this.startProblem();
    if (startProblem) {
      this.wizard()?.returnTo('start', startProblem);
      return;
    }
    const sourceProblem = this.start() === 'source' ? this.sourceProblem() : null;
    if (sourceProblem) {
      this.wizard()?.returnTo('source', sourceProblem);
      return;
    }
    if (this.detailsForm.invalid) {
      this.submitted.set(true);
      this.wizard()?.returnTo('details', 'Check the project details.');
      return;
    }
    this.working.set(true);
    try {
      const changed = this.start() === 'domain' && !this.created() ? await this.domainChanged() : null;
      if (changed) {
        this.wizard()?.returnTo('start', changed);
        return;
      }
      const refusal = await this.createProject();
      if (refusal) {
        if (refusal.stay) request.fail(refusal.message);
        else this.wizard()?.returnTo('details', refusal.message);
        return;
      }
      this.setup.set(this.setupSteps());
      for (const step of this.setup()) await this.run(step.key);
    } finally {
      this.working.set(false);
    }
    if (this.failed().length === 0) {
      this.leaving = true;
      request.complete(); // the wizard answers with finished, which opens the project or the review
    } else {
      this.recovering.set(true);
      afterNextRender(() => this.recoveryTitle()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  /**
   * #644: why the domain can't be added as it was previewed, or null. Checked before the project exists;
   * the server checks again when it is added, so when this can't be read the create goes on.
   */
  private async domainChanged(): Promise<string | null> {
    const name = this.domain()?.name;
    try {
      this.domains.set((await this.domainService.list()).filter(d => !d.hidden));
    } catch {
      return null;
    }
    const now = this.domain();
    if (now?.version === this.domainVersion()) return null;
    this.domainKey.set(null);
    this.domainVersion.set(null);
    return now ? `${name} is now version ${now.version}. Preview it again before you create the project.`
      : `${name} is no longer offered. Choose another starting point.`;
  }

  /** Creates the project, once. Returns why it wasn't, and whether that is about the details. */
  private async createProject(): Promise<{ message: string; stay: boolean } | null> {
    if (this.created()) return null;
    const details = this.details();
    clearServerErrors(this.detailsForm);
    let existing: ProjectDto | null = null;
    if (this.unansweredCreate) {
      const found = await this.findCreated(this.unansweredCreate);
      if (found === 'unknown') return { message: this.unanswered, stay: true };
      existing = found;
      if (existing && JSON.stringify(details) === JSON.stringify(this.unansweredCreate)) {
        this.created.set({ id: existing.id, name: existing.name });
        return null;
      }
    }
    // One that create did make takes any details changed since, rather than a second one being made.
    const result = await this.commands.execute<ProjectDto>('EditProject',
      { version: existing?.version ?? null, projectName: existing?.name ?? null, ...details });
    if (result.success && result.entity) {
      this.unansweredCreate = null;
      this.created.set({ id: result.entity.id, name: result.entity.name });
      return null;
    }
    if (isNetworkError(result)) {
      this.unansweredCreate ??= details;
      return { message: this.unanswered, stay: true };
    }
    const unresolved = applyCommandErrors(this.detailsForm, result.violations);
    return { message: unresolved.length ? unresolved.join('; ') : result.error ?? "The project wasn't created.",
      stay: false };
  }

  /** The details as the command takes them. */
  private details(): ProjectDetails {
    const { name, organization, description } = this.detailsForm.getRawValue();
    return {
      name: name.trim(),
      description,
      organizationId: typeof organization === 'object' && organization ? organization.id : null,
      organizationName: typeof organization === 'string' ? organization.trim() : organization ? null : '',
    };
  }

  private readonly unanswered = "Requel didn't get an answer, so the project may or may not exist yet. Try again: "
    + "it won't be created twice.";

  /**
   * After a create with no answer: the project, if that create did make it. Names are unique, so one of
   * the name sent that this user made, is still empty and has the description sent is it. Any other one of
   * that name is left alone, and the server refuses a second.
   */
  private async findCreated(sent: ProjectDetails): Promise<ProjectDto | 'unknown' | null> {
    try {
      const project = await this.projects.getProject(sent.name);
      const empty = project.goalCount + project.storyCount + project.actorCount + project.useCaseCount
        + project.glossaryTermCount === 0;
      const me = this.auth.user()?.username;
      const mine = !me || !project.createdBy || project.createdBy.endsWith(`[${me}]`);
      return empty && mine && (project.description ?? '') === sent.description ? project : null;
    } catch (err: unknown) {
      return (err as { status?: number })?.status === 0 ? 'unknown' : null;
    }
  }

  private setupSteps(): SetupStep[] {
    const steps: SetupStep[] = [];
    if (this.start() === 'domain') {
      steps.push({ key: 'domain', label: `Add the ${this.domain()?.name} domain`, state: 'waiting' });
    }
    if (this.tags().length > 0) steps.push({ key: 'tags', label: 'Add the tags', state: 'waiting' });
    if (this.start() === 'source') {
      steps.push({ key: 'import', state: 'waiting',
        label: this.source() === 'idea' ? 'Draft requirements from your idea' : 'Extract requirements from your document' });
    }
    return steps;
  }

  /** Runs one setup step again, then leaves when nothing is left to do. */
  async retry(key: SetupKey): Promise<void> {
    if (this.working()) return;
    this.working.set(true);
    try {
      await this.run(key);
    } finally {
      this.working.set(false);
    }
    if (this.failed().length === 0) {
      this.leaving = true;
      this.open();
    }
  }

  private async run(key: SetupKey): Promise<void> {
    this.mark(key, 'running');
    let error: string | null;
    try {
      error = key === 'domain' ? await this.addDomain() : key === 'tags' ? await this.addTags() : await this.startImport();
    } catch {
      error = "Requel didn't get an answer. Try again.";
    }
    this.mark(key, error ? 'failed' : 'done', error ?? undefined);
  }

  private mark(key: SetupKey, state: SetupStep['state'], error?: string): void {
    this.setup.update(steps => steps.map(s => s.key === key ? { ...s, state, error } : s));
  }

  /** Adding a domain the project already has changes nothing, so a retry is safe. */
  private async addDomain(): Promise<string | null> {
    const result = await this.domainService.add(this.created()!.name, this.domainKey()!, this.domainVersion()!);
    this.domainOutdated.set(result.code === DOMAIN_VERSION_CHANGED);
    return this.reason(result, "The domain wasn't added.");
  }

  /** Each tag on its own; the ones added aren't sent again. */
  private async addTags(): Promise<string | null> {
    const { id, name } = this.created()!;
    if (this.tagDraft()?.addTyped() === false) return 'Finish the tag you started, or clear it.';
    const problems: string[] = [];
    for (const tag of this.tags()) {
      const label = tagLabel(tag);
      if (this.tagged.has(label)) continue;
      const saved = await this.tagService.editTag(name, tag.category, tag.value);
      const problem = !saved.success || !saved.entity ? this.reason(saved, "The tag wasn't added.")
        : this.reason(await this.tagService.assignTag(saved.entity.id, 'Project', id), "The tag wasn't added.");
      if (problem) problems.push(`${label}: ${problem}`);
      else this.tagged.add(label);
    }
    return problems.length ? problems.join(' ') : null;
  }

  /** Starts the draft or the extraction. After a start with no answer, looks for that session first. */
  private async startImport(): Promise<string | null> {
    const project = this.created()!;
    const problem = this.sourceProblem();
    if (problem) return problem;
    const isIdea = this.source() === 'idea';
    const title = isIdea ? project.name : titleFromFile(this.file()!.name);
    if (this.importUnanswered) {
      let sessions: ImportSessionDto[];
      try {
        sessions = await this.imports.list(project.name);
      } catch {
        return "Requel couldn't check whether this already started. Try again.";
      }
      // The project was just created here, so its newest session of this mode and title is that one.
      const started = sessions.find(s => (s.mode ?? 'EXTRACT') === this.mode() && s.sourceTitle === title);
      if (started) {
        this.sessionId.set(started.id);
        return null;
      }
    }
    const result = isIdea ? await this.imports.startIdea(project.name, title, this.idea().trim())
      : await this.imports.startFile(project.name, this.file()!, title);
    this.importUnanswered = isNetworkError(result);
    if (result.success && result.entity) {
      this.sessionId.set(result.entity.id);
      return null;
    }
    return this.reason(result, isIdea ? "The draft didn't start." : "The extraction didn't start.");
  }

  /** Null when the command worked, else why it didn't. */
  private reason(result: CommandResult<unknown>, fallback: string): string | null {
    if (result.success) return null;
    return isNetworkError(result) ? "Requel didn't get an answer. Try again." : refusalMessage(result, fallback);
  }

  /** The review of the session this started, or the new project; nowhere if the user already went elsewhere. */
  open(): void {
    if (this.left) return;
    const name = this.created()?.name;
    if (!name) {
      this.onCancel();
      return;
    }
    const session = this.sessionId();
    void this.router.navigate(session === null ? ['/projects', name] : ['/projects', name, 'imports', session]);
  }

  onCancel(): void {
    void this.router.navigate(['/projects']);
  }

  stateText(s: SetupStep): string {
    return s.state === 'done' ? 'done' : s.state === 'failed' ? "didn't finish" : 'in progress';
  }

  stateIcon(s: SetupStep): string {
    return s.state === 'done' ? 'pi pi-check-circle' : s.state === 'failed' ? 'pi pi-exclamation-circle'
      : 'pi pi-spinner pi-spin';
  }
}
