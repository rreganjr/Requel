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
import { provideRouter, Router } from '@angular/router';
import { GlobalTagsComponent } from './global-tags';
import { TagService } from '../../core/tag.service';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';
import { FakeListRoute } from '../../shared/testing/list-route';

const tag = (id: number, category: string | null, value: string, createdBy = 'Maya Chen [maya.chen]') =>
  ({ id, version: 1, category, value, projectId: null, color: null, createdBy });
const TAGS = [tag(1, 'priority', 'high'), tag(2, 'priority', 'low'), tag(3, 'workflow', 'pilot', 'Nina Patel [nina.patel]'), tag(4, null, 'needs-review')];
const PRIORITY = { id: 1, version: 1, projectId: null, name: 'priority', exclusive: true, color: null, allowedEntityTypes: [],
  values: ['low', 'high', 'medium'] };

describe('GlobalTagsComponent', () => {
  let service: Record<'getTagsForProject' | 'getTypedCategories' | 'editTag' | 'deleteTag', ReturnType<typeof vi.fn>>;
  let route: FakeListRoute;

  beforeEach(() => {
    service = {
      getTagsForProject: vi.fn().mockResolvedValue(TAGS),
      getTypedCategories: vi.fn().mockResolvedValue([PRIORITY]),
      editTag: vi.fn().mockResolvedValue({ success: true, entity: tag(5, null, 'x') }),
      deleteTag: vi.fn().mockResolvedValue({ success: true }),
    };
  });

  async function render(query = {}) {
    route = new FakeListRoute(query, '');
    TestBed.configureTestingModule({
      imports: [GlobalTagsComponent],
      providers: [provideRouter([]), route.provider, { provide: TagService, useValue: service },
        { provide: MessageService, useValue: { add: vi.fn() } }],
    });
    route.follow(TestBed.inject(Router));
    const fixture = TestBed.createComponent(GlobalTagsComponent);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, settle, comp: fixture.componentInstance,
      rows: () => Array.from(el.querySelectorAll('[data-testid="global-tag-name"]')).map(t => t.textContent) };
  }

  it('is the first tab of Tags, and lists the global tags with who added each', async () => {
    const { el, rows } = await render();
    expect(el.querySelector('h1')?.textContent).toBe('Tags');
    expect(el.querySelector('[data-testid="tags-tab-tags"]')?.getAttribute('aria-current')).toBe('page');
    expect(el.querySelector('[data-testid="tags-tab-categories"]')?.getAttribute('href')).toBe('/tag-categories');
    expect(service.getTagsForProject).toHaveBeenCalledWith();
    expect(rows()).toEqual(['needs-review', 'priority=high', 'priority=low', 'workflow=pilot']);
    expect(el.querySelector('tbody')?.textContent).toContain('Nina Patel');
    expect(el.querySelector('tbody')?.textContent).not.toContain('[nina.patel]');
    await expectNoAxeViolations(el, ['p-confirmdialog']);
  });

  it('filters by category, tags without one included', async () => {
    const { comp, rows, settle } = await render({ category: 'priority' });
    expect(rows()).toEqual(['priority=high', 'priority=low']);
    expect(comp.categories().map(c => c.label)).toEqual(['All categories', 'priority', 'workflow', 'No category']);
    comp.list.set({ category: comp.categories()[3].value });
    await settle();
    expect(rows()).toEqual(['needs-review']);
    comp.list.set({ category: null });
    comp.list.setQuery('nina');
    await settle();
    expect(rows()).toEqual(['workflow=pilot']);
  });

  it('asks before a delete, which reaches every project', async () => {
    const { fixture, comp } = await render();
    const confirm = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm').mockReturnThis();
    comp.askDelete(comp.tags()[0]);
    expect(service.deleteTag).not.toHaveBeenCalled();
    const asked = confirm.mock.calls[0][0];
    expect(asked.message).toContain('priority=high is removed from every item that has it, in every project.');
    asked.accept!();
    await fixture.whenStable();
    expect(service.deleteTag).toHaveBeenCalledWith(1);
    expect(service.getTagsForProject).toHaveBeenCalledTimes(2);
  });

  it('says why a delete failed, and keeps the list', async () => {
    service.deleteTag.mockResolvedValue({ success: false, error: 'Requires role: SystemAdminUserRole' });
    const { comp, el, settle, rows } = await render();
    await comp.deleteTag(TAGS[0]);
    await settle();
    expect(el.querySelector('[data-testid="global-tags-error"]')?.textContent).toContain('Requires role');
    expect(rows()).toHaveLength(4);
  });

  it('says when the tags fail to load, but not when only the categories do', async () => {
    service.getTypedCategories.mockRejectedValue(new Error('boom'));
    const { el, rows, comp, settle } = await render();
    expect(rows()).toHaveLength(4);
    service.getTagsForProject.mockRejectedValue(new Error('boom'));
    await comp.load();
    await settle();
    expect(el.querySelector('[data-testid="global-tag-error"]')?.textContent).toContain('Failed to load global tags.');
  });

  describe('New global tag', () => {
    async function open() {
      const page = await render();
      page.el.querySelector<HTMLButtonElement>('[data-testid="global-tag-new"] button')!.click();
      await page.settle();
      const dialog = getOpenDialog()!;
      const type = async (id: string, text: string) => {
        const input = dialog.querySelector<HTMLInputElement>('#' + id)!;
        input.value = text;
        input.dispatchEvent(new Event('input'));
        await page.settle();
      };
      const create = async () => {
        dialog.querySelector<HTMLButtonElement>('[data-testid="global-tag-create"] button')!.click();
        await page.settle();
      };
      const hint = () => {
        const id = dialog.querySelector('#global-tag-value')!.getAttribute('aria-describedby')?.split(' ')[0];
        return dialog.querySelector('#' + id)?.textContent?.trim();
      };
      return { ...page, dialog, type, create, hint, text: (id: string) => dialog.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() };
    }

    it('shows what is saved, and creates it with no project', async () => {
      const { dialog, type, create, hint, comp } = await open();
      await expectNoAxeViolations(dialog);
      await type('global-tag-value', ' Business Rule ');
      expect(hint()).toBe('Saved as business-rule.');
      await create();
      expect(service.editTag).toHaveBeenCalledWith(null, null, 'business-rule');
      expect(comp.creating()).toBe(false);
      expect(service.getTagsForProject).toHaveBeenCalledTimes(2);
    });

    it('needs a letter or a number', async () => {
      const { dialog, type, create } = await open();
      await type('global-tag-value', ' !! ');
      await create();
      expect(dialog.querySelector('[data-testid="field-error"]')?.textContent).toContain('at least one letter or number');
      expect(service.editTag).not.toHaveBeenCalled();
      await expectNoAxeViolations(dialog);
    });

    it('takes only the values the category allows', async () => {
      const { type, create, text, hint } = await open();
      await type('global-tag-category', 'Priority');
      expect(hint()).toBe('priority allows only high, low, medium.');
      await type('global-tag-value', 'urgent');
      await create();
      expect(text('global-tag-dialog-error')).toBe('priority allows only high, low, medium.');
      await type('global-tag-value', 'Medium');
      await create();
      expect(service.editTag).toHaveBeenCalledWith(null, 'priority', 'medium');
    });

    it('refuses a tag there already is, which the server would give back as new', async () => {
      const { type, create, text } = await open();
      await type('global-tag-category', 'PRIORITY');
      await type('global-tag-value', 'High');
      await create();
      expect(text('global-tag-dialog-error')).toBe('There is already a global tag priority=high.');
      expect(service.editTag).not.toHaveBeenCalled();
    });

    it("keeps what was typed when the server refuses it", async () => {
      service.editTag.mockResolvedValue({ success: false, error: 'Validation failed',
        violations: [{ field: 'value', message: 'validation failed: Not allowed.' }] });
      const { dialog, type, create, text, comp } = await open();
      await type('global-tag-value', 'x');
      await create();
      expect(text('global-tag-dialog-error')).toBe('Not allowed.');
      expect(comp.creating()).toBe(true);
      expect(dialog.querySelector<HTMLInputElement>('#global-tag-value')!.value).toBe('x');
    });
  });
});
