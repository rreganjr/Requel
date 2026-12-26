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
import { Component, Input, OnChanges, SimpleChanges, signal, computed, ChangeDetectionStrategy, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { SelectModule } from '@openng/optimus-ui/select';
import { MessageService } from '@openng/optimus-ui/api';
import { RouterLink } from '@angular/router';
import { ANSWER_POSITION, AnnotationSubjectDto, AnnotationsDto, ISSUE_SEVERITY_OPTIONS, IssueDto, IssueSeverity, NoteDto, PositionDto, STALE_LABEL, STALE_TOOLTIP, SUPPORT_LEVEL_OPTIONS, severityLabel, severityRank } from '../models/annotation';
import { AiReviewService } from '../core/ai-review.service';
import { AnnotationService } from '../core/annotation.service';
import { PermissionService } from '../core/permission.service';
import { AppCardComponent } from './app-card';
import { AppTagComponent } from './app-tag';
import { ErrorStateComponent } from './error-state';
import { SubmitErrorComponent } from './app-submit-error';
import { InlineErrorComponent } from './app-inline-error';
import { entityNotesParams, entityRoute } from './entity-routes';
import { notBlank } from './form-errors';
import { RqTone, issueSeverityIcon, issueSeverityTone, supportLevelIcon, supportLevelTone } from './severity';

/** The project route segment of each entity type a relationship issue can name (#266). */
const SUBJECT_ROUTES: Record<string, string> = {
  Goal: 'goals', Story: 'stories', Actor: 'actors', Scenario: 'scenarios',
  UseCase: 'use-cases', GlossaryTerm: 'terms',
};

const SUBJECT_LABELS: Record<string, string> = { UseCase: 'Use case', GlossaryTerm: 'Glossary term' };

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-annotations-section',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, ButtonModule, InputText, TextareaModule, CheckboxModule, SelectModule, AppCardComponent, AppTagComponent, ErrorStateComponent, SubmitErrorComponent, InlineErrorComponent],
  template: `
    @if (entityId != null) {
      <div class="annotations-section" data-testid="annotations-section">
        <app-card>
        <div class="section-header">
          <!--
            h2, not h3: this is a top-level page section, a sibling of the "Referenced By"
            and "Relations" sections that issue #158 standardised on h2.rq-section-title.
            As an h3 directly under the page h1 it produced an axe heading-order violation
            on every editor that mounts it, whenever the editor's own optional h2 sections
            happened to be empty. Found and fixed under issue #132.
            NB: no backticks in this comment - the template is a TS template literal.
          -->
          <h2 class="rq-section-title">Annotations</h2>
          <div class="header-actions">
            @if (hasStale()) {
              <p-button [label]="hideStale() ? 'Show stale' : 'Hide stale'"
                        [icon]="hideStale() ? 'pi pi-eye' : 'pi pi-eye-slash'"
                        size="small" severity="secondary" [text]="true"
                        data-testid="annotation-hide-stale"
                        [ariaLabel]="hideStale() ? 'Show annotations that may no longer apply' : 'Hide annotations that may no longer apply'"
                        [attr.aria-pressed]="hideStale()"
                        (onClick)="hideStale.set(!hideStale())" />
            }
            @if (annotations().issues.length > 0) {
              <p-button [label]="allIssuesCollapsed() ? 'Expand all' : 'Collapse all'"
                        [icon]="allIssuesCollapsed() ? 'pi pi-angle-down' : 'pi pi-angle-up'"
                        size="small" severity="secondary" [text]="true"
                        data-testid="annotation-collapse-all"
                        [ariaLabel]="allIssuesCollapsed() ? 'Expand all issues' : 'Collapse all issues'"
                        (onClick)="toggleAll()" />
            }
            @if (canEditAnnotations()) {
              <div class="action-buttons">
                <p-button label="Add Note" icon="pi pi-comment" size="small" severity="secondary"
                          data-testid="annotation-add-note"
                          [outlined]="true" (onClick)="showNoteForm.set(true)" />
                <p-button label="Add Issue" icon="pi pi-exclamation-triangle" size="small" severity="warn"
                          data-testid="annotation-add-issue"
                          [outlined]="true" (onClick)="showIssueForm.set(true)" />
              </div>
            }
          </div>
        </div>

        @if (loadError()) {
          <app-error-state severity="warn" [message]="loadError()!" retryLabel="Retry"
                           testid="annotations-load-error" (retry)="reload()" />
        }
        <app-submit-error [message]="actionError()" testid="annotations-action-error" />

        <!-- Add Note form -->
        @if (showNoteForm()) {
          <fieldset class="add-form rq-fieldset" data-testid="annotation-note-form" [formGroup]="noteForm"><legend class="rq-visually-hidden">Add note</legend>
            <textarea pTextarea formControlName="text" rows="2" placeholder="Note text..."
                      aria-label="Note text" class="add-textarea"
                      data-testid="annotation-note-text"
                      [attr.aria-invalid]="noteErr.message() ? 'true' : null"
                      [attr.aria-describedby]="noteErr.message() ? 'annotation-note-error' : null"></textarea>
            <app-inline-error #noteErr [control]="noteForm.controls.text" id="annotation-note-error"
                              [submitted]="noteSubmitted()" [overrides]="{ required: 'Note text is required.' }"
                              testid="annotation-note-error" />
            <div class="form-actions">
              <p-button label="Save Note" icon="pi pi-check" size="small"
                        data-testid="annotation-save-note" (onClick)="saveNote()" />
              <p-button label="Cancel" size="small" severity="secondary" [outlined]="true"
                        (onClick)="cancelNote()" />
            </div>
          </fieldset>
        }

        <!-- Add Issue form -->
        @if (showIssueForm()) {
          <fieldset class="add-form rq-fieldset" data-testid="annotation-issue-form" [formGroup]="issueForm"><legend class="rq-visually-hidden">Add issue</legend>
            <textarea pTextarea formControlName="text" rows="2" placeholder="Issue text..."
                      aria-label="Issue text" class="add-textarea"
                      data-testid="annotation-issue-text"
                      [attr.aria-invalid]="issueErr.message() ? 'true' : null"
                      [attr.aria-describedby]="issueErr.message() ? 'annotation-issue-error' : null"></textarea>
            <app-inline-error #issueErr [control]="issueForm.controls.text" id="annotation-issue-error"
                              [submitted]="issueSubmitted()" [overrides]="{ required: 'Issue text is required.' }"
                              testid="annotation-issue-error" />
            <div class="must-resolve-row">
              <p-checkbox formControlName="mustResolve" [binary]="true" inputId="mustResolve" />
              <label for="mustResolve">Must be resolved</label>
            </div>
            <div class="severity-row">
              <label for="annotation-issue-severity">Severity</label>
              <p-select formControlName="severity" [options]="severityOptions"
                        optionLabel="label" optionValue="value"
                        inputId="annotation-issue-severity" ariaLabel="Severity"
                        data-testid="annotation-issue-severity" />
            </div>
            <div class="form-actions">
              <p-button label="Save Issue" icon="pi pi-check" size="small" severity="warn"
                        data-testid="annotation-save-issue" (onClick)="saveIssue()" />
              <p-button label="Cancel" size="small" severity="secondary" [outlined]="true"
                        (onClick)="cancelIssue()" />
            </div>
          </fieldset>
        }

        <!-- Notes list -->
        @for (note of visibleNotes(); track note.id) {
          <div class="annotation note-item" data-testid="annotation-note"
               [class.stale]="note.stale" [attr.data-stale]="note.stale ? 'true' : null">
            <div class="annotation-row">
              <app-tag data-testid="annotation-note-badge" [tone]="'info'" icon="pi pi-comment" label="Note" />
              @if (note.stale) {
                <span [attr.title]="staleTooltip">
                  <app-tag data-testid="annotation-stale-badge" [tone]="'neutral'" icon="pi pi-history" [label]="staleLabel" />
                </span>
              }
              @if (note.sourceKind === 'POLICY') {
                <app-tag data-testid="annotation-policy-badge" [tone]="'neutral'" icon="pi pi-shield"
                         [label]="'Policy: ' + (note.sourceName ?? 'policy')" />
              }
              <span class="annotation-text">{{ note.text }}</span>
              <span class="annotation-creator">{{ note.createdBy }}</span>
              @if (canEditAnnotations()) {
                <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small"
                          data-testid="annotation-delete-note" ariaLabel="Delete note"
                          (onClick)="deleteNote(note)" />
              }
            </div>
          </div>
        }

        <!-- Issues list -->
        @for (issue of visibleIssues(); track issue.id) {
          <div class="annotation issue-item" data-testid="annotation-issue"
               [attr.data-resolved]="issue.resolved" [class.resolved]="issue.resolved"
               [class.stale]="issue.stale" [attr.data-stale]="issue.stale ? 'true' : null"
               [class.collapsed]="isCollapsed(issue.id)">
            <div class="annotation-row">
              <p-button [icon]="isCollapsed(issue.id) ? 'pi pi-angle-right' : 'pi pi-angle-down'"
                        [text]="true" size="small" severity="secondary"
                        data-testid="annotation-toggle-issue"
                        [ariaLabel]="isCollapsed(issue.id) ? 'Expand issue' : 'Collapse issue'"
                        (onClick)="toggleIssue(issue.id)" />
              <app-tag data-testid="annotation-issue-badge"
                       [tone]="issue.resolved ? 'success' : 'warning'"
                       [icon]="issue.resolved ? 'pi pi-check-circle' : 'pi pi-exclamation-triangle'"
                       [label]="issue.resolved ? 'Resolved' : 'Issue'" />
              <app-tag data-testid="annotation-issue-severity-badge"
                       [attr.data-severity]="issue.severity"
                       [tone]="severityTone(issue.severity)" [icon]="severityIcon(issue.severity)"
                       [label]="formatSeverity(issue.severity)" />
              @if (issue.mustBeResolved && !issue.resolved) {
                <app-tag [tone]="'danger'" icon="pi pi-exclamation-circle" label="Must Resolve" />
              }
              @if (issue.stale) {
                <span [attr.title]="staleTooltip">
                  <app-tag data-testid="annotation-stale-badge" [tone]="'neutral'" icon="pi pi-history" [label]="staleLabel" />
                </span>
              }
              @if (issue.sourceKind === 'POLICY') {
                <app-tag data-testid="annotation-policy-badge" [tone]="'neutral'" icon="pi pi-shield"
                         [label]="'Policy: ' + (issue.sourceName ?? 'policy')" />
              }
              @if (issue.sourceKind === 'CORPUS') {
                <app-tag data-testid="annotation-corpus-badge" [tone]="'neutral'" icon="pi pi-sitemap"
                         [label]="issue.sourceName ?? 'Consistency review'" />
              }
              <span class="annotation-text">{{ issue.text }}</span>
              <span class="annotation-creator">{{ issue.createdBy }}</span>
              @if (canEditAnnotations()) {
                <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small"
                          data-testid="annotation-delete-issue" ariaLabel="Delete issue"
                          (onClick)="deleteIssue(issue)" />
              }
            </div>
            @if (otherSubjects(issue); as others) {
              @if (others.length > 0) {
                <div class="subjects-row" data-testid="annotation-also-on">
                  <span class="resolution-label">Also on:</span>
                  @for (subject of others; track subject.type + subject.id; let last = $last) {
                    @if (subjectLink(subject); as link) {
                      <a [routerLink]="link" [queryParams]="notesParams(subject)" data-testid="annotation-also-on-link">{{ subjectLabel(subject) }}</a>
                    } @else {
                      <span>{{ subjectLabel(subject) }}</span>
                    }
                    @if (!last) { <span>, </span> }
                  }
                </div>
              }
            }
            @if (!isCollapsed(issue.id)) {
            @if (issue.resolved && issue.resolvedByPosition) {
              <div class="resolution-row">
                <span class="resolution-label">Resolution:</span>
                <span class="resolution-text">{{ issue.resolvedByPosition }}</span>
                @if (issue.resolvedBy) {
                  <span class="annotation-creator">by {{ issue.resolvedBy }}</span>
                }
                @if (answeredItem(issue); as item) {
                  <span class="answered-item" data-testid="annotation-answered-item">Stakeholder:
                    <a class="rq-item-link" [routerLink]="item.route">{{ item.name }}</a></span>
                }
              </div>
            }

            <!-- Positions -->
            @for (pos of issue.positions; track pos.id) {
              <div class="position-item" data-testid="annotation-position">
                <div class="annotation-row">
                  <app-tag data-testid="annotation-position-badge" [tone]="'neutral'" icon="pi pi-flag" label="Position" />
                  <span class="annotation-text">{{ pos.text }}</span>
                  <span class="annotation-creator">{{ pos.createdBy }}</span>
                  @if (canEditAnnotations() && !issue.resolved && pos.positionType === answerPosition) {
                    <a class="p-button p-button-sm p-button-outlined p-button-success" data-testid="annotation-answer"
                       [routerLink]="['/projects', projectName, 'open-issues']" [queryParams]="{ issue: issue.id }">
                      <i class="pi pi-pencil" aria-hidden="true"></i> Answer</a>
                  } @else if (canEditAnnotations() && !issue.resolved) {
                    <p-button [label]="resolveLabel(pos.positionType)" icon="pi pi-check-circle"
                              data-testid="annotation-resolve-issue"
                              size="small" severity="success" [outlined]="true"
                              (onClick)="resolveIssue(issue, pos)" />
                  }
                  @if (canEditAnnotations()) {
                    <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small"
                              data-testid="annotation-delete-position" ariaLabel="Delete position"
                              (onClick)="deletePosition(pos)" />
                  }
                </div>

                <!-- Arguments -->
                @for (arg of pos.arguments; track arg.id) {
                  <div class="argument-item" data-testid="annotation-argument">
                    <div class="annotation-row">
                      <app-tag [tone]="supportTone(arg.supportLevel)"
                               [icon]="supportIcon(arg.supportLevel)"
                               [label]="formatSupportLevel(arg.supportLevel)" />
                      <span class="annotation-text">{{ arg.text }}</span>
                      <span class="annotation-creator">{{ arg.createdBy }}</span>
                      @if (canEditAnnotations()) {
                        <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small"
                                  data-testid="annotation-delete-argument" ariaLabel="Delete argument"
                                  (onClick)="deleteArgument(pos, arg)" />
                      }
                    </div>
                  </div>
                }

                <!-- Add Argument form -->
                @if (addArgPositionId() === pos.id) {
                  <fieldset class="add-form nested-form rq-fieldset" data-testid="annotation-argument-form" [formGroup]="argumentForm"><legend class="rq-visually-hidden">Add argument</legend>
                    <input pInputText formControlName="text" placeholder="Argument text..."
                           data-testid="annotation-argument-text" class="add-input"
                           [attr.aria-invalid]="argErr.message() ? 'true' : null"
                           [attr.aria-describedby]="argErr.message() ? 'annotation-argument-error' : null" />
                    <app-inline-error #argErr [control]="argumentForm.controls.text" id="annotation-argument-error"
                                      [submitted]="argSubmitted()" [overrides]="{ required: 'Argument text is required.' }"
                                      testid="annotation-argument-error" />
                    <p-select formControlName="supportLevel" [options]="supportLevelOptions"
                              optionLabel="label" optionValue="value" placeholder="Support level" />
                    <div class="form-actions">
                      <p-button label="Save" icon="pi pi-check" size="small"
                                data-testid="annotation-save-argument" (onClick)="saveArgument(pos)" />
                      <p-button label="Cancel" size="small" severity="secondary" [outlined]="true"
                                (onClick)="addArgPositionId.set(null)" />
                    </div>
                  </fieldset>
                }
                @if (canEditAnnotations() && addArgPositionId() !== pos.id) {
                  <p-button label="Add Argument" icon="pi pi-plus" size="small" [text]="true"
                            (onClick)="startAddArgument(pos)" />
                }
              </div>
            }

            <!-- Add Position form -->
            @if (addPosIssueId() === issue.id) {
              <fieldset class="add-form nested-form rq-fieldset" data-testid="annotation-position-form" [formGroup]="positionForm"><legend class="rq-visually-hidden">Add position</legend>
                <input pInputText formControlName="text" placeholder="Position text..."
                       data-testid="annotation-position-text" class="add-input"
                       [attr.aria-invalid]="posErr.message() ? 'true' : null"
                       [attr.aria-describedby]="posErr.message() ? 'annotation-position-error' : null" />
                <app-inline-error #posErr [control]="positionForm.controls.text" id="annotation-position-error"
                                  [submitted]="posSubmitted()" [overrides]="{ required: 'Position text is required.' }"
                                  testid="annotation-position-error" />
                <div class="form-actions">
                  <p-button label="Save" icon="pi pi-check" size="small"
                            data-testid="annotation-save-position" (onClick)="savePosition(issue)" />
                  <p-button label="Cancel" size="small" severity="secondary" [outlined]="true"
                            (onClick)="addPosIssueId.set(null)" />
                </div>
              </fieldset>
            }
            @if (canEditAnnotations() && addPosIssueId() !== issue.id) {
              <p-button label="Add Position" icon="pi pi-plus" size="small" [text]="true"
                        (onClick)="startAddPosition(issue)" />
            }
            }
          </div>
        }

        @if (annotations().notes.length === 0 && annotations().issues.length === 0 && !showNoteForm() && !showIssueForm()) {
          <p class="empty-text">No annotations.</p>
        } @else if (hideStale() && visibleNotes().length === 0 && visibleIssues().length === 0) {
          <p class="empty-text" data-testid="annotation-all-stale-hidden">Every annotation here may no longer apply and is hidden.</p>
        }
        </app-card>
      </div>
    }
  `,
  styles: [`
    .annotations-section { margin-top: 1.5rem; }
    .section-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .section-header h2 { margin: 0; }
    .header-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
    .action-buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }

    .add-form { background: var(--p-surface-50); border: 1px solid var(--p-surface-200); border-radius: 6px; padding: 0.75rem; margin-bottom: 0.75rem; }
    .nested-form { margin-left: 1.5rem; margin-top: 0.5rem; }
    .add-textarea { width: 100%; }
    .add-input { width: 100%; }
    .must-resolve-row { display: flex; align-items: center; gap: 0.5rem; margin: 0.5rem 0; }
    .severity-row { display: flex; align-items: center; gap: 0.5rem; margin: 0.5rem 0; }
    .form-actions { display: flex; gap: 0.5rem; margin-top: 0.5rem; }

    .annotation { border: 1px solid var(--p-surface-200); border-radius: 6px; padding: 0.5rem 0.75rem; margin-bottom: 0.5rem; }
    /* Left-border accents echo each item's app-tag tone (Note=info, Issue=warning,
       Resolved=success) so the strip and the badge read as one, from the same tokens. */
    .note-item { border-left: 3px solid var(--rq-tag-info-fg); }
    .issue-item { border-left: 3px solid var(--rq-tag-warning-fg); }
    .issue-item.resolved { border-left-color: var(--rq-tag-success-fg); opacity: 0.8; }
    /* #270: an assistant's annotation raised against text that has since changed. Muted, with a
       neutral strip; the "May no longer apply" tag carries the meaning, not the colour. */
    .annotation.stale { opacity: 0.7; border-left-color: var(--rq-tag-neutral-fg); }
    .position-item { margin-left: 1.5rem; border-left: 3px solid var(--p-surface-400); padding: 0.4rem 0.75rem; margin-top: 0.4rem; }
    .argument-item { margin-left: 1.5rem; padding: 0.25rem 0.5rem; margin-top: 0.25rem; }

    .annotation-row { display: flex; align-items: baseline; gap: 0.5rem; flex-wrap: wrap; }
    .resolution-row, .subjects-row { display: flex; align-items: baseline; gap: 0.4rem; margin-top: 0.25rem; font-size: 0.8rem; flex-wrap: wrap; }
    .resolution-label { font-weight: 600; color: var(--rq-tag-success-fg); white-space: nowrap; }
    .resolution-text { color: var(--p-text-color); font-style: italic; }

    /* #519: a 16rem basis, not 0: on a narrow window the creator and the actions wrap onto
       their own line and the text keeps the width, instead of the text shrinking to a word
       per line beside them. */
    .annotation-text { flex: 1 1 16rem; min-width: 0; }
    /* Collapsed issue (#226): the row is one line and the text ellipsizes. */
    .issue-item.collapsed .annotation-row { flex-wrap: nowrap; }
    .issue-item.collapsed .annotation-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    /* An assistant's credit can be wider than a phone, so it wraps; not in a collapsed row. */
    .annotation-creator { min-width: 0; font-size: 0.75rem; color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .issue-item.collapsed .annotation-creator { white-space: nowrap; }
    .empty-text { color: var(--p-text-secondary-color); font-style: italic; }
  `]
})
export class AnnotationsSectionComponent implements OnChanges {
  @Input() projectName = '';
  @Input() entityType = '';
  /**
   * #486: an issue on the entity was resolved. A position can change the entity itself (a
   * rewrite renames it, a merge drops a step, a spelling fix edits its text), and the change
   * events skip the session that made it, so the editor hosting this section reloads on this.
   */
  readonly resolved = output<void>();
  @Input() entityId: number | null = null;

  /** #266: the other entities a relationship issue is on (not the one this section shows). */
  otherSubjects(issue: IssueDto): AnnotationSubjectDto[] {
    return (issue.subjects ?? []).filter(s => !(s.type === this.entityType && s.id === this.entityId));
  }

  /** #266: the editor route of a subject; null for a step, which has no page. */
  subjectLink(subject: AnnotationSubjectDto): unknown[] | null {
    const segment = SUBJECT_ROUTES[subject.type];
    return segment ? ['/projects', this.projectName, segment, subject.entityKey ?? subject.id] : null;
  }

  /** #625: a use case opens at its Notes & issues tab, where the issue is. */
  notesParams(subject: AnnotationSubjectDto): { tab: string } | undefined {
    return entityNotesParams(subject.type);
  }

  subjectLabel(subject: AnnotationSubjectDto): string {
    const type = SUBJECT_LABELS[subject.type] ?? subject.type;
    return type + ' "' + (subject.name ?? '#' + subject.id) + '"';
  }
  /**
   * Whether the current user may write annotations here.
   *
   * Deliberately NOT an input taking the host entity's Edit permission (issue #305). Every
   * annotation write — notes, issues, positions, arguments and resolving — is authorized on
   * the backend as Annotation[Edit], not as Goal[Edit] or GlossaryTerm[Edit], so gating the
   * UI on the host entity's permission both hid actions a user was entitled to and offered
   * actions the backend would refuse.
   */
  readonly canEditAnnotations = computed(() => this.permissionService.canEdit('Annotation'));

  private _annotations = signal<AnnotationsDto>({ notes: [], issues: [] });
  annotations = this._annotations.asReadonly();

  readonly staleLabel = STALE_LABEL;
  readonly staleTooltip = STALE_TOOLTIP;
  /** #270: hide notes and issues that may no longer apply. Off by default, not persisted. */
  readonly hideStale = signal(false);
  /** True when any note or issue here may no longer apply; the toggle shows only then. */
  readonly hasStale = computed(() => {
    const a = this.annotations();
    return a.notes.some(n => n.stale) || a.issues.some(i => i.stale);
  });
  /** Notes in creation order, stale ones last (#270), less the stale ones when hidden. */
  readonly visibleNotes = computed(() => {
    const notes = [...this.annotations().notes]
      .sort((a, b) => Number(!!a.stale) - Number(!!b.stale) || a.id - b.id);
    return this.hideStale() ? notes.filter(n => !n.stale) : notes;
  });
  /**
   * Issues highest severity first (#271), then fresh before stale (#270), then creation order,
   * less the stale ones when hidden. The server sends them in this order already; sorting here
   * keeps it after a local change too.
   */
  readonly visibleIssues = computed(() => {
    const issues = [...this.annotations().issues].sort((a, b) =>
      severityRank(b.severity) - severityRank(a.severity)
      || Number(!!a.stale) - Number(!!b.stale)
      || a.id - b.id);
    return this.hideStale() ? issues.filter(i => !i.stale) : issues;
  });
  // Non-blocking inline warning when the supplemental annotation load fails,
  // instead of the previous silent swallow (issue #131).
  private _loadError = signal<string | null>(null);
  loadError = this._loadError.asReadonly();
  private _actionError = signal<string | null>(null);
  actionError = this._actionError.asReadonly();

  showNoteForm = signal(false);
  showIssueForm = signal(false);
  addPosIssueId = signal<number | null>(null);
  addArgPositionId = signal<number | null>(null);

  /**
   * Ids of issues collapsed in the disclosure layer (#226, A1). Default empty =
   * every issue expanded, matching the pre-#226 behavior. Stale ids for deleted
   * issues are harmless (membership-only) and ignored by allIssuesCollapsed.
   */
  private readonly collapsedIssueIds = signal<Set<number>>(new Set());

  isCollapsed(issueId: number): boolean {
    return this.collapsedIssueIds().has(issueId);
  }

  toggleIssue(issueId: number): void {
    const next = new Set(this.collapsedIssueIds());
    if (!next.delete(issueId)) next.add(issueId);
    this.collapsedIssueIds.set(next);
  }

  /** True when there is at least one issue and all of them are collapsed. */
  readonly allIssuesCollapsed = computed(() => {
    const issues = this.annotations().issues;
    if (issues.length === 0) return false;
    const collapsed = this.collapsedIssueIds();
    return issues.every(i => collapsed.has(i.id));
  });

  /** Collapse every issue, or expand all when they are already collapsed. */
  toggleAll(): void {
    if (this.allIssuesCollapsed()) {
      this.collapsedIssueIds.set(new Set());
    } else {
      this.collapsedIssueIds.set(new Set(this.annotations().issues.map(i => i.id)));
    }
  }

  readonly noteForm = new FormGroup({
    text: new FormControl('', { nonNullable: true, validators: [notBlank()] }),
  });
  readonly issueForm = new FormGroup({
    text: new FormControl('', { nonNullable: true, validators: [notBlank()] }),
    mustResolve: new FormControl(false, { nonNullable: true }),
    severity: new FormControl<IssueSeverity>('MEDIUM', { nonNullable: true }),
  });
  readonly positionForm = new FormGroup({
    text: new FormControl('', { nonNullable: true, validators: [notBlank()] }),
  });
  readonly argumentForm = new FormGroup({
    text: new FormControl('', { nonNullable: true, validators: [notBlank()] }),
    supportLevel: new FormControl('For', { nonNullable: true }),
  });
  protected readonly noteSubmitted = signal(false);
  protected readonly issueSubmitted = signal(false);
  protected readonly posSubmitted = signal(false);
  protected readonly argSubmitted = signal(false);

  readonly supportLevelOptions = SUPPORT_LEVEL_OPTIONS;
  readonly severityOptions = ISSUE_SEVERITY_OPTIONS;

  constructor(
    private annotationService: AnnotationService,
    private permissionService: PermissionService,
    private messageService: MessageService,
    aiReviews: AiReviewService
  ) {
    // #387: a review requested with the editor's button finished; its findings are on the entity.
    aiReviews.completed$.pipe(takeUntilDestroyed()).subscribe(target => {
      if (target.entityType === this.entityType && target.entityId === this.entityId) {
        this.reload();
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.entityId != null && (changes['entityId'] || changes['entityType'] || changes['projectName'])) {
      this.load();
    }
  }

  /** Re-run the annotation load; wired to the inline warning's (retry) output. */
  reload(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    if (!this.entityId) return;
    try {
      const data = await this.annotationService.getAnnotations(this.projectName, this.entityType, this.entityId);
      this._annotations.set(data);
      this._loadError.set(null);
      this._actionError.set(null);
    } catch {
      // Annotations are supplemental, so a failure must not block the editor — but
      // it is no longer swallowed silently: surface a non-blocking inline warning
      // so the lost capability is visible and retryable (issue #131). Annotations
      // are central to requirements triage, so hiding a failure is costly.
      this._loadError.set('Annotations could not be loaded.');
    }
  }

  async saveNote(): Promise<void> {
    this.noteSubmitted.set(true);
    if (this.noteForm.invalid || !this.entityId) {
      this.noteForm.controls.text.markAsTouched();
      return;
    }
    const result = await this.annotationService.addNote(this.projectName, this.entityType, this.entityId, this.noteForm.controls.text.value.trim());
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Note added', life: 3000 });
      this.cancelNote();
      await this.load();
    } else {
      this._actionError.set(result.error ?? 'Failed to add note.');
    }
  }

  cancelNote(): void {
    this.showNoteForm.set(false);
    this.noteForm.reset({ text: '' });
    this.noteSubmitted.set(false);
  }

  async saveIssue(): Promise<void> {
    this.issueSubmitted.set(true);
    if (this.issueForm.invalid || !this.entityId) {
      this.issueForm.controls.text.markAsTouched();
      return;
    }
    const raw = this.issueForm.getRawValue();
    const result = await this.annotationService.addIssue(this.projectName, this.entityType, this.entityId, raw.text.trim(), raw.mustResolve, raw.severity);
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Issue added', life: 3000 });
      this.cancelIssue();
      await this.load();
    } else {
      this._actionError.set(result.error ?? 'Failed to add issue.');
    }
  }

  cancelIssue(): void {
    this.showIssueForm.set(false);
    this.issueForm.reset({ text: '', mustResolve: false, severity: 'MEDIUM' });
    this.issueSubmitted.set(false);
  }

  async deleteNote(note: NoteDto): Promise<void> {
    const result = await this.annotationService.deleteNote(this.projectName, note.id);
    if (result.success) {
      await this.load();
    }
  }

  async deleteIssue(issue: IssueDto): Promise<void> {
    const result = await this.annotationService.deleteIssue(this.projectName, issue.id);
    if (result.success) {
      await this.load();
    }
  }

  startAddPosition(issue: IssueDto): void {
    this.addPosIssueId.set(issue.id);
    this.positionForm.reset({ text: '' });
    this.posSubmitted.set(false);
  }

  async savePosition(issue: IssueDto): Promise<void> {
    this.posSubmitted.set(true);
    if (this.positionForm.invalid) {
      this.positionForm.controls.text.markAsTouched();
      return;
    }
    const result = await this.annotationService.addPosition(this.projectName, issue.id, this.positionForm.controls.text.value.trim());
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Position added', life: 3000 });
      this.addPosIssueId.set(null);
      this.positionForm.reset({ text: '' });
      this.posSubmitted.set(false);
      await this.load();
    } else {
      this._actionError.set(result.error ?? 'Failed to add position.');
    }
  }

  async deletePosition(pos: PositionDto): Promise<void> {
    const result = await this.annotationService.deletePosition(this.projectName, pos.id);
    if (result.success) {
      await this.load();
    }
  }

  startAddArgument(pos: PositionDto): void {
    this.addArgPositionId.set(pos.id);
    this.argumentForm.reset({ text: '', supportLevel: 'For' });
    this.argSubmitted.set(false);
  }

  async saveArgument(pos: PositionDto): Promise<void> {
    this.argSubmitted.set(true);
    if (this.argumentForm.invalid) {
      this.argumentForm.controls.text.markAsTouched();
      return;
    }
    const raw = this.argumentForm.getRawValue();
    const result = await this.annotationService.addArgument(this.projectName, pos.id, raw.text.trim(), raw.supportLevel);
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Argument added', life: 3000 });
      this.addArgPositionId.set(null);
      this.argumentForm.reset({ text: '', supportLevel: 'For' });
      this.argSubmitted.set(false);
      await this.load();
    } else {
      this._actionError.set(result.error ?? 'Failed to add argument.');
    }
  }

  async deleteArgument(pos: PositionDto, arg: { id: number }): Promise<void> {
    const result = await this.annotationService.deleteArgument(this.projectName, arg.id);
    if (result.success) {
      await this.load();
    }
  }

  /** Argument support level -> app-tag tone (see severity.ts / the N2 mapping). */
  supportTone(supportLevel: string): RqTone {
    return supportLevelTone(supportLevel);
  }

  /** Argument support level -> app-tag leading icon. */
  supportIcon(supportLevel: string): string {
    return supportLevelIcon(supportLevel);
  }

  /** Issue severity (#271) -> app-tag tone / icon / label. */
  severityTone(severity: string): RqTone {
    return issueSeverityTone(severity);
  }

  severityIcon(severity: string): string {
    return issueSeverityIcon(severity);
  }

  formatSeverity(severity: string): string {
    return severityLabel(severity);
  }

  formatSupportLevel(level: string): string {
    return SUPPORT_LEVEL_OPTIONS.find(o => o.value === level)?.label ?? level;
  }

  /** #647: an open-text question is answered on Open Issues, which has the form for it. */
  readonly answerPosition = ANSWER_POSITION;

  /** #647: the item a written answer named, while the project has it. */
  answeredItem(issue: IssueDto): { name: string; route: string[] } | null {
    const item = issue.positions.find(p => p.positionType === ANSWER_POSITION)?.domainAnswer?.item;
    const route = item ? entityRoute(this.projectName, item.entityType, item.id, item.entityKey) : null;
    return item && route ? { name: item.name, route } : null;
  }

  resolveLabel(positionType: string): string {
    switch (positionType) {
      case 'AddWordToDictionaryPosition': return 'Add to Dictionary';
      case 'ChangeSpellingPosition': return 'Fix Spelling';
      case 'RewriteNamePosition': return 'Rewrite';
      case 'MergeStepsPosition': return 'Merge';
      case 'MergeAllStepsPosition': return 'Merge all'; // #613
      // #468
      case 'SetStepActorPosition': return 'Set Actor';
      case 'AddActorToUseCasePosition': return 'Add to Use Case';
      case 'AddActorPosition': return 'Add as Actor';
      case 'AddGlossaryTermPosition': return 'Add to Glossary';
      case 'IgnorePosition': return 'Ignore';
      // #515: an answer to a domain question; choosing it adds the answer's requirements
      case 'ApplyDomainOptionPosition': return 'Choose';
      // #581: give the scenario its domain's changed steps
      case 'UseDomainStepsPosition': return 'Use';
      // #386: a plain position (Add Position) is the resolution itself, not an ignore.
      default: return 'Resolve';
    }
  }

  async resolveIssue(issue: IssueDto, pos: PositionDto): Promise<void> {
    if (!this.entityId) return;
    const result = await this.annotationService.resolveIssue(this.projectName, issue.id, pos.id);
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Issue resolved', life: 3000 });
      await this.load();
      this.resolved.emit();
    } else {
      this._actionError.set(result.error ?? 'Failed to resolve issue.');
    }
  }
}
