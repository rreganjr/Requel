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
import { CommandService } from './command.service';
import { CommandResult } from '../models/command';
import { ReviewableType, ReviewedEntity } from '../models/review';

/**
 * #501: the review commands. Each returns the entity's own DTO (a GoalDto for a goal, ...), from
 * which an editor takes the new version and review status.
 */
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly commandService = inject(CommandService);

  /** Draft ↔ In review. Needs Edit on the type. */
  setStatus(projectName: string, entityType: ReviewableType, entityId: number,
            version: number | null, status: 'Draft' | 'InReview'): Promise<CommandResult<ReviewedEntity>> {
    return this.commandService.execute<ReviewedEntity>('SetReviewStatus',
      this.input(projectName, entityType, entityId, version, { status }));
  }

  /** Approve (or re-approve) as it now reads. Needs Approve on the type. */
  approve(projectName: string, entityType: ReviewableType, entityId: number,
          version: number | null): Promise<CommandResult<ReviewedEntity>> {
    return this.commandService.execute<ReviewedEntity>('Approve',
      this.input(projectName, entityType, entityId, version));
  }

  /** Back to Draft with no approval. Needs Approve on the type. */
  revoke(projectName: string, entityType: ReviewableType, entityId: number,
         version: number | null): Promise<CommandResult<ReviewedEntity>> {
    return this.commandService.execute<ReviewedEntity>('RevokeApproval',
      this.input(projectName, entityType, entityId, version));
  }

  private input(projectName: string, entityType: ReviewableType, entityId: number,
                version: number | null, extra: Record<string, unknown> = {}): Record<string, unknown> {
    const input: Record<string, unknown> = { projectName, entityType, entityId, ...extra };
    if (version != null) input['version'] = version;
    return input;
  }
}
