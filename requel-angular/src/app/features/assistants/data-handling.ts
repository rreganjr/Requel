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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { ProjectAssistantsService } from '../../core/project-assistants.service';
import { ProjectDataHandlingDto } from '../../models/project-data-handling';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { SettingRowComponent } from '../../shared/setting-row';
import { SettingWrites } from './setting-writes';

const EXTERNAL = 'egress.external';

/** What each kind of masked text is called (#262); one the page doesn't know shows its id. */
const MASKED: Readonly<Record<string, { label: string; description?: string }>> = {
  credentials: { label: 'Credentials', description: 'API keys, access tokens, and passwords.' },
  email: { label: 'Email addresses' },
  phone: { label: 'Phone numbers' },
  ssn: { label: 'US Social Security numbers' },
  card: { label: 'Payment card numbers' },
};

/**
 * #638: the Data handling tab. Whether the project's text may go to a remote AI provider, apart from
 * which kinds of sensitive text are masked before any provider, local or remote, gets it (#262). The
 * server enforces both; each switch is saved on its own and put back if it is refused.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-data-handling',
  standalone: true,
  imports: [ErrorStateComponent, LoadingStateComponent, SettingRowComponent],
  template: `
    @switch (loadState()) {
      @case ('failed') {
        <app-error-state message="Couldn't load the data handling settings." testid="data-handling-load-error"
                         detail="What is set on the server still applies." (retry)="load()" />
      }
      @case ('loading') { <app-loading-state label="Loading the settings…" testid="data-handling-loading" [lines]="5" /> }
      @default {
        <section class="rq-panel" aria-labelledby="egress-title" data-testid="data-handling">
          <h2 id="egress-title" class="rq-heading">Where project text can go</h2>
          <app-setting-row inputId="dh-external" label="Allow external AI providers"
                           description="Permission for this project to send text to a remote AI provider."
                           [on]="external()" [disabled]="!canEdit()" [state]="writes.state(EXTERNAL)"
                           [error]="writes.error(EXTERNAL)" [testid]="'data-handling-toggle-' + EXTERNAL"
                           (toggled)="toggle(EXTERNAL, 'Allow external AI providers', $event)" />
          <p class="rule" data-testid="data-handling-rule">
            @if (external()) {
              Remote AI requests are allowed for {{ projectName() }}, except by a definition set to a local provider only.
            } @else {
              Remote AI requests are blocked for {{ projectName() }}. Local AI can still run if it is configured.
            }
          </p>
        </section>
        <section class="rq-panel" aria-labelledby="mask-title">
          <header>
            <h2 id="mask-title" class="rq-heading">Mask sensitive text</h2>
            <p>These categories are masked before project text goes to a local or external AI provider.</p>
          </header>
          <ul>
            @for (m of masked(); track m.key) {
              <li><app-setting-row [inputId]="'dh-' + m.id" [label]="m.label" [description]="m.description" [on]="m.on"
                                   [disabled]="!canEdit()" [state]="writes.state(m.key)" [error]="writes.error(m.key)"
                                   [testid]="'data-handling-toggle-' + m.key" (toggled)="toggle(m.key, m.label, $event)" /></li>
            }
          </ul>
        </section>
      }
    }
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: var(--rq-space-4); max-width: 62rem; }
    ul { list-style: none; margin: 0; padding: 0; }
    p { margin: 0; color: var(--p-text-secondary-color); }
    section > h2, header { padding: var(--rq-space-4); }
    header p { margin-top: var(--rq-space-1); }
    app-setting-row { border-top: 1px solid var(--rq-card-border); }
    .rule { padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); background: var(--rq-tint-bg); }
  `],
})
export class DataHandlingComponent implements OnInit {
  private readonly service = inject(ProjectAssistantsService);

  readonly projectName = input.required<string>();
  /** Project[Edit]. */
  readonly canEdit = input(false);

  readonly EXTERNAL = EXTERNAL;
  readonly settings = signal<ProjectDataHandlingDto | null>(null);
  readonly loadState = signal<'loading' | 'ready' | 'failed'>('loading');
  readonly writes = new SettingWrites();

  readonly external = computed(() => this.settings()?.externalProviderAllowed ?? false);
  readonly masked = computed(() => Object.entries(this.settings()?.redaction ?? {}).map(([id, on]) =>
    ({ id, key: `redaction.${id}`, on, label: MASKED[id]?.label ?? id, description: MASKED[id]?.description ?? null })));

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loadState.set('loading');
    try {
      const settings = await this.service.dataHandling(this.projectName());
      this.settings.set(settings);
      this.loadState.set(settings ? 'ready' : 'failed');
    } catch {
      this.loadState.set('failed');
    }
  }

  toggle(key: string, label: string, on: boolean): void {
    if (!this.canEdit()) return;
    void this.writes.write(key, on, value => this.show(key, value),
      () => this.service.setDataHandling(this.projectName(), key, on),
      `Couldn't switch "${label}" ${on ? 'on' : 'off'}. Try again.`);
  }

  private show(key: string, on: boolean): void {
    this.settings.update(settings => !settings ? settings
      : key === EXTERNAL ? { ...settings, externalProviderAllowed: on }
      : { ...settings, redaction: { ...settings.redaction, [key.replace(/^redaction\./, '')]: on } });
  }
}
