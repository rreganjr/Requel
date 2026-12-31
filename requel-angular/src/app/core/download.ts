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
 * How long a download's object URL is kept. Revoking it at once is a common bug: the browser starts
 * the download before it has copied the blob, and the saved file comes out empty.
 */
const REVOKE_AFTER_MS = 60_000;

/** The stem with everything but letters, digits, dot, dash and underscore turned into `_`. */
export function safeFileStem(stem: string): string {
  return stem.replace(/[^a-zA-Z0-9._-]/g, '_');
}

/** Saves a blob already in memory as a file, through a link the user never sees. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Saves a project's XML export under the project's name. */
export function saveProjectXml(blob: Blob, projectName: string): void {
  saveBlob(blob, `${safeFileStem(projectName)}.xml`);
}
