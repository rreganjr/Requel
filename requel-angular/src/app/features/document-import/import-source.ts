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
import { ImportAvailabilityDto } from '../../models/document-import';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';

/** #563: the file extensions of each media type an import accepts. */
const EXTENSIONS: Record<string, string[]> = {
  'text/markdown': ['.md', '.markdown'],
  'text/plain': ['.txt'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/pdf': ['.pdf'],
};

/** #563: the file input's accept list for the media types the server reads. */
export function acceptFor(mediaTypes: string[]): string {
  return mediaTypes.flatMap(type => [...(EXTENSIONS[type] ?? []), type]).join(',');
}

/** #563: the extensions an upload may have, for the hint beside the button. */
export function fileTypes(mediaTypes: string[]): string {
  return mediaTypes.flatMap(type => EXTENSIONS[type]?.slice(0, 1) ?? []).join(', ');
}

/** Cut to {@code max} characters, the ellipsis included, at a word boundary where there is one. */
function cut(line: string, max: number): string {
  if (line.length <= max) return line;
  const space = line.lastIndexOf(' ', max - 1);
  return line.slice(0, space > max / 2 ? space : max - 1).trim() + '…';
}

/** #511: the title of an idea left untitled: its first line with text in it, cut to {@code max}. */
export function ideaTitle(idea: string, max = 80): string {
  return cut((idea ?? '').split(/\r?\n/).map(line => line.trim()).find(Boolean) ?? '', max);
}

/** #619: a file's name without its extension: the source title, and a new project's name. */
export function titleFromFile(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return cut((dot > 0 ? fileName.slice(0, dot) : fileName).trim(), ARTIFACT_NAME_MAX_LENGTH);
}

/**
 * #619: the project details an idea suggests: its first line as the name and the rest as the
 * description. One line, or a first line too long to be a name whole, is kept as the description too.
 */
export function detailsFromIdea(idea: string): { name: string; description: string } {
  const text = (idea ?? '').trim();
  const first = text.split(/\r?\n/)[0]?.trim() ?? '';
  const rest = text.slice(text.split(/\r?\n/)[0]?.length ?? 0).trim();
  const name = cut(first, ARTIFACT_NAME_MAX_LENGTH);
  return { name, description: rest && name === first ? rest : text };
}

/** #619: why the server would refuse the file, checked before anything is sent; null when it wouldn't. */
export function fileProblem(file: File, limits: ImportAvailabilityDto): string | null {
  const name = file.name.toLowerCase();
  const extensions = limits.mediaTypes.flatMap(type => EXTENSIONS[type] ?? []);
  if (extensions.length > 0 && !extensions.some(ext => name.endsWith(ext))) {
    return `Requel can't read this type of file. Choose one of these: ${fileTypes(limits.mediaTypes)}.`;
  }
  if (file.size === 0) return 'The file is empty.';
  if (limits.maxUploadBytes > 0 && file.size > limits.maxUploadBytes) {
    return `The file is too large. The limit is ${Math.round(limits.maxUploadBytes / 104857.6) / 10} MB.`;
  }
  return null;
}
