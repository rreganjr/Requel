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
export interface ReportGeneratorDto {
  id: number;
  version: number;
  name: string;
  /** XSLT stylesheet — included in detail view, null in list view */
  text: string | null;
  createdBy: string | null;
  /**
   * #275: the bundled generator this one renders ("project-html", "ticket-markdown"), absent for
   * one whose own text is the template. Saving new text detaches it.
   */
  builtinKey?: string | null;
  /**
   * #496: the parameters a run takes (the template's xsl:params, except projectVersion), e.g.
   * ["tag"] for the Gherkin generator. Empty or absent for none.
   */
  parameters?: string[] | null;
  /** #648: the key the report is cited and linked by, such as RP-7Q2K9M. */
  entityKey?: string | null;
}

/** #636: what a bundled report produces. */
export interface BundledReport {
  description: string;
  /** As the server's file name ends; the downloaded name always comes from the response. */
  extension: string;
  icon: string;
}

/** #636: the bundled reports by {@link ReportGeneratorDto.builtinKey}, which a rename leaves as it is. */
const BUNDLED_REPORTS: Readonly<Record<string, BundledReport>> = {
  'project-html': { description: 'A browsable specification of the project.', extension: '.html', icon: 'pi pi-globe' },
  'ticket-markdown': { description: 'Project requirements formatted for a ticket.', extension: '.md', icon: 'pi pi-file-edit' },
  gherkin: { description: 'Use cases and scenarios as Gherkin.', extension: '.feature', icon: 'pi pi-code' },
  reqif: { description: 'Requirements for another modeling or requirements tool.', extension: '.reqif', icon: 'pi pi-share-alt' },
  'requirements-ears': { description: 'User stories with structured acceptance criteria.', extension: '.md', icon: 'pi pi-file' },
  'agents-md': { description: 'What a coding agent should know about the project.', extension: '.md', icon: 'pi pi-sparkles' },
  'structurizr-dsl': { description: "The project's C4 model as code.", extension: '.dsl', icon: 'pi pi-sitemap' },
  'design-md': { description: 'The solution model as a design document.', extension: '.md', icon: 'pi pi-objects-column' },
  'tasks-md': { description: 'Implementation tasks for each use case, in the order to build them.', extension: '.md', icon: 'pi pi-list-check' },
};

/** What a report produces, or null for a template of the project's own: only its output says. */
export function bundledReport(report: Pick<ReportGeneratorDto, 'builtinKey'>): BundledReport | null {
  return (report.builtinKey && BUNDLED_REPORTS[report.builtinKey]) || null;
}

export function reportIcon(report: Pick<ReportGeneratorDto, 'builtinKey'>): string {
  return bundledReport(report)?.icon ?? 'pi pi-file';
}

/** Whether a run asks for anything first. */
export function hasParameters(report: Pick<ReportGeneratorDto, 'parameters'>): boolean {
  return !!report.parameters?.length;
}

/** #636: one of a report's parameters, for the run drawer. */
export interface ReportParameter {
  /** As the template declares it and the run sends it. */
  name: string;
  label: string;
  hint: string;
  /** What a run without a value uses. */
  blank: string;
}

/** The parameters a report asks for; a template's own go by the names it declares them with. */
export function reportParameters(report: Pick<ReportGeneratorDto, 'builtinKey' | 'parameters'>): ReportParameter[] {
  return (report.parameters ?? []).map(name => report.builtinKey === 'gherkin' && name === 'tag'
    ? { name, label: 'Use case tag', blank: 'All use cases',
        hint: 'Leave blank to include all use cases. You can enter a tag with or without its category.' }
    : { name, label: name, blank: "The template's default", hint: "Leave blank to use the template's default." });
}

const FILE_KINDS: Readonly<Record<string, string>> = {
  html: 'Web page', md: 'Markdown file', feature: 'Gherkin feature file', reqif: 'ReqIF file', dsl: 'Structurizr DSL file',
  txt: 'Text file', xml: 'XML file',
};

/** What sort of file a generated report is, from its name. */
export function fileKind(fileName: string): string {
  const extension = /\.([^.]+)$/.exec(fileName)?.[1].toLowerCase();
  return !extension ? 'File' : FILE_KINDS[extension] ?? `${extension.toUpperCase()} file`;
}
