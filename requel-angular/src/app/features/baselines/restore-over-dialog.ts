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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { BaselineService } from '../../core/baseline.service';
import { ProjectService } from '../../core/project.service';
import { refusalMessage } from '../../core/command.service';
import { AccessChangeDto, BaselineAccessPreviewDto, BaselineDto, RESTORE_PARTS, RestoreBaselineResultDto, RestorePart } from '../../models/baseline';

/** Beyond this many, a person's permissions are counted rather than listed. */
const LISTED_PERMISSIONS = 6;

/**
 * #610: confirms restoring a baseline over its project. The requirements content always goes back;
 * each of the five settings only when its box is checked, and all start unchecked. Checking
 * "Stakeholders and project access" lists whose access changes, and it can't be confirmed until
 * that list has loaded. The host renders it only while it is open.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-restore-over-dialog',
  standalone: true,
  imports: [ButtonModule, CheckboxModule, DialogModule, DatePipe, FormsModule, SubmitErrorComponent],
  // The dialog's own handling of Escape can't be turned off while it is open, so a restore would be hidden (#635).
  host: { '(document:keydown.escape)': 'cancel()' },
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancel()" [modal]="true" [focusOnShow]="true"
              [closable]="!working()" [closeOnEscape]="false" header="Restore over this project"
              closeAriaLabel="Close" [style]="{ width: '36rem' }" [breakpoints]="{ '640px': '95vw' }">
      <form (ngSubmit)="submit()" data-testid="restore-over-dialog">
        <p>The requirements in <strong>{{ projectName() }}</strong> go back to
          @if (baseline().name) { <strong>{{ baseline().name }}</strong>, taken }
          @else { the baseline taken }
          {{ baseline().createdAt | date:'medium' }}. Anything added since then is removed.</p>
        @if (baseline().importedAt; as imported) {
          <p data-testid="restore-over-imported">This baseline was imported from a file on
            {{ imported | date:'mediumDate' }}, not taken on this server.</p>
        }
        <p>A baseline of the project as it is now is taken first, so you can undo this. Open document
          import reviews are discarded.</p>

        <fieldset>
          <legend>Replace these settings too</legend>
          <p class="hint">The project keeps its current settings for any you leave unchecked.</p>
          @for (option of parts; track option.part) {
            <div class="option">
              <p-checkbox [binary]="true" [inputId]="'restore-' + option.part" [name]="option.part"
                          [ngModel]="chosen().has(option.part)" (ngModelChange)="choose(option.part, $event)"
                          [disabled]="working()" [attr.data-testid]="'restore-' + option.part" />
              <label [for]="'restore-' + option.part">{{ option.label }}</label>
            </div>
            @if (option.part === 'AI_DEFINITIONS' && baseline().importedAt && chosen().has('AI_DEFINITIONS')) {
              <p class="hint note" data-testid="restore-ai-imported">They come from an imported file, so each starts
                switched off. Read them before you switch them on. Undoing the restore brings back your own, but leaves
                them switched off too.</p>
            }
            @if (option.part === 'STAKEHOLDERS' && chosen().has('STAKEHOLDERS')) {
              <div class="access" role="status" data-testid="restore-access">
                @if (access(); as a) {
                  @if (a.changes.length) {
                    <ul aria-label="Access changes">
                      @for (c of a.changes; track c.username) {
                        <li data-testid="restore-access-change"><strong>{{ c.name }}</strong> {{ describe(c) }}</li>
                      }
                    </ul>
                  } @else {
                    <p>Nobody's access changes.</p>
                  }
                  @if (a.missingAccounts.length) {
                    <p data-testid="restore-access-missing">No longer have an account, so they're left out:
                      {{ a.missingAccounts.join(', ') }}.</p>
                  }
                  @if (a.ownAccessKept) {
                    <p data-testid="restore-access-own">Your own access stays as it is.</p>
                  }
                } @else if (accessError()) {
                  <app-submit-error [message]="accessError()" [retryable]="true" (retry)="loadAccess()"
                                    testid="restore-access-error" />
                } @else {
                  <p>Checking whose access changes…</p>
                }
              </div>
            }
          }
        </fieldset>

        <app-submit-error [message]="error()" testid="restore-over-error" />
        <div class="dialog-actions">
          <p-button label="Cancel" [text]="true" type="button" [disabled]="working()" (onClick)="cancel()" />
          <p-button label="Restore" type="submit" severity="danger" [loading]="working()"
                    [disabled]="!ready()" data-testid="restore-over-submit" />
        </div>
      </form>
    </p-dialog>
  `,
  styles: [`
    p { margin: 0 0 var(--rq-space-3); }
    fieldset { border: 0; margin: 0 0 var(--rq-space-3); padding: 0; min-width: 0; }
    legend { font-weight: 600; padding: 0; margin-bottom: var(--rq-space-1); }
    .hint { color: var(--p-text-secondary-color); }
    .note { margin: 0 0 var(--rq-space-3) var(--rq-space-6); }
    .option { display: flex; align-items: center; gap: var(--rq-space-2); margin-bottom: var(--rq-space-2); }
    .access {
      margin: 0 0 var(--rq-space-3) var(--rq-space-6); padding-left: var(--rq-space-3);
      border-left: 2px solid var(--p-content-border-color); max-height: 14rem; overflow-y: auto;
    }
    .access ul { margin: 0 0 var(--rq-space-2); padding-left: var(--rq-space-4); }
    .access li { overflow-wrap: anywhere; }
    .access p { margin-bottom: var(--rq-space-2); }
    .dialog-actions { display: flex; justify-content: flex-end; gap: var(--rq-space-2); }
  `],
})
export class RestoreOverDialogComponent implements OnInit {
  private readonly service = inject(BaselineService);
  private readonly projects = inject(ProjectService);

  readonly projectName = input.required<string>();
  readonly baseline = input.required<BaselineDto>();
  readonly restored = output<RestoreBaselineResultDto>();
  readonly cancelled = output<void>();

  readonly parts = RESTORE_PARTS;
  readonly chosen = signal<ReadonlySet<RestorePart>>(new Set());
  readonly access = signal<BaselineAccessPreviewDto | null>(null);
  readonly accessError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly working = signal(false);
  /** The project version when the dialog opened; the server refuses if it has changed since. */
  private readonly version = signal<number | null>(null);

  readonly ready = computed(() => this.version() !== null && !this.working()
    && (!this.chosen().has('STAKEHOLDERS') || this.access() !== null));

  async ngOnInit(): Promise<void> {
    try {
      this.version.set((await this.projects.getProject(this.projectName())).version);
    } catch {
      this.error.set('The project could not be read. Close this and try again.');
    }
  }

  choose(part: RestorePart, on: boolean): void {
    const next = new Set(this.chosen());
    if (on) next.add(part); else next.delete(part);
    this.chosen.set(next);
    if (part === 'STAKEHOLDERS' && on) void this.loadAccess();
  }

  async loadAccess(): Promise<void> {
    this.access.set(null);
    this.accessError.set(null);
    try {
      this.access.set(await this.service.accessChanges(this.projectName(), this.baseline().id));
    } catch {
      this.accessError.set('Could not check whose access changes.');
    }
  }

  describe(c: AccessChangeDto): string {
    const list = (permissions: string[]): string => permissions.length > LISTED_PERMISSIONS
      ? `${permissions.length} permissions` : permissions.join(', ');
    if (c.change === 'REMOVED') return 'loses access';
    if (c.change === 'ADDED') {
      return c.permissionsAdded.length ? `gains access, with ${list(c.permissionsAdded)}` : 'gains access, to read only';
    }
    return [c.permissionsAdded.length ? `gains ${list(c.permissionsAdded)}` : '',
      c.permissionsRemoved.length ? `loses ${list(c.permissionsRemoved)}` : ''].filter(Boolean).join('; ');
  }

  cancel(): void {
    if (!this.working()) this.cancelled.emit();
  }

  async submit(): Promise<void> {
    const version = this.version();
    if (!this.ready() || version === null) return;
    this.working.set(true);
    this.error.set(null);
    try {
      const result = await this.service.restoreOver(this.projectName(), this.baseline().id, version,
        this.parts.map(p => p.part).filter(p => this.chosen().has(p)));
      if (result.success && result.entity) {
        this.projects.notifyTreeChanged();
        this.restored.emit(result.entity);
      } else {
        this.error.set(refusalMessage(result, 'The restore failed. The project has not changed.'));
      }
    } finally {
      this.working.set(false);
    }
  }
}
