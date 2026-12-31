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
import { inject, signal } from '@angular/core';
import { DomainService } from '../../core/domain.service';
import { isNotFound } from '../../core/http-errors';
import { DomainDto } from '../../models/domain';

/**
 * #644: a domain being previewed, read by its key: the catalog, the new-project wizard and Project
 * Domains each show one. Create it where `inject()` works.
 */
export class DomainRead {
  private readonly service = inject(DomainService);
  readonly domain = signal<DomainDto | null>(null);
  readonly error = signal<string | null>(null);
  /** The server has no domain with the key, so asking again won't help. */
  readonly missing = signal(false);
  /** Only the answer to the last read counts. */
  private latest = 0;

  /** Keeps the domain shown until the answer, so reading a new version doesn't blank the page. */
  async load(key: string): Promise<void> {
    const read = ++this.latest;
    this.error.set(null);
    this.missing.set(false);
    if (this.domain()?.key !== key) this.domain.set(null);
    try {
      const domain = await this.service.get(key);
      if (read === this.latest) this.domain.set(domain);
    } catch (e) {
      if (read !== this.latest) return;
      this.domain.set(null);
      this.missing.set(isNotFound(e));
      this.error.set(isNotFound(e) ? `No domain has the key "${key}".` : 'Failed to load the domain.');
    }
  }
}
