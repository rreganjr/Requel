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
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal,
  viewChild,
} from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { GeneratedReport, ReportService, runFailure } from '../../core/report.service';
import { ReportGeneratorDto, fileKind, reportIcon, reportParameters } from '../../models/report';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { returnFocus } from '../../shared/return-focus';

/**
 * #636: the drawer a report with parameters runs in, from the Reports list and from the template's editor. It
 * asks for the values, generates the saved template with them, and then offers the file, which it keeps until it
 * is closed: Download file saves the same bytes without another run. A run that fails leaves what was typed.
 *
 * The host shows it while a report is being configured, as a new instance each time. The answer to a run that
 * was still going when it closed is ignored, and the focus goes back to what opened it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-report-run-drawer',
  standalone: true,
  imports: [ButtonModule, DialogModule, InputText, AppFieldComponent, AppFieldControlDirective, SubmitErrorComponent],
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && closed.emit()" [focusOnShow]="false" (onShow)="shown()" [modal]="true" [draggable]="false" [resizable]="false"
              position="right" closeAriaLabel="Close" [header]="generated() ? 'Report ready' : 'Configure run'"
              [style]="{ width: 'min(28.5rem, 100vw)', height: '100dvh', 'max-height': '100dvh', margin: 0, 'border-radius': 0 }"
              [contentStyle]="{ padding: 0 }">
      <!-- The test ids are inside: the dialog renders its panel elsewhere, not in its host. -->
      <div #drawer class="drawer" data-testid="report-run-drawer">
        <div class="about">
          <span class="rq-icon-tile" aria-hidden="true"><i [class]="icon()"></i></span>
          <div class="about-text">
            <p class="rq-subheading" data-testid="report-run-name">{{ report().name }}</p>
            <p class="quiet">{{ projectName() }}</p>
          </div>
        </div>
        @if (generated(); as file) {
          <div class="body">
            <div class="ready" role="status">
              <i class="pi pi-check-circle" aria-hidden="true"></i>
              <div class="about-text">
                <p class="rq-subheading" data-testid="report-run-file">{{ file.fileName }}</p>
                <p>{{ kindOf(file.fileName) }}</p>
              </div>
            </div>
            <dl data-testid="report-run-sent">
              @for (p of parameters(); track p.name) {
                <div><dt>{{ p.label }}</dt><dd [class.quiet]="!sent()[p.name]">{{ sent()[p.name] || p.blank }}</dd></div>
              }
            </dl>
          </div>
          <div class="foot">
            <p-button label="Edit parameters" severity="secondary" [outlined]="true" data-testid="report-run-edit" (onClick)="edit()" />
            <p-button #downloadButton label="Download file" icon="pi pi-download" data-testid="report-run-download" (onClick)="download(file)" />
          </div>
        } @else {
          <form (submit)="$event.preventDefault(); generate()">
            <div class="body">
              @if (unsaved()) {
                <p class="rq-strip" data-testid="report-run-saved-note">This runs the saved template, without your unsaved changes.</p>
              }
              <app-submit-error heading="Report generation failed" [message]="error()" testid="report-run-error" />
              @for (p of parameters(); track p.name; let i = $index) {
                <app-field [label]="p.label" [controlId]="'report-param-' + i" [stacked]="true" [optional]="true" [helper]="p.hint"
                           [helperBelow]="true" [divider]="false">
                  <input #param pInputText appFieldControl type="text" [id]="'report-param-' + i" [value]="values()[p.name] ?? ''"
                         (input)="set(p.name, $any($event.target).value)" [readOnly]="generating()" maxlength="200" autocomplete="off"
                         [attr.data-testid]="'report-run-param-' + p.name" />
                </app-field>
              }
            </div>
            <div class="foot">
              <p-button type="button" label="Cancel" severity="secondary" [outlined]="true" data-testid="report-run-cancel"
                        (onClick)="closed.emit()" />
              <p-button #submitButton type="submit" [label]="error() ? 'Try again' : 'Generate report'" [icon]="error() ? 'pi pi-refresh' : 'pi pi-play'"
                        [loading]="generating()" data-testid="report-run-submit" />
            </div>
          </form>
        }
      </div>
    </p-dialog>
  `,
  styles: [`
    p, dl, dd { margin: 0; }
    .about { display: flex; align-items: center; gap: var(--rq-space-3); padding: 0 var(--rq-space-6) var(--rq-space-4);
      border-bottom: 1px solid var(--rq-card-border); }
    .about-text { min-width: 0; overflow-wrap: anywhere; }
    .quiet { color: var(--p-text-secondary-color); }
    .body { display: flex; flex-direction: column; gap: var(--rq-space-4); padding: var(--rq-space-6); }
    .body app-submit-error:empty { display: none; }
    input { width: 100%; }
    .foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--rq-space-2); padding: var(--rq-space-4) var(--rq-space-6);
      border-top: 1px solid var(--rq-card-border); background: var(--rq-canvas-bg); }
    .ready { display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-4); border-radius: var(--rq-radius-lg);
      background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg); }
    .ready .rq-subheading { color: inherit; }
    .ready > .pi { font-size: 1.5rem; }
    dl > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--rq-space-1) var(--rq-space-4);
      padding: var(--rq-space-3) 0; border-bottom: 1px solid var(--rq-card-border); }
    dl > div:first-child { border-top: 1px solid var(--rq-card-border); }
    dt { color: var(--p-text-secondary-color); }
    dd { min-width: 0; overflow-wrap: anywhere; font-weight: var(--rq-font-weight-semibold); }
    dd.quiet { font-weight: var(--rq-font-weight-normal); }
  `],
})
export class ReportRunDrawerComponent {
  private readonly service = inject(ReportService);
  private readonly injector = inject(Injector);

  readonly projectName = input.required<string>();
  /** The saved template, with the parameters it declares. */
  readonly report = input.required<ReportGeneratorDto>();
  /** The editor it was opened from has changes the run won't have. */
  readonly unsaved = input(false);
  readonly closed = output<void>();

  protected readonly kindOf = fileKind;
  readonly icon = computed(() => reportIcon(this.report()));
  readonly parameters = computed(() => reportParameters(this.report()));
  /** What is typed, kept through a run and Edit parameters. */
  readonly values = signal<Record<string, string>>({});
  /** What the last run was given. */
  readonly sent = signal<Record<string, string>>({});
  readonly generating = signal(false);
  readonly error = signal<string | null>(null);
  readonly generated = signal<GeneratedReport | null>(null);
  private open = true;
  private readonly drawer = viewChild<ElementRef<HTMLElement>>('drawer');
  private readonly firstInput = viewChild<ElementRef<HTMLElement>>('param');
  private readonly submitButton = viewChild('submitButton', { read: ElementRef<HTMLElement> });
  private readonly downloadButton = viewChild('downloadButton', { read: ElementRef<HTMLElement> });

  constructor() {
    const opener = document.activeElement as HTMLElement | null;
    inject(DestroyRef).onDestroy(() => {
      this.open = false;
      // After the dialog has gone, which takes the focus with it.
      setTimeout(() => { if (opener?.isConnected) opener.focus(); });
    });
  }

  /**
   * It has come in: the focus goes to the first field, unless it is in here already. The dialog would take it to
   * its first control whatever was done meanwhile, as when a run was quicker than the way in.
   */
  shown(): void {
    if (!this.drawer()?.nativeElement.contains(document.activeElement)) {
      (this.generated() ? this.downloadButton()?.nativeElement.querySelector('button') : this.firstInput()?.nativeElement)?.focus();
    }
  }

  set(name: string, value: string): void {
    this.values.update(values => ({ ...values, [name]: value }));
  }

  async generate(): Promise<void> {
    if (this.generating()) return;
    const sent = Object.fromEntries(Object.entries(this.values()).map(([name, value]) => [name, value.trim()]));
    this.generating.set(true);
    this.error.set(null);
    try {
      const report = await this.service.generate(this.projectName(), this.report(), sent);
      if (!this.open) return;
      this.sent.set(sent);
      this.generated.set(report);
      this.focus(() => this.downloadButton()?.nativeElement.querySelector('button'));
    } catch (error) {
      if (!this.open) return;
      this.error.set(runFailure(error, this.report().name));
      // The button had it, and was disabled while the report ran.
      returnFocus(() => this.submitButton()?.nativeElement.querySelector('button'), this.injector);
    } finally {
      this.generating.set(false);
    }
  }

  download(report: GeneratedReport): void {
    this.service.save(report);
  }

  /** Back to the values, for another run; the file goes. */
  edit(): void {
    this.generated.set(null);
    this.focus(() => this.firstInput()?.nativeElement);
  }

  /** What had the focus is gone with the part of the drawer it was in. */
  private focus(target: () => HTMLElement | null | undefined): void {
    afterNextRender(() => target()?.focus(), { injector: this.injector });
  }
}
