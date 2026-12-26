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
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ReportGeneratorDto } from '../models/report';
import { CommandService } from './command.service';
import { AuthService } from './auth.service';
import { projectApiUrl } from './api-url';
import { saveBlob } from './download';
import { ItemRef } from '../shared/entity-routes';

/**
 * #275: a report run that failed. {@link serverMessage} is the server's reason when it gave one
 * (a 422 REPORT_FAILED names the reference a template could not resolve); callers show it and
 * fall back to their own wording when it is absent, e.g. a bare 500.
 */
export class ReportRunError extends Error {
  constructor(readonly status: number, readonly serverMessage: string | null) {
    super(serverMessage ?? `Report generation failed: ${status}`);
    this.name = 'ReportRunError';
  }
}

/** #636: a report as it was generated: the file and the name the server gave it. */
export interface GeneratedReport {
  blob: Blob;
  fileName: string;
}

/**
 * #636: why a run failed, for the user: the server's reason when it gave one, without the "Report X failed:"
 * it starts with, since the message is shown with its report.
 */
export function runFailure(error: unknown, reportName: string): string {
  if (!(error instanceof ReportRunError)) return "Requel didn't get an answer. Check your connection, then try again.";
  const reason = error.serverMessage;
  const prefix = `Report "${reportName}" failed: `;
  return !reason ? "The server didn't say why. Try again."
    : reason.startsWith(prefix) ? reason.slice(prefix.length) : reason;
}

/** #636: whether a page of this project is open, for a file that is ready after the page it was asked from was left. */
export function isInProject(router: Router, projectName: string): boolean {
  const [section, name] = router.parseUrl(router.url).root.children['primary']?.segments ?? [];
  return section?.path === 'projects' && name?.path === projectName;
}

@Injectable({ providedIn: 'root' })
export class ReportService {
  constructor(
    private http: HttpClient,
    private commandService: CommandService,
    private authService: AuthService
  ) {}

  listReports(projectName: string): Promise<ReportGeneratorDto[]> {
    return firstValueFrom(this.http.get<ReportGeneratorDto[]>(projectApiUrl(projectName, 'reports')));
  }

  getReport(projectName: string, reportId: ItemRef): Promise<ReportGeneratorDto> {
    return firstValueFrom(this.http.get<ReportGeneratorDto>(projectApiUrl(projectName, 'reports', reportId)));
  }

  saveReport(projectName: string, reportId: number | null, name: string, text: string) {
    return this.commandService.execute('EditReportGenerator', { projectName, reportId, name, text });
  }

  deleteReport(projectName: string, reportId: number) {
    return this.commandService.execute('DeleteReportGenerator', { projectName, reportId });
  }

  /**
   * Runs a report and gives back the file, without saving it. Uses native fetch with the Bearer token.
   *
   * #275: the file name (and so its extension — `.md` for the ticket generator, `.html` for the
   * HTML one) comes from the server's Content-Disposition. A failed run throws an Error carrying
   * the server's message ({@link ReportRunError}), e.g. the reference a template could not resolve.
   *
   * #496: `params` are the generator's own parameters (the Gherkin generator's `tag`); blank ones
   * are left off, so the generator's default applies.
   */
  async generate(projectName: string, report: Pick<ReportGeneratorDto, 'id' | 'name'>,
                 params: Record<string, string> = {}): Promise<GeneratedReport> {
    const token = this.authService.token();
    const url = projectApiUrl(projectName, 'reports', report.id, 'run') + ReportService.query(params);
    const response = await fetch(url, {
      headers: token ? { 'Authorization': `Bearer ${token}` } : {}
    });
    if (!response.ok) {
      throw new ReportRunError(response.status, await ReportService.failureMessage(response));
    }
    return { blob: await response.blob(),
      fileName: ReportService.fileName(response.headers.get('Content-Disposition'), report.name) };
  }

  /** #636: starts the browser's download of a report already generated. */
  save(report: GeneratedReport): void {
    saveBlob(report.blob, report.fileName);
  }

  /** #496: the non-blank parameters as a query string, "" for none. */
  static query(params: Record<string, string>): string {
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) {
      if (value != null && value.trim().length > 0) {
        search.append(name, value.trim());
      }
    }
    const text = search.toString();
    return text ? `?${text}` : '';
  }

  /** The Content-Disposition filename, else the report name as .html (the old behaviour). */
  static fileName(contentDisposition: string | null, reportName: string): string {
    const match = contentDisposition ? /filename="([^"]+)"/.exec(contentDisposition) : null;
    return match ? match[1] : reportName.replace(/[^a-zA-Z0-9._-]/g, '_') + '.html';
  }

  /** The server's error message (a 422 REPORT_FAILED names the cause), or null when it gave none. */
  static async failureMessage(response: Response): Promise<string | null> {
    try {
      const body = await response.json();
      if (body && typeof body.message === 'string' && body.message.length > 0) {
        return body.message;
      }
    } catch {
      // not JSON: fall through to the status
    }
    return null;
  }
}
