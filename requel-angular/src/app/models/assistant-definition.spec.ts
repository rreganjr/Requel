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
import {
  ProjectDefinitionDto, definitionLayer, definitionsPath, isImportKind, kindLabel,
} from './assistant-definition';

describe('assistant definition kinds', () => {
  it('labels each kind as the Assistants panel heads it', () => {
    expect(kindLabel('REVIEW')).toBe('AI review');
    expect(kindLabel('POLICY')).toBe('Policies');
    expect(kindLabel('CORPUS')).toBe('Corpus analysis');
    expect(kindLabel('EXTRACT')).toBe('Document import');
    expect(kindLabel('PROPOSE')).toBe('Drafting from an idea');
  });

  it('treats extraction and #511 proposal as the kinds that run on an import session', () => {
    expect(isImportKind('EXTRACT')).toBe(true);
    expect(isImportKind('PROPOSE')).toBe(true);
    expect(isImportKind('REVIEW')).toBe(false);
  });
});

function d(over: Partial<ProjectDefinitionDto>): ProjectDefinitionDto {
  return {
    key: 'k', displayName: 'K', kind: 'REVIEW', taskType: 'REQUIREMENTS_REVIEW', scope: [],
    contextProviders: ['entity'], contextBudgets: {}, instructions: '', vocabulary: [],
    localOnly: false, source: 'BUNDLED', version: 3, forkedFromVersion: null, bundledVersion: 3,
    lockVersion: 0, inEffectFor: [], enabled: true, organizationVersion: null,
    forkedFromSource: null, ...over,
  };
}

describe('definition layers (#370)', () => {
  it('routes a scope to its definitions', () => {
    expect(definitionsPath({ kind: 'project', name: 'P' })).toEqual(['/projects', 'P', 'definitions']);
    expect(definitionsPath({ kind: 'organization', name: 'O' }))
      .toEqual(['/organizations', 'O', 'definitions']);
  });

  it('in a project: bundled and the organization\'s are customized, its own copies revert, its own keys delete', () => {
    expect(definitionLayer(d({}), 'project')).toMatchObject({ label: 'Bundled', writable: false });
    expect(definitionLayer(d({ source: 'ORGANIZATION', bundledVersion: null, organizationVersion: 2 }),
      'project')).toMatchObject({ label: 'Organization', writable: false, hasBelow: false });
    const ofOrganization = definitionLayer(d({ source: 'PROJECT', forkedFromVersion: 2,
      forkedFromSource: 'ORGANIZATION', organizationVersion: 2, lockVersion: 4 }), 'project');
    expect(ofOrganization).toMatchObject({ label: 'Customized from the organization\'s', writable: true,
      hasBelow: true, below: 'the organization\'s definition', note: null });
    expect(definitionLayer(d({ source: 'PROJECT', bundledVersion: null, forkedFromVersion: null }),
      'project')).toMatchObject({ label: 'This project\'s', hasBelow: false, below: null });
  });

  it('says when the layer below a copy moved on or changed', () => {
    expect(definitionLayer(d({ source: 'PROJECT', forkedFromVersion: 1, forkedFromSource: 'BUNDLED' }),
      'project').note).toBe('Bundled v3 is newer');
    expect(definitionLayer(d({ source: 'PROJECT', forkedFromVersion: 2, forkedFromSource: 'ORGANIZATION',
      organizationVersion: 4 }), 'project').note).toBe('Organization v4 is newer');
    expect(definitionLayer(d({ source: 'PROJECT', forkedFromVersion: 3, forkedFromSource: 'BUNDLED',
      organizationVersion: 1 }), 'project').note).toContain('organization now customizes this');
    expect(definitionLayer(d({ source: 'PROJECT', forkedFromVersion: 2, forkedFromSource: 'ORGANIZATION',
      bundledVersion: null }), 'project').note).toContain('no longer has');
    // a copy made before #370 records no layer: it came from the bundled one
    expect(definitionLayer(d({ source: 'PROJECT', forkedFromVersion: 1 }), 'project').note)
      .toBe('Bundled v3 is newer');
  });

  it('in an organization: its own rows are written, bundled ones customized', () => {
    expect(definitionLayer(d({}), 'organization')).toMatchObject({ label: 'Bundled', writable: false });
    expect(definitionLayer(d({ source: 'ORGANIZATION', forkedFromVersion: 3, forkedFromSource: 'BUNDLED' }),
      'organization')).toMatchObject({ label: 'Customized', writable: true, hasBelow: true,
      below: 'the bundled definition' });
    expect(definitionLayer(d({ source: 'ORGANIZATION', bundledVersion: null }), 'organization'))
      .toMatchObject({ label: 'This organization\'s', hasBelow: false });
  });
});
