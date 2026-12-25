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
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { refusalMessage } from '../../core/command.service';
import { ProjectAssistantsService } from '../../core/project-assistants.service';
import { ProjectAssistantDto } from '../../models/project-assistant';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AppTagComponent } from '../../shared/app-tag';

/**
 * #638: which checks to re-run on the project, this once. It starts with the ones the project has on;
 * any other can be added, and the project's own settings, shown beside them, stay as they are. The host
 * renders it only while it is open. A refused request leaves the choice as it was, to try again.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-rerun-checks-dialog',
  standalone: true,
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, SubmitErrorComponent, AppTagComponent],
  // The dialog's own handling of Escape can't be turned off while it is open, so a request would be hidden (#635).
  host: { '(document:keydown.escape)': 'cancel()' },
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancel()" [modal]="true" [focusOnShow]="true" [draggable]="false"
              [closable]="!working()" [closeOnEscape]="false" header="Re-run checks" closeAriaLabel="Close"
              [style]="{ width: '36rem' }" [breakpoints]="{ '640px': '95vw' }">
      <form (ngSubmit)="submit()" data-testid="rerun-dialog">
        <p id="rerun-hint">Choose which checks to run across eligible items in {{ projectName() }}. These choices apply to this
          run only.</p>
        <app-submit-error [message]="error()" testid="rerun-error" />
        <table class="rq-panel" aria-describedby="rerun-hint">
          <thead><tr><th scope="col">Run this time</th><th scope="col" class="default">Project default</th></tr></thead>
          <tbody>
            @for (c of checks(); track c.assistantId) {
              <tr [class.chosen]="chosen().has(c.assistantId)">
                <td>
                  <span class="choice">
                    <p-checkbox [binary]="true" [inputId]="'rerun-' + c.assistantId" [name]="c.assistantId"
                                [ngModel]="chosen().has(c.assistantId)" (ngModelChange)="choose(c.assistantId, $event)"
                                [disabled]="working()" [attr.data-testid]="'rerun-' + c.assistantId" />
                    <label [for]="'rerun-' + c.assistantId">{{ c.displayName }}</label>
                  </span>
                </td>
                <td class="default"><app-tag [tone]="c.enabled ? 'success' : 'neutral'" [label]="c.enabled ? 'On' : 'Off'"
                                             [attr.data-testid]="'rerun-default-' + c.assistantId" /></td>
              </tr>
            }
          </tbody>
        </table>
        <div class="below">
          <p>Findings appear in Open Issues as items finish.</p>
          <button type="button" class="rq-action-link" [disabled]="working()" (click)="reset()" data-testid="rerun-reset">
            Reset to defaults</button>
        </div>
        <div class="dialog-actions">
          <p-button label="Cancel" type="button" severity="secondary" [outlined]="true" [disabled]="working()"
                    (onClick)="cancel()" data-testid="rerun-cancel" />
          <p-button [label]="submitLabel()" icon="pi pi-refresh" type="submit" [loading]="working()"
                    [disabled]="!chosen().size" data-testid="rerun-submit" />
        </div>
      </form>
    </p-dialog>
  `,
  styles: [`
    p { margin: 0; color: var(--p-text-secondary-color); }
    #rerun-hint { margin-bottom: var(--rq-space-4); }
    app-submit-error:has(*) { margin-bottom: var(--rq-space-3); }
    table { width: 100%; border-collapse: separate; border-spacing: 0; }
    th { padding: var(--rq-space-2) var(--rq-space-4); background: var(--rq-tint-bg); text-align: left;
      font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    td { padding: var(--rq-space-2) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .default { width: 1%; white-space: nowrap; text-align: right; }
    .chosen > td { background: var(--rq-tint-bg); }
    .choice { display: flex; align-items: center; gap: var(--rq-space-2); min-height: 1.75rem; }
    .choice label { flex: 1; font-weight: var(--rq-font-weight-semibold); }
    .below { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 var(--rq-space-4);
      margin: var(--rq-space-2) 0 var(--rq-space-4); }
    .dialog-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--rq-space-2); }
  `],
})
export class RerunChecksDialogComponent implements OnInit {
  private readonly service = inject(ProjectAssistantsService);

  readonly projectName = input.required<string>();
  /** The checks a run can have, with the project's setting for each. */
  readonly checks = input.required<ProjectAssistantDto[]>();
  /** How many checks were started. */
  readonly started = output<number>();
  readonly cancelled = output<void>();

  readonly chosen = signal<ReadonlySet<string>>(new Set());
  readonly working = signal(false);
  readonly error = signal<string | null>(null);

  readonly submitLabel = computed(() => {
    const count = this.chosen().size;
    return count === 0 ? 'Run checks' : count === 1 ? 'Run 1 check' : `Run ${count} checks`;
  });

  ngOnInit(): void {
    this.reset();
  }

  /** The checks the project has on. */
  reset(): void {
    this.chosen.set(new Set(this.checks().filter(c => c.enabled).map(c => c.assistantId)));
  }

  choose(assistantId: string, on: boolean): void {
    this.chosen.update(chosen => {
      const next = new Set(chosen);
      if (on) next.add(assistantId); else next.delete(assistantId);
      return next;
    });
  }

  cancel(): void {
    if (!this.working()) this.cancelled.emit();
  }

  async submit(): Promise<void> {
    if (this.working() || !this.chosen().size) return;
    const ids = this.checks().map(c => c.assistantId).filter(id => this.chosen().has(id));
    this.working.set(true);
    this.error.set(null);
    try {
      const result = await this.service.analyzeProject(this.projectName(), ids);
      if (result.success) {
        this.started.emit(ids.length);
      } else {
        this.error.set(refusalMessage(result, "Couldn't start the checks. Try again."));
      }
    } catch {
      this.error.set("Couldn't start the checks. Try again.");
    } finally {
      this.working.set(false);
    }
  }
}
