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
import { Component, ChangeDetectionStrategy, ElementRef, signal, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { RadioButtonModule } from '@openng/optimus-ui/radiobutton';
import { ListPageComponent } from '../../shared/list-page';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppTagComponent } from '../../shared/app-tag';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { notBlank } from '../../shared/form-errors';
import { MaintenanceService } from '../../core/maintenance.service';
import { RepairProjectStakeholdersResult } from '../../models/maintenance';

/**
 * Admin surface for estate-wide maintenance tasks. Reached at /maintenance behind the
 * adminGuard; every command it dispatches is additionally gated server-side by
 * SystemAdminUserRole, which is the real enforcement - the guard only keeps the page out
 * of the nav.
 *
 * One task today (issue #256). It lives on its own page rather than bolted onto Users or
 * Global Tags because it is an action with no entity to browse, and #302's follow-up
 * repairs will want the same home.
 *
 * #641: the scope is chosen, not implied. To the command, no project name means every project, so only
 * {@link repairAll}, from the confirmation, leaves it out; a blank name in One project is an error here.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-maintenance',
  standalone: true,
  imports: [ListPageComponent, ReactiveFormsModule, ButtonModule, DialogModule, InputText, RadioButtonModule, AppFieldComponent,
            AppFieldControlDirective, AppTagComponent, SubmitErrorComponent],
  template: `
    <app-list-page title="Maintenance" layout="open" [showSearch]="false" data-testid="maintenance"
                   description="Run repairs for this Requel installation.">
      <div class="tasks">
      <form class="rq-panel" aria-labelledby="repairTitle" data-testid="repair-stakeholders-task" [formGroup]="repairForm"
            (ngSubmit)="runRepair()">
        <div class="rq-panel-head">
          <h2 id="repairTitle" class="rq-heading">Repair project stakeholders</h2>
          <p>Restore the project creator's stakeholder entry and any missing permissions so they can manage their project.
            It is safe to run again.</p>
        </div>
        <div class="rq-panel-body">
          <app-submit-error [message]="errorMessage()" testid="maintenance-error" />
          <fieldset class="rq-fieldset">
            <legend class="scope-title">Project scope</legend>
            <div class="scopes">
              <span class="scope">
                <p-radiobutton formControlName="scope" value="one" inputId="repair-one" data-testid="repair-scope-one" />
                <label for="repair-one">One project</label>
              </span>
              <span class="scope">
                <p-radiobutton formControlName="scope" value="all" inputId="repair-all" data-testid="repair-scope-all" />
                <label for="repair-all">All projects</label>
              </span>
            </div>
          </fieldset>
          @if (repairForm.controls.scope.value === 'one') {
            <app-field label="Project name" controlId="repair-project-name" [control]="repairForm.controls.projectName" [stacked]="true"
                       [divider]="false" [submitted]="submitted()" [errorMessages]="nameErrors">
              <input pInputText appFieldControl id="repair-project-name" formControlName="projectName" class="name-input"
                     autocomplete="off" data-testid="repair-project-name" />
            </app-field>
          } @else {
            <p class="all" data-testid="repair-all-note">Requel will scan every project. You confirm it before it starts.</p>
          }
        </div>
        <div class="rq-panel-foot">
          <p-button type="submit" [label]="repairForm.controls.scope.value === 'one' ? 'Run repair' : 'Review repair'" icon="pi pi-wrench"
                    data-testid="repair-run" [disabled]="running()" [loading]="running()" />
        </div>
      </form>

      <div role="status">
        @if (result(); as r) {
          <section class="rq-panel" aria-labelledby="resultTitle" data-testid="repair-result">
            <div class="rq-panel-head result-head">
              <div>
                <h2 id="resultTitle" class="rq-heading">Repair result</h2>
                <p data-testid="repair-result-scope">{{ r.scope }}</p>
              </div>
              <app-tag tone="success" label="Complete" />
            </div>
            <dl class="rq-panel-body result">
              <div><dt>Projects scanned</dt><dd data-testid="repair-scanned">{{ r.counts.projectsScanned }}</dd></div>
              <div><dt>Stakeholders created</dt><dd data-testid="repair-created">{{ r.counts.stakeholdersCreated }}</dd></div>
              <div><dt>Permissions granted</dt><dd data-testid="repair-granted">{{ r.counts.permissionsGranted }}</dd></div>
              <div><dt>Projects skipped</dt><dd data-testid="repair-skipped">{{ r.counts.projectsSkipped }}</dd></div>
            </dl>
          </section>
        }
      </div>
      </div>
    </app-list-page>

    <p-dialog [visible]="confirming()" (visibleChange)="!$event && cancelAll()" [modal]="true" [focusOnShow]="true" [draggable]="false"
              header="Repair all projects?" closeAriaLabel="Close" [style]="{ width: '40rem' }" [breakpoints]="{ '700px': '95vw' }">
      <p class="confirm" data-testid="repair-confirm">Requel will scan every project and add missing stakeholder entries and
        permissions for project creators.</p>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" data-testid="repair-cancel" (onClick)="cancelAll()" />
        <p-button label="Repair all projects" icon="pi pi-wrench" data-testid="repair-all-confirm" (onClick)="repairAll()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .tasks { display: flex; flex-direction: column; gap: var(--rq-space-4); max-width: 72rem; }
    [role='status']:empty { display: none; }
    app-submit-error:has(*) { margin-bottom: var(--rq-space-4); }
    legend.scope-title { font-weight: var(--rq-font-weight-semibold); }
    .scopes { display: flex; flex-wrap: wrap; gap: var(--rq-space-2) var(--rq-space-6); margin-bottom: var(--rq-space-3); }
    .scope { display: inline-flex; align-items: center; gap: var(--rq-space-2); min-height: var(--rq-target-min); }
    .name-input { width: 100%; max-width: 32rem; }
    .all { margin: 0; color: var(--p-text-secondary-color); }
    .result-head { display: flex; align-items: center; justify-content: space-between; gap: var(--rq-space-4); overflow-wrap: anywhere; }
    .result { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--rq-space-4); margin: 0; }
    .result dt { color: var(--p-text-secondary-color); }
    .result dd { margin: var(--rq-space-1) 0 0; font-size: 1.75rem; font-weight: var(--rq-font-weight-bold); line-height: 1.2;
      font-variant-numeric: tabular-nums; }
    .confirm { margin: 0; color: var(--p-text-secondary-color); }
  `]
})
export class MaintenanceComponent {
  private readonly maintenanceService = inject(MaintenanceService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly running = signal(false);
  readonly submitted = signal(false);
  /** The confirmation for every project is open. */
  readonly confirming = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly result = signal<{ scope: string; counts: RepairProjectStakeholdersResult } | null>(null);
  protected readonly nameErrors = { required: 'Enter the name of the project to repair.' };

  readonly repairForm = new FormGroup({
    scope: new FormControl<'one' | 'all'>('one', { nonNullable: true }),
    projectName: new FormControl('', { nonNullable: true, validators: notBlank() }),
  });

  /** Repairs the project named, or asks before every one. */
  runRepair(): void {
    if (this.running()) return;
    if (this.repairForm.controls.scope.value === 'all') {
      this.confirming.set(true);
      return;
    }
    this.submitted.set(true);
    const name = this.repairForm.controls.projectName.value.trim();
    if (!name) {
      this.focusLater('#repair-project-name');
      return;
    }
    void this.repair(name);
  }

  cancelAll(): void {
    this.confirming.set(false);
    this.focusLater('[data-testid="repair-run"] button');
  }

  /** The one way to every project: agreed to in the confirmation. */
  repairAll(): void {
    if (!this.confirming() || this.running()) return;
    this.confirming.set(false);
    void this.repair(null);
  }

  private async repair(projectName: string | null): Promise<void> {
    this.running.set(true);
    this.errorMessage.set(null);
    this.result.set(null);
    try {
      const outcome = await this.maintenanceService.repairProjectStakeholders(projectName);
      if (outcome.success && outcome.entity) {
        this.result.set({ scope: projectName ?? 'All projects', counts: outcome.entity });
        this.submitted.set(false);
      } else {
        this.errorMessage.set(outcome.error ?? 'Repair failed.');
      }
    } catch {
      // CommandService maps HTTP failures into a failed CommandResult rather than throwing,
      // so this is the belt-and-braces path. Without it a throw leaves the button un-spinning
      // with nothing on screen to say why, and an unhandled rejection behind it.
      this.errorMessage.set('Repair failed.');
    } finally {
      this.running.set(false);
      // The button was disabled while it ran, which took the focus off it.
      this.focusLater('[data-testid="repair-run"] button', true);
    }
  }

  private focusLater(selector: string, onlyIfLost = false): void {
    setTimeout(() => {
      const element = this.host.nativeElement;
      if (onlyIfLost && element.ownerDocument.activeElement !== element.ownerDocument.body) return;
      element.querySelector<HTMLElement>(selector)?.focus();
    });
  }
}
