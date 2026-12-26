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
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AssistantDefinitionsService } from '../../core/assistant-definitions.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectDefinitionDto } from '../../models/assistant-definition';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { AssistantsPageComponent } from './assistants-page';
import { OrganizationDefinitionsComponent } from './organization-definitions';
import { definition, override, settle } from './testing/fixtures';

@Component({ template: '' })
class EditorStub {}

const OWN = definition({ key: 'house-style', displayName: 'House style', kind: 'POLICY', scope: [], source: 'PROJECT', version: 1,
  bundledVersion: null, lockVersion: 1, inEffectFor: [], enabled: false });
const IMPORT = definition({ key: 'extract', displayName: 'Extract requirements', kind: 'EXTRACT', inEffectFor: ['ImportSession'] });

describe('DefinitionListComponent (#264, #638)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let harness: RouterTestingHarness;

  async function open(url: string, list: ProjectDefinitionDto[] = [OWN, IMPORT, definition(), override()]) {
    service = {
      list: vi.fn().mockResolvedValue(list),
      fork: vi.fn().mockResolvedValue({ success: true }),
    };
    TestBed.configureTestingModule({ providers: [
      provideRouter([
        { path: 'projects/:name/assistants', component: AssistantsPageComponent },
        { path: 'projects/:name/definitions/:key', component: EditorStub },
        { path: 'organizations/:name/definitions', component: OrganizationDefinitionsComponent, data: { definitionScope: 'organization' } },
        { path: 'organizations/:name/definitions/:key', component: EditorStub },
      ]),
      { provide: AssistantDefinitionsService, useValue: service },
      { provide: PermissionService, useValue: { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: () => true } },
    ] });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await shown();
  }
  async function shown() {
    await settle();
    await settle();
    harness.detectChanges();
  }
  const at = (testid: string) => harness.routeNativeElement!.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const text = (testid: string) => at(testid)?.textContent?.trim().replace(/\s+/g, ' ');
  const names = () => [...harness.routeNativeElement!.querySelectorAll('.rq-item-link')].map(e => e.textContent!.trim());
  const PROJECT = '/projects/Harbor%20Transit/assistants?tab=definitions';

  it('shows each definition with its source, version, coverage and status', async () => {
    await open(PROJECT);
    expect(service['list']).toHaveBeenCalledWith({ kind: 'project', name: 'Harbor Transit' });
    expect(names()).toEqual(['AI goal review', 'AI use case review', 'House style', 'Extract requirements']);
    expect(text('definition-source-ai-review-goal')).toBe('Bundled v2');
    expect(text('definition-source-ai-review-usecase')).toBe('Project override v5');
    expect(text('definition-newer-ai-review-usecase')).toBe('Organization v4 available');
    expect(['ai-review-goal', 'house-style', 'extract'].map(key => text(`definition-status-${key}`))).toEqual(['On', 'Off', 'On demand']);
    const rows = [...harness.routeNativeElement!.querySelectorAll('[data-testid="definition-row"]')].map(r => r.textContent);
    expect(rows[1]).toContain('Use cases');
    expect(rows[2]).toContain('None while off');
    expect(rows[3]).toContain('Import sessions');
    await expectNoAxeViolations(harness.routeNativeElement!);
  });

  it('compares a copy, customizes what comes from below, and leaves the project\'s own to its page', async () => {
    await open(PROJECT);
    expect(at('definition-compare-ai-review-usecase')!.getAttribute('href'))
      .toBe('/projects/Harbor%20Transit/definitions/ai-review-usecase?view=compare');
    expect(at('definition-fork-ai-review-usecase')).toBeNull();
    expect(at('definition-fork-ai-review-goal')).not.toBeNull();
    expect(at('definition-fork-house-style')).toBeNull();
    expect(at('definition-compare-house-style')).toBeNull();
  });

  it('filters by kind and by text, in the URL', async () => {
    await open(`${PROJECT}&kind=REVIEW&q=case`);
    expect(names()).toEqual(['AI use case review']);
    expect(at('definitions-count')!.textContent).toContain('1');
    await harness.navigateByUrl(`${PROJECT}&kind=nonsense`);
    await shown();
    expect(names()).toHaveLength(4);
  });

  it('opens the copy it makes, with the way back to the list as it was', async () => {
    await open(`${PROJECT}&kind=REVIEW`);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    at('definition-fork-ai-review-goal')!.querySelector('button')!.click();
    await shown();
    expect(service['fork']).toHaveBeenCalledWith({ kind: 'project', name: 'Harbor Transit' }, 'ai-review-goal');
    expect(navigate).toHaveBeenCalledWith(['/projects', 'Harbor Transit', 'definitions', 'ai-review-goal'],
      { state: { listUrl: `${PROJECT}&kind=REVIEW` } });
  });

  it('says why a definition could not be customized and shows the list as it is now', async () => {
    await open(PROJECT);
    service['fork'].mockResolvedValue({ success: false, error: 'The project has already customized it.' });
    at('definition-fork-ai-review-goal')!.querySelector('button')!.click();
    await shown();
    expect(text('definitions-error')).toContain('already customized');
    expect(service['list']).toHaveBeenCalledTimes(2);
  });

  it('says when they could not be loaded, and when there are none', async () => {
    await open(PROJECT, []);
    expect(harness.routeNativeElement!.textContent).toContain('AI may be off on this server.');
    TestBed.resetTestingModule();
    await open(PROJECT);
    service['list'].mockRejectedValueOnce(new Error('down'));
    await harness.navigateByUrl('/projects/Other/assistants?tab=definitions');
    await shown();
    expect(text('definitions-error')).toContain('Failed to load the AI definitions.');
  });

  it('shows an organization\'s, without the switches its projects have (#370)', async () => {
    const copy = definition({ source: 'ORGANIZATION', version: 3, forkedFromVersion: 1, forkedFromSource: 'BUNDLED',
      organizationVersion: 3, lockVersion: 2, enabled: null });
    await open('/organizations/Acme/definitions', [copy, definition({ key: 'ai-review-story', displayName: 'Story', enabled: null })]);
    expect(service['list']).toHaveBeenCalledWith({ kind: 'organization', name: 'Acme' });
    expect(text('definitions-organization')).toContain('every project in Acme');
    expect(at('organization-definitions-back')!.getAttribute('href')).toBe('/organizations');
    expect(at('definitions-new')!.getAttribute('href')).toBe('/organizations/Acme/definitions/new');
    expect(text('definition-source-ai-review-goal')).toBe('Organization override v3');
    expect(text('definition-newer-ai-review-goal')).toBe('Bundled v2 available');
    expect(at('definition-status-ai-review-goal')).toBeNull();
    at('definition-fork-ai-review-story')!.querySelector('button')!.click();
    await shown();
    expect(TestBed.inject(Router).url).toBe('/organizations/Acme/definitions/ai-review-story');
  });
});
