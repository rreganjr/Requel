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
import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { SelectModule } from '@openng/optimus-ui/select';
import { MessageModule } from '@openng/optimus-ui/message';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { PreferencesService } from '../../core/preferences.service';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { UserPreferencesDto, STALENESS_OPTIONS } from '../../models/preferences';
import { AccountPageComponent } from './account-page';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { integer } from '../../shared/form-errors';

/** The sidebar project limit the reset button restores, and the widget's own bounds. */
const PROJECT_LIMIT_DEFAULT = 10;
const PROJECT_LIMIT_MIN = 1;
const PROJECT_LIMIT_MAX = 100;
const STALENESS_DEFAULT = 'THREE_MONTHS';

/** My account's Preferences tab (#641), at /settings: what the project sidebar shows this user. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-settings',
  standalone: true,
  imports: [
    AccountPageComponent,
    ReactiveFormsModule,
    ButtonModule,
    InputNumberModule,
    SelectModule,
    MessageModule,
    SubmitErrorComponent,
    AppFieldComponent,
    AppFieldControlDirective,
  ],
  template: `
    <app-account-page tab="preferences">
      <div class="settings" data-testid="settings-page">
        <div role="status" aria-live="polite">
          @if (successMessage()) {
            <p-message severity="success" [text]="successMessage()" />
          }
        </div>
        <app-submit-error [message]="errorMessage()" testid="settings-error" />

        <form class="rq-panel" [formGroup]="form" (ngSubmit)="onSave()" aria-labelledby="sidebarTitle">
          <div class="rq-panel-head"><h2 id="sidebarTitle" class="rq-heading">Project sidebar</h2></div>
          <app-field
            label="Maximum projects"
            helper="Choose how many projects appear in the sidebar."
            controlId="settings-project-limit-input"
            [control]="form.controls.sidebarProjectLimit"
            [submitted]="submitted()"
          >
            <p-inputNumber
              appFieldControl
              inputId="settings-project-limit-input"
              data-testid="settings-project-limit"
              formControlName="sidebarProjectLimit"
              [min]="projectLimitMin"
              [max]="projectLimitMax"
              [showButtons]="true"
            />
          </app-field>

          <app-field
            label="Hide inactive projects after"
            helper="Based on the last activity in each project."
            controlId="settings-staleness-input"
            [control]="form.controls.sidebarProjectStaleness"
            [submitted]="submitted()"
            [divider]="false"
          >
            <p-select
              appFieldControl
              inputId="settings-staleness-input"
              data-testid="settings-staleness"
              formControlName="sidebarProjectStaleness"
              [options]="stalenessOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Select a time"
            />
          </app-field>

          <div class="rq-panel-foot">
            <p-button
              type="button"
              label="Restore defaults"
              icon="pi pi-refresh"
              severity="secondary"
              data-testid="settings-reset"
              [outlined]="true"
              (onClick)="onReset()"
              [disabled]="saving()"
            />
            <p-button
              type="submit"
              label="Save preferences"
              icon="pi pi-check"
              data-testid="settings-save"
              [loading]="saving()"
              [disabled]="form.invalid || form.pristine || saving()"
            />
          </div>
        </form>
      </div>
    </app-account-page>
  `,
  styles: [
    `
      .settings { display: flex; flex-direction: column; gap: var(--rq-space-4); max-width: var(--rq-account-max, 64rem); }
      .settings > :empty, [role='status']:empty { display: none; }
      /* Each preference is a row: what it does, then its control at the right edge. app-field puts the
         label above the control on a narrow window. */
      app-field { --rq-field-label-w: calc(100% - 14rem); padding-inline: var(--rq-space-6); }
      app-field + app-field { border-top: 1px solid var(--rq-card-border); }
      app-field ::ng-deep .app-field { align-items: center; border-bottom: 0; }
      app-field ::ng-deep .app-field-label { font-size: var(--rq-text-body-size); }
      /* Projected through app-field, so still this component's nodes to size. */
      p-inputnumber,
      p-select {
        width: 100%;
      }
      p-inputnumber ::ng-deep input { width: 100%; min-width: 0; }
      @media (max-width: 40rem) { app-field { padding-inline: var(--rq-space-4); } }
    `,
  ],
})
export class SettingsComponent implements OnInit, DirtyCheckable {
  readonly stalenessOptions = STALENESS_OPTIONS;
  readonly projectLimitMin = PROJECT_LIMIT_MIN;
  readonly projectLimitMax = PROJECT_LIMIT_MAX;

  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly successMessage = signal('');
  readonly errorMessage = signal('');

  /**
   * `min`/`max` mirror the `p-inputNumber` bounds so the form cannot hold a value the
   * widget would not produce, and `integer()` covers the typed case — Optimus UI's
   * decimal mode will accept a fractional entry that the preference has no meaning
   * for. These are UI bounds, not backend constraints: preferences are not validated
   * server-side, so they never waited on #171 the way the artifact name limit did.
   */
  readonly form = new FormGroup({
    sidebarProjectLimit: new FormControl<number | null>(PROJECT_LIMIT_DEFAULT, {
      validators: [
        Validators.required,
        Validators.min(PROJECT_LIMIT_MIN),
        Validators.max(PROJECT_LIMIT_MAX),
        integer(),
      ],
    }),
    sidebarProjectStaleness: new FormControl(STALENESS_DEFAULT, {
      validators: Validators.required,
      nonNullable: true,
    }),
  });

  constructor(private preferencesService: PreferencesService) {}

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  async ngOnInit(): Promise<void> {
    try {
      const prefs = await this.preferencesService.load();
      // patchValue notifies each control's value accessor directly, so p-select and
      // p-inputNumber pick the loaded values up without the ChangeDetectorRef.
      // detectChanges() the ngModel version needed — plain class properties gave
      // zone.js no reason to run a cycle before Optimus UI read them.
      this.form.patchValue(prefs);
      this.form.markAsPristine();
    } catch {
      this.errorMessage.set('Failed to load preferences.');
    }
  }

  /**
   * Restores the defaults and saves immediately, as before. Marked dirty explicitly
   * because `setValue` does not do it, and the save path treats a pristine form as
   * nothing to do.
   */
  async onReset(): Promise<void> {
    this.form.setValue({
      sidebarProjectLimit: PROJECT_LIMIT_DEFAULT,
      sidebarProjectStaleness: STALENESS_DEFAULT,
    });
    this.form.markAsDirty();
    await this.onSave();
  }

  async onSave(): Promise<void> {
    this.submitted.set(true);
    this.successMessage.set('');
    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    try {
      const value = this.form.getRawValue();
      const prefs: UserPreferencesDto = {
        // Non-null by validation: `required` blocks the invalid path above.
        sidebarProjectLimit: value.sidebarProjectLimit!,
        sidebarProjectStaleness: value.sidebarProjectStaleness,
      };
      const updated = await this.preferencesService.save(prefs);
      this.form.patchValue(updated);
      this.form.markAsPristine();
      this.submitted.set(false);
      this.successMessage.set('Preferences saved.');
    } catch {
      this.errorMessage.set('Failed to save preferences.');
    } finally {
      this.saving.set(false);
    }
  }
}
