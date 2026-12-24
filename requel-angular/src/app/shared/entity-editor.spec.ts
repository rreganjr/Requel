import { Component, EventEmitter, Input, OnInit, Output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState, EntityEditorTab, EntityEditorTabDirective,
} from './entity-editor';
import { AnnotationsSectionComponent } from './annotations-section';
import { SourcesSectionComponent } from './sources-section';
import { expectNoAxeViolations } from './testing/a11y';

@Component({ selector: 'app-annotations-section', standalone: true, template: '<section aria-label="Annotations"></section>' })
class StubAnnotationsComponent {
  @Input() projectName = '';
  @Input() entityType = '';
  @Input() entityId: number | null = null;
  @Output() resolved = new EventEmitter<void>();
}

@Component({ selector: 'app-sources-section', standalone: true, template: '<section aria-label="Sources"></section>' })
class StubSourcesComponent {
  @Input() projectName = '';
  @Input() entityType = '';
  @Input() entityId: number | null = null;
}

/** Counts body instantiations, to show the body is only built once ready. */
let bodyBuilds = 0;
@Component({ selector: 'rq-test-body', standalone: true, template: '<p data-testid="body">form</p>' })
class TestBodyComponent {
  constructor() { bodyBuilds++; }
}

@Component({
  standalone: true,
  imports: [EntityEditorComponent, EntityEditorBodyDirective, TestBodyComponent],
  template: `
    <app-entity-editor [title]="title()" entityLabel="Goal" [state]="state()" [loadError]="loadError()"
                       [listLink]="['/projects', 'Acme', 'goals']"
                       [saveError]="saveError()" [saveRetryable]="true" saveErrorTestid="goal-editor-error"
                       [updateAvailable]="updateAvailable()" updateTestid="goal-update-banner"
                       projectName="Acme" entityType="Goal" [entityId]="entityId()"
                       [showAnnotations]="showAnnotations()" [entityKey]="entityKey()" testid="goal-editor"
                       (retryLoad)="events.push('retryLoad')" (retrySave)="events.push('retrySave')"
                       (reloadUpdate)="events.push('reloadUpdate')" (dismissUpdate)="events.push('dismissUpdate')"
                       (issueResolved)="events.push('issueResolved')">
      <button actions type="button" data-testid="goal-delete">Delete</button>
      <ng-template rqEditorBody><rq-test-body /></ng-template>
      <p after data-testid="after">dialogs</p>
    </app-entity-editor>
  `,
})
class HostComponent {
  title = signal('Login works');
  state = signal<EntityEditorState>('loading');
  loadError = signal<string | null>(null);
  saveError = signal<string | null>(null);
  updateAvailable = signal(false);
  entityId = signal<number | null>(7);
  showAnnotations = signal(true);
  entityKey = signal<string | null>(null);
  events: string[] = [];
}

describe('EntityEditorComponent (#525)', () => {
  function render(setup?: (host: HostComponent) => void) {
    bodyBuilds = 0;
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([])],
    });
    TestBed.overrideComponent(EntityEditorComponent, {
      remove: { imports: [AnnotationsSectionComponent, SourcesSectionComponent] },
      add: { imports: [StubAnnotationsComponent, StubSourcesComponent] },
    });
    const fixture = TestBed.createComponent(HostComponent);
    setup?.(fixture.componentInstance);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const q = (id: string) => el.querySelector(`[data-testid="${id}"]`);
    return { fixture, host: fixture.componentInstance, el, q };
  }

  it('loading: shows the skeleton and the actions, not the body or sections', () => {
    const { el, q } = render();
    expect(q('goal-editor-loading')).toBeTruthy();
    expect(q('goal-delete')).toBeTruthy();
    expect(q('body')).toBeNull();
    expect(bodyBuilds).toBe(0);
    expect(el.querySelector('app-annotations-section')).toBeNull();
    expect(el.querySelector('app-sources-section')).toBeNull();
    expect(el.querySelector('h1')!.textContent).toContain('Login works');
  });

  it('error: shows the error state with Retry, which emits retryLoad', () => {
    const { host, q, fixture } = render(h => { h.state.set('error'); h.loadError.set('Failed to load goal.'); });
    const error = q('goal-editor-load-error')!;
    expect(error.textContent).toContain('Failed to load goal.');
    expect(q('body')).toBeNull();
    (error.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.events).toEqual(['retryLoad']);
  });

  it('ready: builds the body, then Annotations and Sources, in that order', () => {
    const { el, q } = render(h => h.state.set('ready'));
    expect(q('body')).toBeTruthy();
    expect(bodyBuilds).toBe(1);
    const order = Array.from(el.querySelectorAll('[data-testid="body"], app-annotations-section, app-sources-section'))
      .map(n => n.getAttribute('data-testid') ?? n.tagName.toLowerCase());
    expect(order).toEqual(['body', 'app-annotations-section', 'app-sources-section']);
  });

  it('ready: passes the entity to the sections and relays a resolved issue', () => {
    const { el, host, fixture } = render(h => h.state.set('ready'));
    const annotations = fixture.debugElement.query(d => d.name === 'app-annotations-section')
      .componentInstance as StubAnnotationsComponent;
    expect([annotations.projectName, annotations.entityType, annotations.entityId]).toEqual(['Acme', 'Goal', 7]);
    annotations.resolved.emit();
    expect(host.events).toEqual(['issueResolved']);
    expect(el.querySelector('app-sources-section')).toBeTruthy();
  });

  it('#542: shows the key under the title once ready, and none without one', () => {
    const { q, host, fixture } = render(h => { h.state.set('ready'); h.entityKey.set('GO-7Q2K9M'); });
    expect(q('goal-editor-key-value')!.textContent!.trim()).toBe('GO-7Q2K9M');
    expect(q('goal-editor-key-copy')).toBeTruthy();
    host.entityKey.set(null);
    fixture.detectChanges();
    expect(q('goal-editor-key')).toBeNull();
  });

  it('#542: shows no key while loading', () => {
    const { q } = render(h => h.entityKey.set('GO-7Q2K9M'));
    expect(q('goal-editor-key')).toBeNull();
  });

  it('ready: showAnnotations=false leaves out Annotations and keeps Sources', () => {
    const { el } = render(h => { h.state.set('ready'); h.showAnnotations.set(false); });
    expect(el.querySelector('app-annotations-section')).toBeNull();
    expect(el.querySelector('app-sources-section')).toBeTruthy();
  });

  it('not-found: titles the page, links to the list, and shows no actions, banners, body or sections', () => {
    const { el, q } = render(h => {
      h.state.set('not-found');
      h.saveError.set('Save failed.');
      h.updateAvailable.set(true);
    });
    expect(el.querySelector('h1')!.textContent).toContain('Goal not found');
    expect(q('goal-editor-not-found')).toBeTruthy();
    const link = q('goal-editor-not-found-list') as HTMLAnchorElement;
    expect(link.textContent).toContain('Back to goals');
    expect(link.getAttribute('href')).toBe('/projects/Acme/goals');
    expect(q('goal-delete')).toBeNull();
    expect(q('goal-editor-error')).toBeNull();
    expect(q('goal-update-banner')).toBeNull();
    expect(q('body')).toBeNull();
    expect(el.querySelector('app-annotations-section')).toBeNull();
    expect(el.querySelector('app-sources-section')).toBeNull();
  });

  it('the [after] slot renders in every state', () => {
    for (const state of ['loading', 'error', 'not-found', 'ready'] as EntityEditorState[]) {
      TestBed.resetTestingModule();
      const { q } = render(h => h.state.set(state));
      expect(q('after')).toBeTruthy();
    }
  });

  it('save error and update banners show with their test ids and emit', () => {
    const { host, q, fixture } = render(h => {
      h.state.set('ready');
      h.saveError.set('Save failed.');
      h.updateAvailable.set(true);
    });
    expect(q('goal-editor-error')!.textContent).toContain('Save failed.');
    const banner = q('goal-update-banner')!;
    expect(banner.textContent).toContain('This goal was changed elsewhere.');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons.find(b => b.textContent?.includes('Retry'))!.click();
    buttons.find(b => b.textContent?.includes('Reload'))!.click();
    fixture.detectChanges();
    expect(host.events).toContain('retrySave');
    expect(host.events).toContain('reloadUpdate');
  });

  it('the body is built once when the state turns ready', () => {
    const { host, fixture, q } = render();
    expect(bodyBuilds).toBe(0);
    host.state.set('ready');
    fixture.detectChanges();
    expect(q('body')).toBeTruthy();
    expect(bodyBuilds).toBe(1);
  });

  describe('accessibility', () => {
    for (const state of ['ready', 'not-found', 'error', 'loading'] as EntityEditorState[]) {
      it(`has no axe-core violations when ${state}`, async () => {
        const { el } = render(h => { h.state.set(state); h.loadError.set('Failed to load goal.'); });
        await expectNoAxeViolations(el);
      });
    }
  });
});

const builds: string[] = [];
@Component({ selector: 'rq-test-tab', standalone: true, template: '<input [attr.aria-label]="name" [attr.data-testid]="\'input-\' + name" />' })
class TestTabComponent implements OnInit {
  @Input() name = '';
  ngOnInit(): void { builds.push(this.name); }
}

@Component({
  standalone: true,
  imports: [EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, TestBodyComponent, TestTabComponent],
  template: `
    <app-entity-editor title="Tap in" entityLabel="Use case" state="ready" projectName="Acme" entityType="UseCase"
                       [entityId]="7" [tabs]="tabs()" [showAnnotations]="notes()" [showSources]="notes()" [canEdit]="canEdit()" testid="uc">
      <p lead data-testid="lead">Use cases</p>
      <p summary data-testid="summary">Primary actor</p>
      <ng-template rqEditorBody><rq-test-body /></ng-template>
      <ng-template rqEditorTab="one"><rq-test-tab name="one" /></ng-template>
      <ng-template rqEditorTab="two"><rq-test-tab name="two" /></ng-template>
      <ng-template rqEditorTab="text" rqEditorTabFor="read"><rq-test-tab name="read" /></ng-template>
      <ng-template rqEditorTab="text" rqEditorTabFor="edit"><rq-test-tab name="edit" /></ng-template>
    </app-entity-editor>
  `,
})
class TabsHostComponent {
  tabs = signal<EntityEditorTab[]>([{ key: 'one', label: 'One', count: 3 }, { key: 'two', label: 'Two' }]);
  notes = signal(true);
  canEdit = signal(false);
}

describe('EntityEditorComponent tabs (#625)', () => {
  let harness: RouterTestingHarness;
  let router: Router;

  async function open(url = '/item') {
    builds.length = 0;
    bodyBuilds = 0;
    TestBed.configureTestingModule({
      imports: [TabsHostComponent], providers: [provideRouter([{ path: 'item', component: TabsHostComponent }])],
    });
    TestBed.overrideComponent(EntityEditorComponent, {
      remove: { imports: [AnnotationsSectionComponent, SourcesSectionComponent] },
      add: { imports: [StubAnnotationsComponent, StubSourcesComponent] },
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
    const host = await harness.navigateByUrl(url, TabsHostComponent);
    harness.detectChanges();
    return host;
  }
  const el = () => harness.routeNativeElement!;
  const q = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const current = () => el().querySelector('.rq-tabs [aria-current="page"]')?.textContent?.replace(/\s+/g, ' ').trim();
  async function click(tab: string) {
    q('uc-tab-' + tab)!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('shows the first tab, with the item\'s notes as the last one', async () => {
    await open();
    expect([...el().querySelectorAll('.rq-tabs a')].map(a => a.textContent!.replace(/\s+/g, ' ').trim()))
      .toEqual(['One 3', 'Two', 'Notes & issues']);
    expect(current()).toBe('One 3');
    expect(q('body')).toBeNull();
    expect(el().querySelector('app-annotations-section')).toBeNull();
    expect(q('lead')!.compareDocumentPosition(el().querySelector('h1')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el().querySelector('h1')!.compareDocumentPosition(q('summary')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('puts the tab in the address, and leaves the first one off it', async () => {
    await open('/item?scenario=SC-1');
    await click('two');
    expect(router.url).toBe('/item?scenario=SC-1&tab=two');
    expect(current()).toBe('Two');
    await click('one');
    expect(router.url).toBe('/item?scenario=SC-1');
  });

  it('opens at the tab in the address, and at the first for one it does not have', async () => {
    await open('/item?tab=notes');
    expect(current()).toBe('Notes & issues');
    expect(el().querySelector('app-annotations-section')).toBeTruthy();
    expect(el().querySelector('app-sources-section')).toBeTruthy();
    await harness.navigateByUrl('/item?tab=nonsense');
    harness.detectChanges();
    expect(current()).toBe('One 3');
  });

  it('builds a tab when it is first opened, and keeps what was typed in it', async () => {
    await open();
    expect(builds).toEqual(['one']);
    (q('input-one') as HTMLInputElement).value = 'typed';
    await click('two');
    expect(builds).toEqual(['one', 'two']);
    expect(q('uc-panel-one')!.hidden).toBe(true);
    await click('one');
    expect(builds).toEqual(['one', 'two']);
    expect((q('input-one') as HTMLInputElement).value).toBe('typed');
    expect(q('uc-panel-two')!.hidden).toBe(true);
  });

  it('#626: lands on the form for someone who can edit, and on the page to read for anyone else', async () => {
    const host = await open();
    host.tabs.set([{ key: 'text', label: 'Text' }, { key: 'two', label: 'Two' }]);
    harness.detectChanges();
    expect(q('input-read')).toBeTruthy();
    expect(q('input-edit')).toBeNull();

    host.canEdit.set(true);
    harness.detectChanges();
    expect(q('input-edit')).toBeTruthy();
    expect(q('input-read')).toBeNull();
    // A tab with one template has it either way.
    await click('two');
    expect(q('input-two')).toBeTruthy();
  });

  it('shows the body, without tabs, while there are none', async () => {
    const host = await open();
    host.tabs.set([]);
    host.notes.set(false);
    harness.detectChanges();
    expect(q('uc-tabs')).toBeNull();
    expect(q('body')).toBeTruthy();
    expect(el().querySelector('app-annotations-section')).toBeNull();
  });

  it('has no axe-core violations', async () => {
    await open('/item?tab=two');
    await expectNoAxeViolations(el());
  });
});
