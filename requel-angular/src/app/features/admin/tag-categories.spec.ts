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
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { TagCategoriesComponent } from './tag-categories';
import { TagCategoryDialogComponent } from './tag-category-dialog';
import { TagService } from '../../core/tag.service';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';
import { FakeListRoute } from '../../shared/testing/list-route';

const PRIORITY = { id: 1, version: 1, projectId: null, name: 'priority', exclusive: true, color: 'rebeccapurple',
  allowedEntityTypes: ['UseCase', 'Goal', 'Widget'], values: ['low', 'high'] };
const WORKFLOW = { id: 2, version: 1, projectId: null, name: 'workflow', exclusive: false, color: null, allowedEntityTypes: [], values: [] };

describe('TagCategoriesComponent', () => {
  let service: Record<'getTypedCategories' | 'editTagCategory' | 'deleteTagCategory', ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    service = {
      getTypedCategories: vi.fn().mockResolvedValue([WORKFLOW, PRIORITY]),
      editTagCategory: vi.fn().mockResolvedValue({ success: true, entity: { id: 3 } }),
      deleteTagCategory: vi.fn().mockResolvedValue({ success: true }),
    };
  });

  async function render() {
    const route = new FakeListRoute({}, '');
    TestBed.configureTestingModule({
      imports: [TagCategoriesComponent],
      providers: [provideRouter([]), route.provider, { provide: TagService, useValue: service },
        { provide: MessageService, useValue: { add: vi.fn() } }],
    });
    route.follow(TestBed.inject(Router));
    const fixture = TestBed.createComponent(TagCategoriesComponent);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, settle, comp: fixture.componentInstance,
      rows: () => Array.from(el.querySelectorAll('tbody tr.dt-row')).map(r => r.textContent!.replace(/\s+/g, ' ').trim()) };
  }

  it("is the second tab of Tags, and shows each category's rules in words", async () => {
    const { el, rows } = await render();
    expect(service.getTypedCategories).toHaveBeenCalledWith();
    expect(el.querySelector('[data-testid="tags-tab-categories"]')?.getAttribute('aria-current')).toBe('page');
    expect(rows()[0]).toMatch(/^priority\s?One per item\s?Goals\s?Use cases\s?Widget\s?high\s?low/);
    expect(rows()[1]).toMatch(/^workflow\s?Multiple allowed\s?Every item type\s?Any value/);
    await expectNoAxeViolations(el, ['p-confirmdialog']);
  });

  it('filters by name, item type or value', async () => {
    const { comp, rows, settle } = await render();
    for (const text of ['prior', 'use case', 'high']) {
      comp.list.setQuery(text);
      await settle();
      expect(rows(), text).toHaveLength(1);
    }
  });

  it('asks before a delete, and says that the tags stay', async () => {
    const { fixture, comp } = await render();
    const confirm = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm').mockReturnThis();
    comp.askDelete(comp.categories()[1]);
    expect(service.deleteTagCategory).not.toHaveBeenCalled();
    expect(confirm.mock.calls[0][0].message).toContain('Tags in it stay as they are.');
    confirm.mock.calls[0][0].accept!();
    await fixture.whenStable();
    expect(service.deleteTagCategory).toHaveBeenCalledWith(1);
    expect(service.getTypedCategories).toHaveBeenCalledTimes(2);
  });

  it('says why a delete or a load failed', async () => {
    service.deleteTagCategory.mockResolvedValue({ success: false, error: 'Not now.' });
    const { comp, el, settle } = await render();
    await comp.deleteCategory(PRIORITY);
    await settle();
    expect(el.querySelector('[data-testid="tag-categories-error"]')?.textContent).toContain('Not now.');
    service.getTypedCategories.mockRejectedValue(new Error('boom'));
    await comp.load();
    await settle();
    expect(el.querySelector('[data-testid="tag-category-error"]')?.textContent).toContain('Failed to load the tag categories.');
  });

  describe('the dialog', () => {
    async function open(category: typeof PRIORITY | null = null) {
      const page = await render();
      page.comp.openDialog(category);
      await page.settle();
      const dialog = page.fixture.debugElement.query(By.directive(TagCategoryDialogComponent)).componentInstance as TagCategoryDialogComponent;
      const el = getOpenDialog()!;
      const save = async () => {
        el.querySelector<HTMLButtonElement>('[data-testid="tag-category-save"] button')!.click();
        await page.settle();
      };
      const hint = (id: string) => {
        const helper = el.querySelector('#' + id)!.getAttribute('aria-describedby')?.split(' ')[0];
        return el.querySelector('#' + helper)?.textContent?.trim();
      };
      return { ...page, dialog, el, save, hint, text: (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() };
    }

    it('makes a category with its rules, and shows the names as they are saved', async () => {
      const { dialog, el, save, hint, settle, comp } = await open();
      dialog.form.patchValue({ name: ' Delivery phase ', exclusive: true, allowedEntityTypes: ['Goal', 'UseCase'], color: 'cornflowerblue' });
      const values = el.querySelector<HTMLInputElement>('#tag-category-values')!;
      const type = (text: string) => {
        values.value = text;
        values.dispatchEvent(new Event('input'));
      };
      const chips = () => Array.from(el.querySelectorAll('[data-testid="tag-category-value"] .rq-chip-label')).map(c => c.textContent);
      type('Planned');
      values.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle();
      expect(chips()).toEqual(['planned']);
      expect(service.editTagCategory).not.toHaveBeenCalled();
      type('In progress, in-progress, Oops');
      await settle();
      expect(chips()).toEqual(['planned', 'in-progress', 'oops']);
      expect(values.value).toBe('');
      await expectNoAxeViolations(el);
      el.querySelector<HTMLButtonElement>('[aria-label="Remove oops"]')!.click();
      type('Delivered');
      await settle();
      expect(hint('tag-category-name')).toBe('Saved as delivery-phase.');
      await save();
      expect(service.editTagCategory).toHaveBeenCalledWith({ categoryId: undefined, projectName: null, name: 'Delivery phase',
        exclusive: true, color: 'cornflowerblue', allowedEntityTypes: ['Goal', 'UseCase'], values: ['planned', 'in-progress', 'delivered'] });
      expect(comp.dialog()).toBeNull();
      expect(service.getTypedCategories).toHaveBeenCalledTimes(2);
    });

    it('keeps a value that has nothing to save, and says so', async () => {
      const { dialog, el, save } = await open();
      dialog.form.patchValue({ name: 'Area', newValue: ' ! ' });
      await save();
      expect(el.querySelector('[data-testid="field-error"]')?.textContent).toContain('Enter a value with at least one letter or number.');
      expect(service.editTagCategory).not.toHaveBeenCalled();
    });

    it('sends no rules when none are set, and says what that means', async () => {
      const { dialog, save, hint } = await open();
      expect(hint('tag-category-types')).toBe('Leave empty to allow every taggable item type.');
      expect(hint('tag-category-values')).toContain('Leave empty to allow any value.');
      dialog.form.controls.name.setValue('Area');
      await save();
      expect(service.editTagCategory).toHaveBeenCalledWith(expect.objectContaining(
        { exclusive: false, color: null, allowedEntityTypes: [], values: [] }));
    });

    it('needs a name with a letter or a number', async () => {
      const { dialog, el, save } = await open();
      dialog.form.controls.name.setValue(' -- ');
      await save();
      expect(service.editTagCategory).not.toHaveBeenCalled();
      expect(el.querySelector('#tag-category-name')?.getAttribute('aria-invalid')).toBe('true');
      expect(el.querySelector('[data-testid="field-error"]')?.textContent).toContain('at least one letter or number');
      await expectNoAxeViolations(el);
    });

    it("refuses a name that is taken, which would change that category's rules", async () => {
      const { dialog, save, text } = await open();
      dialog.form.controls.name.setValue('Priority');
      await save();
      expect(text('tag-category-dialog-error')).toContain('There is already a category priority.');
      expect(service.editTagCategory).not.toHaveBeenCalled();
    });

    it('changes the rules of a category, with the choices it has kept, and never its name', async () => {
      const { dialog, el, save, hint } = await open(PRIORITY);
      expect(el.querySelector<HTMLInputElement>('#tag-category-name')!.readOnly).toBe(true);
      expect(hint('tag-category-name')).toContain('keeps its name');
      expect(dialog.types().map(t => t.label)).toContain('Widget');
      expect(dialog.colors().at(-1)).toEqual({ value: 'rebeccapurple', label: 'rebeccapurple' });
      dialog.form.controls.exclusive.setValue(false);
      await save();
      expect(service.editTagCategory).toHaveBeenCalledWith({ categoryId: 1, projectName: null, name: 'priority', exclusive: false,
        color: 'rebeccapurple', allowedEntityTypes: ['UseCase', 'Goal', 'Widget'], values: ['low', 'high'] });
    });

    it('puts the focus back on the button of the category that was edited, once the rows are new', async () => {
      const page = await open(PRIORITY);
      document.body.appendChild(page.fixture.nativeElement);
      try {
        // The server gives new objects each time, so the table makes the rows again.
        service.getTypedCategories.mockResolvedValue([{ ...WORKFLOW }, { ...PRIORITY }]);
        await page.save();
        await vi.waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Actions for priority'));
      } finally {
        page.fixture.nativeElement.remove();
      }
    });

    it('stays open with the reason when the server refuses it, and cannot be closed while it saves', async () => {
      let answer!: (result: unknown) => void;
      service.editTagCategory.mockReturnValue(new Promise(resolve => { answer = resolve; }));
      const { dialog, el, settle, text, comp } = await open();
      dialog.form.controls.name.setValue('Area');
      const saving = dialog.save();
      void dialog.save();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(comp.dialog()).not.toBeNull();
      answer({ success: false, error: 'Requires role: SystemAdminUserRole' });
      await saving;
      await settle();
      expect(service.editTagCategory).toHaveBeenCalledTimes(1);
      expect(text('tag-category-dialog-error')).toBe('Requires role: SystemAdminUserRole');
      expect(el.isConnected).toBe(true);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(comp.dialog()).toBeNull();
    });
  });
});
