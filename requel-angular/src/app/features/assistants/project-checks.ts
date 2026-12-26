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
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProjectAssistantsService } from '../../core/project-assistants.service';
import { ProjectAssistantDto } from '../../models/project-assistant';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { SettingRowComponent } from '../../shared/setting-row';
import { RerunChecksDialogComponent } from './rerun-checks-dialog';
import { SettingWrites } from './setting-writes';

/** The server's group names (SwitchableAssistantCatalog). */
const POLICIES = 'Policies';
const CONSISTENCY = 'Consistency review';

/** The assistants that run only when asked, in one panel by where they are run from. */
interface OnDemandGroup {
  key: string;
  title: string;
  hint: string;
  assistants: ProjectAssistantDto[];
}

/**
 * #638: the Project checks tab. The checks that run by themselves, each with what it does and its
 * switch for the project; then the AI reviews, policies and consistency reviews, which run only when asked,
 * grouped by where that is.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-checks',
  standalone: true,
  imports: [RouterLink, ErrorStateComponent, LoadingStateComponent, SettingRowComponent, RerunChecksDialogComponent],
  template: `
    <p class="outcome" role="status" [class.shown]="started()" data-testid="assistants-status">{{ started() }}</p>
    @switch (loadState()) {
      @case ('failed') {
        <app-error-state message="Couldn't load the project's checks." testid="assistants-load-error" (retry)="load()" />
      }
      @case ('loading') { <app-loading-state label="Loading the checks…" testid="assistants-loading" [lines]="6" /> }
      @default {
        <div class="layout">
          <div class="groups">
            <section class="rq-panel" aria-labelledby="automatic-title" data-testid="automatic-checks">
              <header>
                <h2 id="automatic-title" class="rq-heading">Automatic checks</h2>
                <p>Run after edits and when you re-run checks for the project.</p>
              </header>
              @if (automatic().length) {
                <ul>
                  @for (a of automatic(); track a.assistantId) {
                    <li><app-setting-row [inputId]="'assistant-' + a.assistantId" [label]="a.displayName"
                                         [description]="a.description" [on]="a.enabled" [disabled]="!canEdit()"
                                         [state]="writes.state(a.assistantId)" [error]="writes.error(a.assistantId)"
                                         [testid]="'assistant-toggle-' + a.assistantId" (toggled)="toggle(a, $event)" /></li>
                  }
                </ul>
              } @else {
                <p class="none" data-testid="automatic-none">No automatic checks are available on this server.</p>
              }
            </section>

            @for (g of onDemand(); track g.key) {
              <section class="rq-panel" [attr.data-testid]="'on-demand-' + g.key">
                <h2 class="disclosure">
                  <button type="button" [attr.aria-expanded]="open().has(g.key)" [attr.aria-controls]="'on-demand-' + g.key"
                          (click)="toggleOpen(g.key)" [attr.data-testid]="'on-demand-' + g.key + '-open'">
                    <span><span class="rq-subheading">{{ g.title }}</span> <span class="hint">{{ g.hint }}</span></span>
                    <i class="pi" [class.pi-chevron-down]="!open().has(g.key)" [class.pi-chevron-up]="open().has(g.key)"
                       aria-hidden="true"></i>
                  </button>
                </h2>
                <div [id]="'on-demand-' + g.key" [hidden]="!open().has(g.key)">
                  @if (g.assistants.length) {
                    <ul>
                      @for (a of g.assistants; track a.assistantId) {
                        <li><app-setting-row [inputId]="'assistant-' + a.assistantId" [label]="a.displayName"
                                             [description]="a.description ?? a.group" [on]="a.enabled" [disabled]="!canEdit()"
                                             [state]="writes.state(a.assistantId)" [error]="writes.error(a.assistantId)"
                                             [testid]="'assistant-toggle-' + a.assistantId" (toggled)="toggle(a, $event)" /></li>
                      }
                    </ul>
                  } @else {
                    <p class="none">None are set up. AI may be off on this server.</p>
                  }
                </div>
              </section>
            }
            <p class="note">Turning off a check leaves its existing issues in place.</p>
          </div>

          <aside class="rq-panel issues" aria-labelledby="checks-issues-title">
            <h2 id="checks-issues-title" class="rq-heading">Open issues</h2>
            <p>Findings appear in Open Issues as items finish.</p>
            <a class="p-button p-button-outlined p-button-secondary" [routerLink]="['/projects', projectName(), 'open-issues']"
               data-testid="assistants-open-issues">View open issues <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
          </aside>
        </div>
      }
    }
    @if (rerunning()) {
      <app-rerun-checks-dialog [projectName]="projectName()" [checks]="automatic()" (started)="onStarted($event)"
                               (cancelled)="closeRerun()" />
    }
  `,
  styles: [`
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; }
    p { margin: 0; }
    .layout { display: grid; grid-template-columns: minmax(0, 18fr) minmax(16rem, 7fr); gap: var(--rq-space-4); align-items: start; }
    .groups { display: flex; flex-direction: column; gap: var(--rq-space-4); min-width: 0; }
    header { padding: var(--rq-space-4); }
    header p, .issues p, .note, .none, .hint { color: var(--p-text-secondary-color); }
    header p { margin-top: var(--rq-space-1); }
    li, .none { border-top: 1px solid var(--rq-card-border); }
    .none { padding: var(--rq-space-4); }
    .disclosure { margin: 0; font: inherit; }
    .disclosure button { display: flex; align-items: center; justify-content: space-between; gap: var(--rq-space-4);
      width: 100%; padding: var(--rq-space-4); border: 0; background: none; font: inherit; text-align: left;
      color: var(--p-text-color); cursor: pointer; }
    .disclosure button:hover { background: var(--rq-tint-bg); }
    .disclosure button:focus-visible { outline-offset: -2px; }
    .disclosure .hint { display: block; margin-top: var(--rq-space-1); }
    .disclosure .pi { flex: none; color: var(--p-primary-color); }
    .issues { padding: var(--rq-space-4); }
    .issues p { margin: var(--rq-space-2) 0 var(--rq-space-3); }
    .outcome.shown { margin-bottom: var(--rq-space-4); padding: var(--rq-space-3) var(--rq-space-4);
      border-radius: var(--rq-radius-md); background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg); }
    @media (max-width: 64rem) { .layout { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class ProjectChecksComponent implements OnInit {
  private readonly service = inject(ProjectAssistantsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly projectName = input.required<string>();
  /** Project[Edit]: may switch checks. */
  readonly canEdit = input(false);

  readonly assistants = signal<ProjectAssistantDto[]>([]);
  readonly loadState = signal<'loading' | 'ready' | 'failed'>('loading');
  readonly rerunning = signal(false);
  /** What the last re-run started. */
  readonly started = signal('');
  readonly open = signal<ReadonlySet<string>>(new Set());
  readonly writes = new SettingWrites();

  /** The checks that run by themselves, and so the ones a re-run offers. */
  readonly automatic = computed(() => this.assistants().filter(a => a.automatic));
  readonly onDemand = computed<OnDemandGroup[]>(() => {
    const rest = this.assistants().filter(a => !a.automatic);
    return [
      { key: 'reviews', title: 'AI review and policies', hint: 'Run from individual project items.',
        assistants: [...rest.filter(a => a.group !== CONSISTENCY && a.group !== POLICIES), ...rest.filter(a => a.group === POLICIES)] },
      { key: 'corpus', title: CONSISTENCY, hint: 'Run on demand for the project, a goal, or a use case.',
        assistants: rest.filter(a => a.group === CONSISTENCY) },
    ];
  });

  /** Where the focus was when the dialog opened, to give it back. */
  private opener: HTMLElement | null = null;

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loadState.set('loading');
    try {
      this.assistants.set(await this.service.list(this.projectName()));
      this.loadState.set('ready');
    } catch {
      this.loadState.set('failed');
    }
  }

  toggle(assistant: ProjectAssistantDto, on: boolean): void {
    if (!this.canEdit()) return;
    void this.writes.write(assistant.assistantId, on,
      enabled => this.assistants.update(list => list.map(a => a.assistantId === assistant.assistantId ? { ...a, enabled } : a)),
      () => this.service.setEnabled(this.projectName(), assistant.assistantId, on),
      `Couldn't switch ${assistant.displayName} ${on ? 'on' : 'off'}. Try again.`);
  }

  toggleOpen(key: string): void {
    this.open.update(open => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  openRerun(): void {
    const active = this.host.nativeElement.ownerDocument.activeElement;
    this.opener = active instanceof HTMLElement ? active : null;
    this.started.set('');
    this.rerunning.set(true);
  }

  closeRerun(): void {
    this.rerunning.set(false);
    setTimeout(() => this.opener?.focus());
  }

  onStarted(count: number): void {
    this.started.set(`${count === 1 ? '1 check is' : `${count} checks are`} running. Findings appear in Open Issues as items finish.`);
    this.closeRerun();
  }
}
