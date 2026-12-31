import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DraftTag, TagDraftComponent } from './tag-draft';
import { TagService } from '../core/tag.service';

describe('TagDraftComponent (#619)', () => {
  let fixture: ComponentFixture<TagDraftComponent>;
  let comp: TagDraftComponent;
  const category = (name: string, extra: object = {}) => ({ id: 1, version: 1, projectId: null, name, exclusive: false,
    color: null, allowedEntityTypes: [], values: [], ...extra });
  const service = { getTagsForProject: vi.fn(), getTypedCategories: vi.fn(), editTag: vi.fn(), assignTag: vi.fn() };

  async function open(tags: DraftTag[] = []): Promise<void> {
    TestBed.configureTestingModule({ imports: [TagDraftComponent], providers: [{ provide: TagService, useValue: service }] });
    fixture = TestBed.createComponent(TagDraftComponent);
    comp = fixture.componentInstance;
    fixture.componentRef.setInput('tags', tags);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const add = (text: string) => { comp.onText(text); return comp.addTyped(); };

  beforeEach(() => {
    Object.values(service).forEach(f => f.mockReset());
    service.getTagsForProject.mockResolvedValue([{ category: null, value: 'pilot' }]);
    service.getTypedCategories.mockResolvedValue([category('stage', { exclusive: true, values: ['alpha', 'beta'] }),
      category('risk', { allowedEntityTypes: ['Goal'], values: ['high'] })]);
  });

  it('keeps the tags without writing any', async () => {
    await open();
    expect(add(' pilot ')).toBe(true);
    expect(add('team=payments')).toBe(true);
    expect(comp.tags()).toEqual([{ category: null, value: 'pilot' }, { category: 'team', value: 'payments' }]);
    comp.remove(comp.tags()[0]);
    expect(comp.tags()).toEqual([{ category: 'team', value: 'payments' }]);
    expect(service.editTag).not.toHaveBeenCalled();
    expect(service.assignTag).not.toHaveBeenCalled();
  });

  it('holds one of each tag, and one tag of a category that allows one', async () => {
    await open([{ category: null, value: 'pilot' }]);
    add('Pilot');
    add('stage=alpha');
    add('Stage=beta');
    expect(comp.tags().map(t => comp.label(t))).toEqual(['Pilot', 'Stage=beta']);
  });

  it('refuses a tag with no value or no category, and a category not for projects', async () => {
    await open();
    expect(add('team=')).toBe(false);
    expect(add('=payments')).toBe(false);
    expect(add('risk=high')).toBe(false);
    expect(comp.problem()).toContain("can't be used on a project");
    expect(comp.tags()).toEqual([]);
    expect(add('   ')).toBe(true);
  });

  it('suggests the tags and values there are, but not the ones chosen or not for projects', async () => {
    await open([{ category: 'stage', value: 'alpha' }]);
    expect(comp.options()).toEqual(['pilot', 'stage=beta']);
  });

  it('works without suggestions when they cannot be read', async () => {
    service.getTagsForProject.mockRejectedValue(new Error('offline'));
    service.getTypedCategories.mockRejectedValue(new Error('offline'));
    await open();
    expect(comp.options()).toEqual([]);
    expect(add('pilot')).toBe(true);
  });
});
