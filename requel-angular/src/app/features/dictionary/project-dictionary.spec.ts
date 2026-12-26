import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from '@openng/optimus-ui/api';
import { DictionaryService } from '../../core/dictionary.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { DictionaryWordDto, IgnoredFindingDto } from '../../models/dictionary';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { ProjectDictionaryComponent } from './project-dictionary';

const WORDS: DictionaryWordDto[] = [{ id: 1, lemma: 'wayfinding' }, { id: 2, lemma: 'gtfs' }, { id: 3, lemma: 'tappable' }];
const finding = (id: number, subject: string | null, over: Partial<IgnoredFindingDto> = {}): IgnoredFindingDto => ({
  id, subject, findingType: 'vague-word', entityType: 'UseCase', entityId: 4, entityName: 'Tap a fare card', entityKey: 'UC-000004',
  propertyName: 'Text', createdBy: 'maya', dateCreated: null, ...over });
const QUICKLY = finding(11, 'quickly');
const QUICKLY_ELSEWHERE = finding(12, 'quickly', { entityType: 'Goal', entityId: 5, entityName: 'Honor the daily fare cap', entityKey: 'GL-000005' });
const DAILY_CAP = finding(13, 'daily cap', { findingType: 'glossary-term', entityType: 'Goal', entityId: 5,
  entityName: 'Honor the daily fare cap', entityKey: 'GL-000005', propertyName: null, createdBy: 'nina' });
const DAILY_CAP_ELSEWHERE = finding(14, 'daily cap', { findingType: 'glossary-term', entityType: 'Story', entityId: 6,
  entityName: 'Reach the cap', entityKey: 'ST-000006', propertyName: null, createdBy: 'nina' });
const IGNORED = [QUICKLY, QUICKLY_ELSEWHERE, DAILY_CAP, DAILY_CAP_ELSEWHERE];
const URL = '/projects/Harbor%20Transit/dictionary';

describe('ProjectDictionaryComponent (#319, #320, #634)', () => {
  const dictionary = { listProjectWords: vi.fn(), addProjectWord: vi.fn(), removeProjectWord: vi.fn(),
    listIgnoredFindings: vi.fn(), removeIgnoredFinding: vi.fn() };
  const notifyTreeChanged = vi.fn();
  const toast = vi.fn();
  const loadForProject = vi.fn();
  let canEdit: boolean;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    canEdit = true;
    vi.resetAllMocks();
    dictionary.listProjectWords.mockResolvedValue(WORDS);
    dictionary.addProjectWord.mockResolvedValue({ success: true, entity: { id: 9, lemma: 'new' } });
    dictionary.removeProjectWord.mockResolvedValue({ success: true });
    dictionary.listIgnoredFindings.mockResolvedValue(IGNORED);
    dictionary.removeIgnoredFinding.mockResolvedValue({ success: true });
    loadForProject.mockResolvedValue(undefined);
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'projects/:name/dictionary', component: ProjectDictionaryComponent }, { path: '**', children: [] }]),
      { provide: DictionaryService, useValue: dictionary },
      { provide: PermissionService, useValue: { loadForProject, canEdit: (type: string) => canEdit && type === 'Project' } },
      { provide: ProjectService, useValue: { notifyTreeChanged } },
      { provide: MessageService, useValue: { add: toast } }] });
  });

  async function settle() {
    for (let i = 0; i < 2; i++) {
      await harness.fixture.whenStable();
      await new Promise(r => setTimeout(r));
      harness.detectChanges();
    }
  }
  async function open(url = URL) {
    harness = await RouterTestingHarness.create(url);
    await settle();
  }
  async function go(url: string) {
    await harness.navigateByUrl(url);
    await settle();
  }
  const el = () => harness.routeNativeElement as HTMLElement;
  const find = (testid: string, within: ParentNode = el()) => within.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const all = (testid: string) => [...el().querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];
  const text = (e: Element | null | undefined) => e?.textContent?.replace(/\s+/g, ' ').trim();
  const words = () => all('project-dictionary-lemma').map(text);
  const rows = () => all('ignored-findings-row').map(text);
  async function press(target: HTMLElement | null) {
    (target!.matches('button, a') ? target! : target!.querySelector('button')!).click();
    await settle();
  }
  /** The dialog is drawn on the page, outside the component. */
  const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
  async function answerDialog(label: string) {
    await press([...dialog()!.querySelectorAll('button')].find(b => text(b) === label)!);
  }
  async function add(word: string) {
    const input = find('project-dictionary-word') as HTMLInputElement;
    input.value = word;
    input.dispatchEvent(new Event('input'));
    await press(find('project-dictionary-add'));
  }

  it('opens on the accepted words, with a count on both tabs and where they apply', async () => {
    await open();
    expect(text(el().querySelector('h1'))).toBe('Dictionary');
    expect(text(find('dictionary-tab-words'))).toBe('Accepted words 3');
    expect(text(find('dictionary-tab-ignored'))).toBe('Ignored findings 4');
    expect(find('dictionary-tab-words')!.getAttribute('aria-current')).toBe('page');
    expect(find('dictionary-tab-ignored')!.getAttribute('aria-current')).toBeNull();
    expect(text(find('dictionary-scope'))).toContain('Words the spell checker accepts in Harbor Transit');
    expect(words()).toEqual(['gtfs', 'tappable', 'wayfinding']);
    expect(text(find('project-dictionary-count'))).toBe('3 words');
    await expectNoAxeViolations(el());

    await press(find('dictionary-tab-ignored'));
    expect(TestBed.inject(Router).url).toBe(`${URL}?tab=ignored`);
    expect(find('dictionary-tab-ignored')!.getAttribute('aria-current')).toBe('page');
    expect(text(find('dictionary-scope'))).toContain('ignored on the item and field shown, and a glossary term in the whole project');
    expect(rows()).toHaveLength(4);
    expect(find('project-dictionary-add-form')).toBeNull();
    await expectNoAxeViolations(el());
  });

  it('each tab keeps its own filter', async () => {
    await open(`${URL}?q=gt`);
    expect(words()).toEqual(['gtfs']);
    expect(text(find('project-dictionary-count'))).toBe('1 of 3 words');
    // The tab still counts all of them.
    expect(text(find('dictionary-tab-words'))).toBe('Accepted words 3');
    await press(find('dictionary-tab-ignored'));
    expect(rows()).toHaveLength(4);
    await go(`${URL}?tab=ignored&q=fare%20card`);
    expect(rows()).toHaveLength(1);
    await press(find('dictionary-tab-words'));
    expect(words()).toEqual(['gtfs']);
    await press(find('dictionary-tab-ignored'));
    expect(rows()).toHaveLength(1);
  });

  it('says when nothing matches, and when there is nothing', async () => {
    await open(`${URL}?q=zzz`);
    expect(find('project-dictionary-no-match')).not.toBeNull();
    // A word can still be added from there.
    expect(find('project-dictionary-add-form')).not.toBeNull();
    dictionary.listProjectWords.mockResolvedValue([]);
    dictionary.listIgnoredFindings.mockResolvedValue([]);
    await go('/projects/Other/dictionary');
    expect(text(find('dictionary-tab-words'))).toBe('Accepted words 0');
    expect(text(el())).toContain('No words yet');
    expect(find('project-dictionary-add-form')).not.toBeNull();
    await press(find('dictionary-tab-ignored'));
    expect(text(el())).toContain('Nothing ignored');
  });

  it('a list that fails to load says so, and the other still works', async () => {
    dictionary.listIgnoredFindings.mockRejectedValueOnce(new Error('down'));
    await open(`${URL}?tab=ignored`);
    expect(text(find('ignored-findings-error'))).toContain('Failed to load the ignored findings.');
    expect(text(find('dictionary-tab-ignored'))).toBe('Ignored findings');
    await press(find('dictionary-tab-words'));
    expect(words()).toHaveLength(3);
    await add('new');
    expect(dictionary.addProjectWord).toHaveBeenCalledOnce();
    await press(find('dictionary-tab-ignored'));
    let again!: (r: unknown) => void;
    dictionary.listIgnoredFindings.mockReturnValueOnce(new Promise(r => { again = r; }));
    await press(find('ignored-findings-error')!.querySelector('button'));
    expect(find('ignored-findings-error')).toBeNull();
    expect(text(el())).toContain('Loading ignored findings');
    again(IGNORED);
    await settle();
    expect(rows()).toHaveLength(4);
    expect(dictionary.listProjectWords).toHaveBeenCalledTimes(2);

    dictionary.listProjectWords.mockRejectedValueOnce(new Error('down'));
    await go('/projects/Other/dictionary');
    expect(text(find('project-dictionary-error'))).toContain('Failed to load the accepted words.');
    await press(find('dictionary-tab-ignored'));
    expect(rows()).toHaveLength(4);
  });

  it('adds a word, clears the field, and refreshes that list and the nav counts', async () => {
    await open();
    dictionary.listProjectWords.mockResolvedValue([...WORDS, { id: 9, lemma: 'new' }]);
    await add('  new ');
    expect(dictionary.addProjectWord).toHaveBeenCalledExactlyOnceWith('Harbor Transit', 'new');
    expect((find('project-dictionary-word') as HTMLInputElement).value).toBe('');
    expect(text(find('dictionary-tab-words'))).toBe('Accepted words 4');
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: 'Added "new"' }));
    expect(notifyTreeChanged).toHaveBeenCalled();
    expect(dictionary.listIgnoredFindings).toHaveBeenCalledOnce();
  });

  it('says when a word was there already', async () => {
    await open();
    dictionary.addProjectWord.mockResolvedValue({ success: true, entity: { id: 2, lemma: 'gtfs' } });
    await add('GTFS');
    expect(toast).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ severity: 'info', summary: '"GTFS" is already accepted' }));
    expect(words()).toHaveLength(3);
  });

  it('refuses more than one word, and keeps a word the server refused', async () => {
    await open();
    await add('two words');
    expect(dictionary.addProjectWord).not.toHaveBeenCalled();
    expect(text(find('project-dictionary-word-error'))).toBe('One word only, with no spaces.');
    dictionary.addProjectWord.mockResolvedValue({ success: false, error: 'FORBIDDEN', violations: null });
    await add('new');
    expect(text(find('project-dictionary-failure'))).toContain('FORBIDDEN');
    expect((find('project-dictionary-word') as HTMLInputElement).value).toBe('new');
    expect(notifyTreeChanged).not.toHaveBeenCalled();
    // It was about the words, so it goes with the tab.
    await press(find('dictionary-tab-ignored'));
    expect(text(el())).not.toContain('FORBIDDEN');
    await press(find('dictionary-tab-words'));
    expect(text(el())).not.toContain('FORBIDDEN');
  });

  it('removes a word once confirmed, and moves the focus to the filter', async () => {
    await open();
    await press(all('project-dictionary-remove')[0]);
    expect(text(dialog())).toContain('Remove "gtfs"?');
    await answerDialog('Cancel');
    expect(dictionary.removeProjectWord).not.toHaveBeenCalled();
    await press(all('project-dictionary-remove')[0]);
    dictionary.listProjectWords.mockResolvedValue(WORDS.filter(w => w.id !== 2));
    await answerDialog('Remove');
    expect(dictionary.removeProjectWord).toHaveBeenCalledExactlyOnceWith('Harbor Transit', 2);
    expect(words()).toEqual(['tappable', 'wayfinding']);
    expect(notifyTreeChanged).toHaveBeenCalled();
    expect(document.activeElement).toBe(find('data-table-search'));
  });

  it('stops ignoring one finding, and leaves the same wording ignored elsewhere', async () => {
    await open(`${URL}?tab=ignored&type=vague-word`);
    const [first] = all('ignored-findings-row').filter(r => r.textContent!.includes('Tap a fare card'));
    await press(find('ignored-findings-remove', first));
    expect(text(dialog())).toContain('Stop ignoring “quickly” on Tap a fare card? That item is checked again, and the finding returns if it still applies.');
    dictionary.listIgnoredFindings.mockResolvedValue(IGNORED.filter(f => f !== QUICKLY));
    await answerDialog('Stop ignoring');
    expect(dictionary.removeIgnoredFinding).toHaveBeenCalledExactlyOnceWith('Harbor Transit', 11);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain('Honor the daily fare cap');
    expect(text(find('dictionary-tab-ignored'))).toBe('Ignored findings 3');
    expect(dictionary.listProjectWords).toHaveBeenCalledOnce();
  });

  it('a glossary term is ignored in the whole project, and stopping it clears every row of it (#268)', async () => {
    await open(`${URL}?tab=ignored`);
    const row = all('ignored-findings-row').find(r => r.textContent!.includes('Reach the cap'))!;
    expect(text(find('ignored-findings-scope', row))).toBe('Ignored in the whole project');
    await press(find('ignored-findings-remove', row));
    expect(text(dialog())).toContain('Stop ignoring “daily cap” in the whole project?');
    expect(text(dialog())).toContain('Reach the cap is checked again now');
    dictionary.listIgnoredFindings.mockResolvedValue([QUICKLY, QUICKLY_ELSEWHERE]);
    await answerDialog('Stop ignoring');
    expect(dictionary.removeIgnoredFinding).toHaveBeenCalledExactlyOnceWith('Harbor Transit', 14);
    expect(rows()).toHaveLength(2);
    expect(rows().join()).not.toContain('daily cap');
    expect(text(find('dictionary-tab-ignored'))).toBe('Ignored findings 2');
  });

  it('a stop that fails leaves the row and the filters, and one can not be asked for twice', async () => {
    let done!: (r: unknown) => void;
    dictionary.removeIgnoredFinding.mockReturnValue(new Promise(r => { done = r; }));
    await open(`${URL}?tab=ignored&q=quickly&type=vague-word`);
    await press(all('ignored-findings-remove')[0]);
    await answerDialog('Stop ignoring');
    expect(all('ignored-findings-remove').every(b => b.querySelector('button')!.disabled)).toBe(true);
    done({ success: false, error: 'The project is locked.' });
    await settle();
    expect(text(find('ignored-findings-failure'))).toContain('The project is locked.');
    expect(rows()).toHaveLength(2);
    expect(TestBed.inject(Router).url).toBe(`${URL}?tab=ignored&q=quickly&type=vague-word`);
    expect(all('ignored-findings-remove').some(b => b.querySelector('button')!.disabled)).toBe(false);
  });

  it('keeps what is shown when the list can not be read again after a change', async () => {
    await open(`${URL}?tab=ignored`);
    dictionary.listIgnoredFindings.mockRejectedValue(new Error('down'));
    await press(all('ignored-findings-remove')[0]);
    await answerDialog('Stop ignoring');
    expect(rows().length).toBeGreaterThan(0);
  });

  it('is read-only without Project[Edit], and when the permissions can not be read', async () => {
    canEdit = false;
    await open();
    expect(words()).toHaveLength(3);
    expect(find('project-dictionary-add-form')).toBeNull();
    expect(find('project-dictionary-remove')).toBeNull();
    await press(find('dictionary-tab-ignored'));
    expect(rows()).toHaveLength(4);
    expect(find('ignored-findings-remove')).toBeNull();
    canEdit = true;
    loadForProject.mockRejectedValue(new Error('down'));
    await go('/projects/Other/dictionary');
    expect(words()).toHaveLength(3);
    expect(find('project-dictionary-add-form')).toBeNull();
  });

  it('offers an editor every action, however late the permissions come', async () => {
    let permitted!: () => void;
    loadForProject.mockReturnValueOnce(new Promise<void>(r => { permitted = r; }));
    await open();
    expect(words()).toEqual([]);
    expect(text(find('dictionary-tab-words'))).toBe('Accepted words 3');
    permitted();
    await settle();
    expect(find('project-dictionary-add-form')).not.toBeNull();
    expect(all('project-dictionary-remove')).toHaveLength(3);
  });

  it('keeps the last list read, when an earlier read answers after it', async () => {
    await open();
    let late!: (r: unknown) => void;
    dictionary.listProjectWords.mockReturnValueOnce(new Promise(r => { late = r; }));
    await add('new');
    dictionary.listProjectWords.mockResolvedValueOnce([...WORDS, { id: 9, lemma: 'new' }, { id: 10, lemma: 'newer' }]);
    await add('newer');
    expect(words()).toHaveLength(5);
    late([...WORDS, { id: 9, lemma: 'new' }]);
    await settle();
    expect(words()).toHaveLength(5);
  });

  it('a change that fails after its tab was left says so on that tab', async () => {
    let answer!: (r: unknown) => void;
    dictionary.addProjectWord.mockReturnValueOnce(new Promise(r => { answer = r; }));
    await open();
    await add('new');
    await press(find('dictionary-tab-ignored'));
    answer({ success: false, error: null, violations: [{ field: 'lemma', message: 'That is not a word.' }] });
    await settle();
    expect(text(el())).not.toContain('That is not a word.');
    await press(find('dictionary-tab-words'));
    expect(text(find('project-dictionary-failure'))).toContain('That is not a word.');
  });

  it('leaving the page during a removal is safe', async () => {
    let answer!: (r: unknown) => void;
    dictionary.removeProjectWord.mockReturnValueOnce(new Promise(r => { answer = r; }));
    await open();
    const page = harness.routeDebugElement!.componentInstance as ProjectDictionaryComponent;
    const removal = page.removeWord(WORDS[0]);
    await harness.navigateByUrl('/');
    answer({ success: true });
    await expect(removal).resolves.toBeUndefined();
  });

  it('coming back to an item puts the focus on it, and the other tab leaves the focus alone', async () => {
    await open(`${URL}?tab=ignored`);
    const router = TestBed.inject(Router);
    all('ignored-findings-entity')[3].click();
    await settle();
    await router.navigateByUrl(`${URL}?tab=ignored`, { state: { returning: true } });
    await settle();
    expect(document.activeElement).toBe(all('ignored-findings-entity')[3]);
    const tab = find('dictionary-tab-words')!;
    tab.focus();
    await press(tab);
    expect(document.activeElement).toBe(find('dictionary-tab-words'));
  });

  it("goes to another project's filtered list with that filter kept", async () => {
    await open();
    await go('/projects/Other/dictionary?tab=ignored&q=fare');
    await press(find('dictionary-tab-words'));
    await press(find('dictionary-tab-ignored'));
    expect(TestBed.inject(Router).url).toBe('/projects/Other/dictionary?tab=ignored&q=fare');
  });

  it('says that an item that is gone is not checked', async () => {
    dictionary.listIgnoredFindings.mockResolvedValue([finding(20, 'quickly', { entityName: null })]);
    await open(`${URL}?tab=ignored`);
    await press(find('ignored-findings-remove'));
    expect(text(dialog())).toContain('Stop ignoring “quickly” on a deleted use case?');
    expect(text(dialog())).not.toContain('checked again');
  });

  it('starts again in another project, and drops what the last one answers late', async () => {
    let late!: (r: unknown) => void;
    dictionary.addProjectWord.mockReturnValue(new Promise(r => { late = r; }));
    await open();
    await add('new');
    dictionary.listProjectWords.mockResolvedValue([{ id: 30, lemma: 'elsewhere' }]);
    await go('/projects/Other/dictionary');
    expect((find('project-dictionary-word') as HTMLInputElement).value).toBe('');
    expect(words()).toEqual(['elsewhere']);
    late({ success: false, error: 'Too late' });
    await settle();
    expect(text(el())).not.toContain('Too late');
    expect(dictionary.listProjectWords).toHaveBeenCalledTimes(2);
  });
});
