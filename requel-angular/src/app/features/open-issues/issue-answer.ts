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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { Textarea } from '@openng/optimus-ui/textarea';
import { AnnotationService } from '../../core/annotation.service';
import { refusalMessage } from '../../core/command.service';
import { PermissionService } from '../../core/permission.service';
import { StakeholderService } from '../../core/stakeholder.service';
import { ANSWER_POSITION, IssueDto } from '../../models/annotation';
import { StakeholderDto } from '../../models/stakeholder';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { entityRoute } from '../../shared/entity-routes';
import { LoadingStateComponent } from '../../shared/loading-state';

/** As the server has them: the longest answer, and the longest name an item can have. */
const ANSWER_MAX = 4000;
const NAME_MAX = 255;

/** Names are the same whatever their case and accents, as the server compares them. */
const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;

/**
 * #647: answers a domain's open-text question under its row on Open Issues. The answer is kept with the
 * question. When it names a stakeholder, that is shown first, and is added only if the user says so; one
 * the project already has is offered instead of a second.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-issue-answer',
  standalone: true,
  imports: [FormsModule, RouterLink, ButtonModule, InputText, Textarea, AppFieldComponent, AppFieldControlDirective, LoadingStateComponent,
    SubmitErrorComponent],
  template: `
    @if (!ready()) {
      <app-loading-state label="Loading…" [lines]="2" testid="issue-answer-loading" />
    } @else if (canAnswer()) {
      <form (ngSubmit)="save(primary())" data-testid="issue-answer">
        <app-field label="Answer" [stacked]="true" [divider]="false">
          @if (fills()) {
            <input appFieldControl pInputText name="answer" autocomplete="off" [maxlength]="answerMax" [(ngModel)]="text" data-testid="issue-answer-text" />
          } @else {
            <textarea appFieldControl pTextarea name="answer" rows="4" [maxlength]="answerMax" [(ngModel)]="text" data-testid="issue-answer-text"></textarea>
          }
        </app-field>
        @if (reviews()) {
          <section class="rq-panel review" [attr.aria-label]="existing() ? 'Stakeholder to link' : 'Item to add'" data-testid="issue-answer-review">
            @if (existing(); as stakeholder) {
              <h3 class="rq-subheading">The project has this stakeholder</h3>
              <div class="item">
                <i class="pi pi-users" aria-hidden="true"></i>
                <div>
                  <p class="name">@if (routeOf(stakeholder); as route) {
                    <a class="rq-item-link" [routerLink]="route" target="_blank" data-testid="issue-answer-existing">{{ stakeholder.name }}<span
                      class="rq-visually-hidden"> (opens in a new tab)</span></a> }</p>
                  <p class="about">Stakeholder without an account</p>
                  @if (stakeholder.nonUserDetails?.text; as about) { <p class="about">{{ about }}</p> }
                </div>
              </div>
            } @else {
              <h3 class="rq-subheading">Review item to add</h3>
              @if (name()) {
                <div class="item">
                  <i class="pi pi-users" aria-hidden="true"></i>
                  <div><p class="name" data-testid="issue-answer-new">{{ name() }}</p><p class="about">Stakeholder without an account</p></div>
                </div>
              } @else { <p class="about">Your answer is the name of a new stakeholder.</p> }
              @if (tooLong()) { <p class="rq-field-error" data-testid="issue-answer-too-long">A name can have {{ nameMax }} characters. Shorten the answer, or save the answer only.</p> }
            }
          </section>
        }
        <p class="rq-visually-hidden" role="status">{{ existing() ? 'The project has a stakeholder with this name.' : '' }}</p>
        <app-submit-error [message]="error()" testid="issue-answer-error" />
        <div class="buttons">
          @if (reviews()) {
            <p-button type="button" label="Save answer only" severity="secondary" [outlined]="true" [loading]="saving() === 'only'"
                      [disabled]="!name() || !!saving()" data-testid="issue-answer-save-only" (onClick)="save('only')" />
          }
          <p-button type="submit" [label]="primaryLabel()" icon="pi pi-check" [loading]="saving() === primary()"
                    [disabled]="!name() || !!saving() || (reviews() && tooLong())" data-testid="issue-answer-save" />
        </div>
      </form>
    } @else {
      <p class="about" data-testid="issue-answer-read-only">Someone who can edit this project's notes and issues answers this in writing.</p>
    }
  `,
  styles: [`
    :host { display: block; margin-top: var(--rq-space-2); }
    p { margin: 0; }
    form { display: grid; gap: var(--rq-space-3); grid-template-columns: minmax(0, 1fr); }
    app-field { max-width: 40rem; }
    input, textarea { width: 100%; }
    .review { display: grid; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4); overflow-wrap: anywhere; }
    .item { display: flex; align-items: center; gap: var(--rq-space-3); min-width: 0; }
    .item > div { min-width: 0; }
    .item .pi { flex: none; color: var(--p-primary-color); }
    .name { font-weight: var(--rq-font-weight-bold); }
    .about { color: var(--p-text-secondary-color); }
    .buttons { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--rq-space-2);
      /* The default grey is under AA on the open row's tint. */
      --p-button-outlined-secondary-color: var(--p-text-color); }
  `],
})
export class IssueAnswerComponent implements OnInit {
  private readonly annotations = inject(AnnotationService);
  private readonly permissions = inject(PermissionService);
  private readonly stakeholderService = inject(StakeholderService);

  readonly projectName = input.required<string>();
  readonly issue = input.required<IssueDto>();
  /** What has been written. The panel holds it, so that it outlives a reload of the discussion. */
  readonly text = model.required<string>();

  /** The answer is saved; what the list says about it. */
  readonly answered = output<string>();
  /** The question was answered or removed since the panel opened; the server's words for it. */
  readonly overtaken = output<string>();

  readonly answerMax = ANSWER_MAX;
  readonly nameMax = NAME_MAX;
  /** The permissions are known, which say what is offered. */
  readonly ready = signal(false);
  readonly saving = signal<'only' | 'item' | null>(null);
  readonly error = signal<string | null>(null);
  private readonly stakeholders = signal<StakeholderDto[]>([]);

  private readonly position = computed(() => this.issue().positions.find(p => p.positionType === ANSWER_POSITION)!);
  readonly fills = computed(() => this.position().domainAnswer?.fills ?? null);
  readonly canAnswer = computed(() => this.permissions.canEdit('Annotation'));
  /** Without this permission an answer that names a stakeholder is only kept. */
  readonly reviews = computed(() => this.fills() === 'STAKEHOLDER_NAME' && this.permissions.canEdit('Stakeholder'));
  readonly name = computed(() => this.text().trim());
  readonly tooLong = computed(() => this.name().length > NAME_MAX);
  readonly existing = computed(() => this.name()
    ? this.stakeholders().find(s => s.type === 'non-user' && sameName(s.name.trim(), this.name())) ?? null : null);
  readonly primary = computed(() => this.reviews() ? 'item' as const : 'only' as const);
  readonly primaryLabel = computed(() => !this.reviews() ? 'Save answer'
    : this.existing() ? 'Save answer & link stakeholder' : 'Save answer & add stakeholder');

  ngOnInit(): void {
    void this.load();
  }

  /** The list is only for offering the one that is there: the server refuses a second in any case. */
  private async load(): Promise<void> {
    try {
      await this.permissions.loadForProject(this.projectName());
      this.ready.set(true);
      if (this.reviews()) this.stakeholders.set(await this.stakeholderService.listStakeholders(this.projectName()));
    } catch {
      this.ready.set(true);
    }
  }

  routeOf(stakeholder: StakeholderDto): string[] | null {
    return entityRoute(this.projectName(), 'NonUserStakeholder', stakeholder.id, stakeholder.entityKey);
  }

  async save(what: 'only' | 'item'): Promise<void> {
    if (this.saving() || !this.name() || (what === 'item' && this.tooLong())) return;
    const existing = this.existing();
    this.saving.set(what);
    this.error.set(null);
    const result = await this.annotations.answerQuestion(this.projectName(), this.issue().id, this.position().id, this.name(),
      what === 'only' ? null : existing ? 'LINK' : 'ADD');
    if (result.success) {
      this.answered.emit(what === 'only' ? 'Answer saved.'
        : existing ? `Answer saved and linked to the stakeholder “${existing.name}”.` : `Answer saved, and the stakeholder “${this.name()}” added.`);
      return;
    }
    this.saving.set(null);
    const why = refusalMessage(result, 'The answer could not be saved.');
    if (result.status === 404 || result.violations?.some(v => v.field === 'issueId')) {
      this.overtaken.emit(result.status === 404 ? 'That question is no longer in the project.' : why);
      return;
    }
    this.error.set(why);
    // someone may have added or removed the stakeholder since, or taken a permission away
    void this.load();
  }
}
