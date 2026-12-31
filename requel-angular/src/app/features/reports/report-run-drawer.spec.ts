import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { GeneratedReport, ReportRunError, ReportService } from '../../core/report.service';
import { ReportGeneratorDto } from '../../models/report';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';
import { ReportRunDrawerComponent } from './report-run-drawer';

const GHERKIN: ReportGeneratorDto = { id: 5, version: 0, name: 'Gherkin Features', text: null, createdBy: 'admin', builtinKey: 'gherkin', parameters: ['tag'] };
const FILE: GeneratedReport = { blob: new Blob(['Feature: x']), fileName: 'Gherkin_Features.feature' };

@Component({
  standalone: true,
  imports: [ReportRunDrawerComponent],
  template: `
    <button type="button" id="opener" (click)="report.set(next)">Configure run</button>
    @if (report(); as r) {
      <app-report-run-drawer projectName="Harbor Transit" [report]="r" [unsaved]="unsaved()" (closed)="report.set(null)" />
    }`,
})
class HostComponent {
  next = GHERKIN;
  readonly report = signal<ReportGeneratorDto | null>(null);
  readonly unsaved = signal(false);
}

describe('ReportRunDrawerComponent (#636)', () => {
  const service = { generate: vi.fn(), save: vi.fn() };
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(() => {
    service.generate.mockReset().mockResolvedValue(FILE);
    service.save.mockReset();
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [{ provide: ReportService, useValue: service }] });
    fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement);
  });
  afterEach(() => fixture.nativeElement.remove());

  const find = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const text = (testid: string) => find(testid)?.textContent?.replace(/\s+/g, ' ').trim();
  const button = (testid: string) => find(testid)!.querySelector<HTMLButtonElement>('button')!;
  const tag = () => find('report-run-param-tag') as HTMLInputElement;
  async function settle() {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise(r => setTimeout(r));
    }
  }
  async function open(report = GHERKIN) {
    fixture.componentInstance.next = report;
    fixture.detectChanges();
    const opener = document.getElementById('opener')!;
    opener.focus();
    opener.click();
    await settle();
  }
  async function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }
  async function press(testid: string) {
    button(testid).click();
    await settle();
  }

  it('asks for the tag in words and says what leaving it blank does', async () => {
    await open();
    expect(getOpenDialog()?.textContent).toContain('Configure run');
    expect(text('report-run-name')).toBe('Gherkin Features');
    const label = document.querySelector<HTMLLabelElement>(`label[for="${tag().id}"]`)!;
    expect(label.textContent!.trim()).toBe('Use case tag');
    expect(document.getElementById(tag().getAttribute('aria-describedby')!)!.textContent).toContain('Leave blank to include all use cases');
    expect(tag().maxLength).toBe(200);
    expect(find('report-run-saved-note')).toBeNull();
    await expectNoAxeViolations(getOpenDialog()!);
  });

  it('generates once, shows the file and what it was given, and downloads that same file again and again', async () => {
    await open();
    await type(tag(), ' fare-payment ');
    await press('report-run-submit');
    expect(service.generate).toHaveBeenCalledExactlyOnceWith('Harbor Transit', GHERKIN, { tag: 'fare-payment' });
    expect(getOpenDialog()?.textContent).toContain('Report ready');
    expect(text('report-run-file')).toBe('Gherkin_Features.feature');
    expect(text('report-run-sent')).toBe('Use case tag fare-payment'.replace(' fare', 'fare'));
    expect(service.save).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('report-run-download'));
    await press('report-run-download');
    await press('report-run-download');
    expect(service.save.mock.calls).toEqual([[FILE], [FILE]]);
    expect(service.generate).toHaveBeenCalledTimes(1);
    await expectNoAxeViolations(getOpenDialog()!);
  });

  it('starts in the first field, and leaves the focus alone when it is in the drawer by then', async () => {
    await open();
    expect(document.activeElement).toBe(tag());
    // A run that was quicker than the dialog's way in.
    await press('report-run-submit');
    expect(document.activeElement).toBe(button('report-run-download'));
    (fixture.debugElement.query(By.directive(ReportRunDrawerComponent)).componentInstance as ReportRunDrawerComponent).shown();
    expect(document.activeElement).toBe(button('report-run-download'));
  });

  it('Edit parameters brings back what was typed, for another run', async () => {
    await open();
    await type(tag(), 'fare');
    await press('report-run-submit');
    await press('report-run-edit');
    expect(tag().value).toBe('fare');
    expect(document.activeElement).toBe(tag());
    await type(tag(), '');
    await press('report-run-submit');
    expect(service.generate).toHaveBeenLastCalledWith('Harbor Transit', GHERKIN, { tag: '' });
    expect(text('report-run-sent')).toContain('All use cases');
  });

  it('sends a tag with a category as it was typed', async () => {
    await open();
    await type(tag(), 'release:2.3');
    await press('report-run-submit');
    expect(service.generate).toHaveBeenCalledExactlyOnceWith('Harbor Transit', GHERKIN, { tag: 'release:2.3' });
    expect(text('report-run-sent')).toContain('release:2.3');
  });

  it('ignores a second submit while one is on its way', async () => {
    let answer!: (file: GeneratedReport) => void;
    service.generate.mockReturnValue(new Promise(r => { answer = r; }));
    await open();
    const form = tag().closest('form')!;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(service.generate).toHaveBeenCalledTimes(1);
    expect(button('report-run-submit').disabled).toBe(true);
    answer(FILE);
    await settle();
    expect(find('report-run-file')).not.toBeNull();
  });

  it('a failed run keeps what was typed, says why, and can be tried again', async () => {
    service.generate.mockRejectedValueOnce(new ReportRunError(422, 'Report "Gherkin Features" failed: The report references step STP_9.'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await open();
    await type(tag(), 'fare');
    await press('report-run-submit');
    expect(text('report-run-error')).toBe('Report generation failedThe report references step STP_9.');
    expect(tag().value).toBe('fare');
    expect(text('report-run-submit')).toBe('Try again');
    await expectNoAxeViolations(getOpenDialog()!);
    await press('report-run-submit');
    expect(text('report-run-error')).toContain("didn't get an answer");
    await press('report-run-submit');
    expect(service.generate.mock.calls.map(c => c[2])).toEqual([{ tag: 'fare' }, { tag: 'fare' }, { tag: 'fare' }]);
    expect(find('report-run-file')).not.toBeNull();
  });

  it("asks for a custom template's parameters by the names it declares", async () => {
    await open({ ...GHERKIN, builtinKey: null, name: 'Board pack', parameters: ['audience', 'tag'] });
    expect([...document.querySelectorAll('[data-testid="report-run-drawer"] label')].map(l => l.textContent!.trim())).toEqual(['audience', 'tag']);
    await type(find('report-run-param-audience') as HTMLInputElement, 'board');
    await press('report-run-submit');
    expect(service.generate.mock.lastCall![2]).toEqual({ audience: 'board' });
    expect(text('report-run-sent')).toContain("The template's default");
  });

  it('closing it gives the focus back, and what arrives afterwards is ignored', async () => {
    let answer!: (file: GeneratedReport) => void;
    service.generate.mockReturnValue(new Promise(r => { answer = r; }));
    await open();
    button('report-run-submit').click();
    fixture.detectChanges();
    await press('report-run-cancel');
    expect(find('report-run-drawer')).toBeNull();
    expect(document.activeElement).toBe(document.getElementById('opener'));
    answer(FILE);
    await settle();
    expect(service.save).not.toHaveBeenCalled();
    // Opened again, it starts from nothing.
    await open();
    expect(tag().value).toBe('');
    expect(find('report-run-file')).toBeNull();
  });

  it('says it runs the saved template when the editor has unsaved changes', async () => {
    fixture.componentInstance.unsaved.set(true);
    await open();
    expect(text('report-run-saved-note')).toContain('without your unsaved changes');
  });
});
