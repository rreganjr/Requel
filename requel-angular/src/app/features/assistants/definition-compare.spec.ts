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
import { DefinitionScope, ProjectDefinitionDto } from '../../models/assistant-definition';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { DefinitionCompareComponent } from './definition-compare';
import { definition, override } from './testing/fixtures';

describe('DefinitionCompareComponent (#638)', () => {
  function render(current: ProjectDefinitionDto, target: ProjectDefinitionDto,
                  scope: DefinitionScope = { kind: 'project', name: 'Harbor Transit' }) {
    TestBed.configureTestingModule({ imports: [DefinitionCompareComponent] });
    const fixture = TestBed.createComponent(DefinitionCompareComponent);
    fixture.componentRef.setInput('definition', current);
    fixture.componentRef.setInput('target', target);
    fixture.componentRef.setInput('scope', scope);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const side = (key: 'current' | 'target') => el.querySelector<HTMLElement>(`[data-testid="compare-${key}"]`)!;
    const note = () => el.querySelector('[data-testid="definition-compare-note"]')!.textContent;
    return { el, side, note };
  }
  const target = (over: Partial<ProjectDefinitionDto> = {}) => override({ source: 'ORGANIZATION', version: 4, lockVersion: 0, ...over });

  it('says which is active, which a revert brings back, and where the copy came from', async () => {
    const { side, note, el } = render(override(), target());
    expect(note()).toBe('The project override was copied from organization v3. Organization v4 is now available.');
    expect(side('current').querySelector('header')!.textContent).toContain('Current definition for Harbor Transit');
    expect(side('current').querySelector('h2')!.textContent).toContain('v5');
    expect(side('target').querySelector('header')!.textContent).toContain('Definition used if this project reverts its override');
    expect(side('target').querySelector('h2')!.textContent).toContain('Organization');
    await expectNoAxeViolations(el);
  });

  it('marks the words and the settings that differ', () => {
    const { side, el } = render(override({ instructions: 'Check the fare result.', localOnly: true }),
      target({ instructions: 'Check the stated result.' }));
    const marked = (key: 'current' | 'target') => [...side(key).querySelectorAll('mark')].map(m => m.textContent!.trim());
    expect(marked('current')).toEqual(['fare']);
    expect(marked('target')).toEqual(['stated']);
    expect(side('current').querySelector('.instructions')!.textContent).toBe('Check the fare result.');
    const differs = [...side('target').querySelectorAll('.differs')];
    expect(differs).toHaveLength(1);
    expect(differs[0].textContent).toContain('Where it runs');
    expect(differs[0].textContent).toContain('differs');
    expect(el.querySelector('[data-testid="definition-compare-legend"]')!.textContent).toContain('differ between the two');
  });

  it('says when they are the same, and what naming no type means', () => {
    const { el, side } = render(override({ scope: [], vocabulary: [], contextProviders: [] }),
      target({ scope: [], vocabulary: [], contextProviders: [] }));
    expect(el.querySelector('[data-testid="definition-compare-legend"]')!.textContent).toBe('The two are the same.');
    expect(side('current').textContent).toContain('What no other definition covers');
    TestBed.resetTestingModule();
    const policy = render(override({ kind: 'POLICY', scope: [] }), target({ kind: 'POLICY', scope: [] }));
    expect(policy.side('current').textContent).toContain('Every item type');
  });

  it('explains a revert that goes to another layer than the one copied', () => {
    expect(render(override({ forkedFromSource: 'BUNDLED', forkedFromVersion: 2 }), target({ version: 1 })).note())
      .toBe('The project override was copied from bundled v2. A revert now brings organization v1 instead.');
  });

  it('says that one that is off stays off', () => {
    const { side } = render(override({ enabled: false }), target({ enabled: false }));
    expect(side('current').querySelector('header')!.textContent).toContain('switched off now');
    expect(side('target').querySelector('header')!.textContent).toContain('still switched off');
  });

  it('calls a lower version changed too, as after a revert and a new copy', () => {
    expect(render(override(), target({ version: 1 })).note()).toContain('Organization v1 is now available.');
  });

  it('compares an organization\'s copy with the bundled one', () => {
    const { note, side } = render(definition({ source: 'ORGANIZATION', forkedFromVersion: 2, forkedFromSource: 'BUNDLED' }),
      definition(), { kind: 'organization', name: 'Acme' });
    expect(note()).toBe('The organization override was copied from bundled v2. That is still its current version.');
    expect(side('current').querySelector('h2')!.textContent).toContain('Organization override');
    expect(side('target').querySelector('h2')!.textContent).toContain('Bundled');
  });
});
