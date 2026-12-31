import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { MessageService } from '@openng/optimus-ui/api';
import { ProjectEditorComponent } from './project-editor';
import { ProjectService } from '../../core/project.service';
import { UserService } from '../../core/user.service';
import { CommandService } from '../../core/command.service';
import { PermissionService } from '../../core/permission.service';
import { TagService } from '../../core/tag.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const PROJECT = { id: 9, version: 1, name: 'Tool library', description: null, organizationName: null };

// Creating a project has its own component and spec since #619 (new-project.a11y.spec.ts).
describe('ProjectEditorComponent accessibility', () => {
  it('has no axe-core violations, and keeps the ids the e2e page objects address', async () => {
    TestBed.configureTestingModule({
      imports: [ProjectEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ name: PROJECT.name })) } },
        { provide: ProjectService, useValue: { getProject: vi.fn().mockResolvedValue(PROJECT) } },
        { provide: UserService, useValue: { listOrganizations: vi.fn().mockResolvedValue([]) } },
        { provide: CommandService, useValue: { execute: vi.fn() } },
        { provide: PermissionService, useValue: {
            loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: vi.fn().mockReturnValue(true) } },
        { provide: TagService, useValue: {
            getTagsOnEntity: vi.fn().mockResolvedValue([]), getTagsForProject: vi.fn().mockResolvedValue([]),
            getCategories: vi.fn().mockResolvedValue([]), getTypedCategories: vi.fn().mockResolvedValue([]) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ProjectEditorComponent);
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 0));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    for (const id of ['name', 'description']) {
      expect(el.querySelector(`#${id}`), `missing #${id}`).not.toBeNull();
      expect(el.querySelector(`label[for="${id}"]`), `no <label for="${id}">`).not.toBeNull();
    }
    await expectNoAxeViolations(el);
  });
});
