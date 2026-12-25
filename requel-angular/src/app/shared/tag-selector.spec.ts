import { render, screen } from '@testing-library/angular';
import { MessageService } from '@openng/optimus-ui/api';
import { TagSelectorComponent } from './tag-selector';
import { TagService } from '../core/tag.service';

describe('TagSelectorComponent', () => {
  let tagServiceMock: {
    getTagsOnEntity: ReturnType<typeof vi.fn>;
    getTagsForProject: ReturnType<typeof vi.fn>;
    getCategories: ReturnType<typeof vi.fn>;
    getTypedCategories: ReturnType<typeof vi.fn>;
    editTag: ReturnType<typeof vi.fn>;
    assignTag: ReturnType<typeof vi.fn>;
    unassignTag: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: { add: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    tagServiceMock = {
      getTagsOnEntity: vi.fn().mockResolvedValue([]),
      getTagsForProject: vi.fn().mockResolvedValue([]),
      getCategories: vi.fn().mockResolvedValue([]),
      getTypedCategories: vi.fn().mockResolvedValue([]),
      editTag: vi.fn().mockResolvedValue({ success: true, entity: { id: 5 } }),
      assignTag: vi.fn().mockResolvedValue({ success: true }),
      unassignTag: vi.fn().mockResolvedValue({ success: true }),
    };
    messageServiceMock = { add: vi.fn() };
  });

  function providers() {
    return [
      { provide: TagService, useValue: tagServiceMock },
      { provide: MessageService, useValue: messageServiceMock },
    ];
  }

  it('shows "No tags." when the entity has none', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: false }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('No tags.')).toBeInTheDocument();
  });

  it('loads assigned tags when entityId is provided', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 42, canEdit: false }
    });
    await fixture.whenStable();
    expect(tagServiceMock.getTagsOnEntity).toHaveBeenCalledWith('Goal', 42);
  });

  it('does not load when entityId is null', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: null, canEdit: false }
    });
    await fixture.whenStable();
    expect(tagServiceMock.getTagsOnEntity).not.toHaveBeenCalled();
  });

  it('hides the Add Tag control when canEdit is false', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: false }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.queryByText('Add Tag')).not.toBeInTheDocument();
  });

  it('shows the Add Tag control when canEdit is true', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: true }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('Add Tag')).toBeInTheDocument();
  });

  it('renders a chip labeled "category=value" for an assigned namespaced tag', async () => {
    tagServiceMock.getTagsOnEntity.mockResolvedValue([
      { id: 1, version: 1, category: 'type', value: 'business-rule', projectId: 9,
        color: null, createdBy: 'admin' }
    ]);
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: true }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('type=business-rule')).toBeInTheDocument();
  });

  it('exposes a contextful accessible name on the tag remove button', async () => {
    tagServiceMock.getTagsOnEntity.mockResolvedValue([
      { id: 1, version: 1, category: 'type', value: 'business-rule', projectId: 9,
        color: null, createdBy: 'admin' }
    ]);
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: true }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const btn = screen.getByRole('button', { name: 'Remove tag type=business-rule' });
    expect(btn.tagName).toBe('BUTTON');
  });

  it('addTag() creates then assigns a tag and clears the inputs', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: true }
    });
    await fixture.whenStable();
    const comp = fixture.componentInstance as TagSelectorComponent;
    comp.addForm.controls.category.setValue('type');
    comp.addForm.controls.value.setValue('performance');
    await comp.addTag();
    expect(tagServiceMock.editTag).toHaveBeenCalledWith('proj1', 'type', 'performance');
    expect(tagServiceMock.assignTag).toHaveBeenCalledWith(5, 'Goal', 1);
    expect(comp.addForm.controls.value.value).toBe('');
    expect(comp.addForm.controls.category.value).toBe('');
  });

  it('addTag() with a blank value shows a required message and does not call the service', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: true }
    });
    await fixture.whenStable();
    const comp = fixture.componentInstance as TagSelectorComponent;
    comp.addForm.controls.value.setValue('   ');
    await comp.addTag();
    fixture.detectChanges();
    expect(tagServiceMock.editTag).not.toHaveBeenCalled();
    const input = screen.getByTestId('tag-value-input');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('tag-value-error-1');
    const err = screen.getByTestId('tag-value-error');
    expect(err.textContent).toContain('Value is required.');
    expect(err.getAttribute('role')).toBe('alert');
    expect(err.id).toBe('tag-value-error-1');
  });

  it('chipColor falls back to the category colour when the tag has none', async () => {
    tagServiceMock.getTypedCategories.mockResolvedValue([
      { id: 9, version: 1, projectId: 9, name: 'type', exclusive: false, color: '#abcdef',
        allowedEntityTypes: [], values: [] }
    ]);
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: true }
    });
    await fixture.whenStable();
    const comp = fixture.componentInstance as TagSelectorComponent;
    const color = comp.chipColor({
      id: 1, version: 1, category: 'type', value: 'x', projectId: 9, color: null, createdBy: null
    });
    expect(color).toBe('#abcdef');
  });

  it('as a strip shows the tags, and what changes them only after Manage tags (#627)', async () => {
    tagServiceMock.getTagsOnEntity.mockResolvedValue([
      { id: 1, version: 1, category: null, value: 'Fares', projectId: 9, color: null, createdBy: 'admin' }
    ]);
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: true, strip: true }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('Fares')).toBeInTheDocument();
    expect(screen.queryByTestId('tag-remove')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tag-add-form')).not.toBeInTheDocument();

    const manage = screen.getByRole('button', { name: 'Manage tags' });
    expect(manage).toHaveAttribute('aria-expanded', 'false');
    manage.click();
    fixture.detectChanges();
    expect(screen.getByTestId('tag-remove')).toBeInTheDocument();
    expect(screen.getByTestId('tag-add-form')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-expanded', 'true');

    screen.getByRole('button', { name: 'Done' }).click();
    fixture.detectChanges();
    expect(screen.queryByTestId('tag-add-form')).not.toBeInTheDocument();
  });

  it('as a strip has nothing to manage for someone who cannot edit (#627)', async () => {
    const { fixture } = await render(TagSelectorComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1, canEdit: false, strip: true }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('No tags.')).toBeInTheDocument();
    expect(screen.queryByTestId('tag-manage')).not.toBeInTheDocument();
  });
});
