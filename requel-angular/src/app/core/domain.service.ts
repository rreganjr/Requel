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
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DomainDto, DomainSummaryDto } from '../models/domain';

/** #514: domains, browse-only. Loading one is the LoadDomain command (SystemAdmin, REST and CLI). */
@Injectable({ providedIn: 'root' })
export class DomainService {
  private readonly http = inject(HttpClient);

  /** By name. */
  list(): Promise<DomainSummaryDto[]> {
    return firstValueFrom(this.http.get<DomainSummaryDto[]>('/api/domains'));
  }

  get(key: string): Promise<DomainDto> {
    return firstValueFrom(this.http.get<DomainDto>(`/api/domains/${encodeURIComponent(key)}`));
  }
}
