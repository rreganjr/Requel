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
import { ProjectDefinitionDto } from '../../../models/assistant-definition';
import { ProjectAssistantDto } from '../../../models/project-assistant';

/** Checks as the server lists them: three automatic, one of them off, and one of each on-demand kind. */
export function assistants(): ProjectAssistantDto[] {
  const check = (assistantId: string, displayName: string, enabled = true): ProjectAssistantDto =>
    ({ assistantId, displayName, enabled, group: 'Lexical checks', automatic: true, description: `About ${displayName}.` });
  const onDemand = (assistantId: string, displayName: string, group: string): ProjectAssistantDto =>
    ({ assistantId, displayName, enabled: true, group, automatic: false, description: null });
  return [check('legacy-lexical', 'Spelling'), check('legacy-lexical-vague-word', 'Vague words'),
    check('legacy-lexical-complexity', 'Complex sentences', false),
    onDemand('ai-policy-terminology', 'Terminology', 'Policies'),
    onDemand('ai-review-goal', 'AI goal review', 'AI review'),
    onDemand('ai-corpus', 'AI consistency review', 'Consistency review')];
}

export function definition(over: Partial<ProjectDefinitionDto> = {}): ProjectDefinitionDto {
  return {
    key: 'ai-review-goal', displayName: 'AI goal review', kind: 'REVIEW', taskType: 'REQUIREMENTS_REVIEW', scope: ['Goal'],
    contextProviders: ['entity'], contextBudgets: {}, instructions: 'Review the goal for a clear outcome.',
    vocabulary: [{ type: 'UNCLEAR', description: 'unclear', category: 'quality' }], localOnly: false, source: 'BUNDLED',
    version: 2, forkedFromVersion: null, bundledVersion: 2, lockVersion: 0, inEffectFor: ['Goal'], enabled: true,
    organizationVersion: null, forkedFromSource: null, ...over,
  };
}

/** A project's copy of the organization's version 3, which has moved on to version 4. */
export function override(over: Partial<ProjectDefinitionDto> = {}): ProjectDefinitionDto {
  return definition({ key: 'ai-review-usecase', displayName: 'AI use case review', scope: ['UseCase'], inEffectFor: ['UseCase'],
    source: 'PROJECT', version: 5, forkedFromVersion: 3, forkedFromSource: 'ORGANIZATION', organizationVersion: 4,
    lockVersion: 7, ...over });
}

export const settle = () => new Promise(resolve => setTimeout(resolve, 0));
