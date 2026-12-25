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

/**
 * The paragraphs of an item's plain text, for a page to read in an `rq-prose` (#626, #627). A blank
 * line ends one; what is left, line breaks and indents included, shows as it was written.
 */
export function paragraphsOf(text: string | null | undefined): string[] {
  return (text ?? '').split(/\r?\n(?:[ \t]*\r?\n)+/).filter(paragraph => paragraph.trim());
}
