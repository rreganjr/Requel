import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IgnoredFindingDto } from '../models/dictionary';
import { IgnoredFindingListComponent, findingTypeLabel } from './ignored-finding-list';
import { listState } from './list-state';
import { expectNoAxeViolations } from './testing/a11y';

const GROAL: IgnoredFindingDto = { id: 7, subject: 'groal', findingType: 'unknown-word', entityType: 'Goal', entityId: 3,
  entityName: 'groal intake', entityKey: 'GL-000003', propertyName: 'Name', createdBy: 'project', dateCreated: null };
const FAST: IgnoredFindingDto = { id: 8, subject: 'fast', findingType: 'vague-word', entityType: 'Step', entityId: 9,
  entityName: 'Board fast', entityKey: 'STP-000009', propertyName: 'Text', createdBy: 'maya', dateCreated: null };
/** As old records can be: no wording, no field, nobody, and its item is gone. */
const OLD: IgnoredFindingDto = { id: 9, subject: null, findingType: 'something-new', entityType: 'UseCase', entityId: 4,
  entityName: null, propertyName: null, createdBy: null, dateCreated: null };

const findings = signal<IgnoredFindingDto[]>([]);
const canRemove = signal(true);

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush, standalone: true, imports: [IgnoredFindingListComponent],
  template: `<app-ignored-finding-list [list]="list" [findings]="findings()" [canRemove]="canRemove()" projectName="Proj A" testid="ign" />`,
})
class HostComponent {
  readonly list = listState('dictionary', { sort: 'wording', filters: ['type'] });
  readonly findings = findings;
  readonly canRemove = canRemove;
}

describe('IgnoredFindingListComponent (#320, #634)', () => {
  let harness: RouterTestingHarness;

  async function open(url = '/projects/Proj%20A/dictionary') {
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'projects/:name/dictionary', component: HostComponent }, { path: '**', children: [] }])] });
    harness = await RouterTestingHarness.create(url);
    await settle();
  }
  async function settle() {
    await harness.fixture.whenStable();
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
  }
  const el = () => harness.routeNativeElement as HTMLElement;
  const cells = (testid: string) => [...el().querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];
  const texts = (testid: string) => cells(testid).map(e => e.textContent!.replace(/\s+/g, ' ').trim());

  beforeEach(() => {
    findings.set([GROAL, FAST]);
    canRemove.set(true);
  });

  it('names the finding types, and one it does not know by its own name', () => {
    expect(findingTypeLabel('unknown-word')).toBe('Spelling');
    expect(findingTypeLabel('something-new')).toBe('Something new');
  });

  it('shows what was ignored, on which item and field, with a link to it', async () => {
    await open();
    expect(texts('ign-subject')).toEqual(['fast', 'groal']);
    expect(texts('ign-place')).toEqual(['Step · Text', 'Goal · Name']);
    expect(cells('ign-entity').map(a => a.getAttribute('href')))
      .toEqual(['/projects/Proj%20A/steps/STP-000009', '/projects/Proj%20A/goals/GL-000003']);
    expect(cells('ign-remove').map(b => b.querySelector('button')!.getAttribute('aria-label')))
      .toEqual(['Stop ignoring fast on Board fast', 'Stop ignoring groal on groal intake']);
    expect(cells('ign-scope')).toEqual([]);
    await expectNoAxeViolations(el());
  });

  it('shows an old record without the parts it has not got', async () => {
    findings.set([OLD, { ...FAST, id: 10, entityType: 'Mystery', entityName: 'Something' }]);
    await open();
    expect(texts('ign-subject')).toEqual(['Not recorded', 'fast']);
    expect(texts('ign-entity')).toEqual(['Deleted use case', 'Something']);
    // Neither has a page to go to.
    expect(cells('ign-entity').map(e => e.tagName)).toEqual(['SPAN', 'SPAN']);
    expect(texts('ign-place')[0]).toBe('Use case');
    expect(texts('ign-row')[0]).toContain('—');
    await expectNoAxeViolations(el());
  });

  it.each([['groal', ['groal']], ['board', ['fast']], ['maya', ['fast']], ['spelling', []]])(
    'filters by wording, item and person: %s', async (q, expected) => {
      await open(`/projects/Proj%20A/dictionary?q=${q}`);
      expect(texts('ign-subject')).toEqual(expected);
    });

  it('filters by finding type, and passes over one that is not there', async () => {
    await open('/projects/Proj%20A/dictionary?type=vague-word');
    expect(texts('ign-subject')).toEqual(['fast']);
    expect(texts('ign-count')).toEqual(['1 of 2 ignored findings']);
    expect(texts('ign-type')).toEqual(['Vague word']);
    await harness.navigateByUrl('/projects/Proj%20A/dictionary?type=nope');
    await settle();
    expect(texts('ign-subject')).toEqual(['fast', 'groal']);
    expect(texts('ign-type')).toEqual(['All finding types']);
  });

  it('an item opened from it can come back to it', async () => {
    await open('/projects/Proj%20A/dictionary?tab=ignored&q=fast');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    cells('ign-entity')[0].click();
    expect(navigate.mock.lastCall![1]).toEqual(expect.objectContaining(
      { state: { listUrl: '/projects/Proj%20A/dictionary?tab=ignored&q=fast' } }));
  });

  it('has no Stop ignoring without canRemove', async () => {
    canRemove.set(false);
    await open();
    expect(texts('ign-subject')).toHaveLength(2);
    expect(cells('ign-remove')).toEqual([]);
  });
});
