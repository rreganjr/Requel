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
