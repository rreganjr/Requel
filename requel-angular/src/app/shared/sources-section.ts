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
import { ChangeDetectionStrategy, Component, Injector, Input, OnChanges, SimpleChanges, inject, signal }
  from '@angular/core';
import { DatePipe } from '@angular/common';
import { AppCardComponent } from './app-card';
import { AppTagComponent } from './app-tag';
import { ProvenanceService } from '../core/provenance.service';
import { DOMAIN_SOURCE_SYSTEM, EntitySourceLinkDto } from '../models/provenance';
import { DomainService } from '../core/domain.service';
import { DomainDto, DomainOptionDto, DomainQuestionDto } from '../models/domain';
import { RouterLink } from '@angular/router';

/**
 * The external sources an entity was built from (issue #272): system, external id, the fragment
 * it came from and when it was ingested, flagged when the source has moved on without it. Only a
 * URL locator is a link (opened in a new tab); a path is shown as text, since Requel never reads
 * it. Read-only, and hidden when the entity has no sources — most entities are written by hand.
 * Issue #273: each row says whether the entity was derived from the source or cites it, and a
 * citation has no ingest date or staleness, since nothing was read from it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-sources-section',
  standalone: true,
  imports: [AppCardComponent, AppTagComponent, DatePipe, RouterLink],
  template: `
    @if (links().length > 0) {
      <div data-testid="sources-section">
      <app-card title="Sources">
        <ul class="source-list">
          @for (link of links(); track link.id) {
            <li class="source-item" data-testid="source-row">
              <span class="source-relation" data-testid="source-relation">{{ relationLabel(link) }}</span>
              @if (domainLabel(link); as d) {
                <span class="source-domain" data-testid="source-domain"
                      [title]="link.source.system + ' ' + link.source.externalId + ' ' + (link.fragment ?? '')">
                  <a [routerLink]="['/domains', link.source.externalId]" data-testid="source-domain-link">{{ d.name }}</a>,
                  version {{ d.version }}: {{ d.option }}
                </span>
              } @else {
              <span class="source-system">{{ link.source.system }}</span>
              @if (link.source.locatorType === 'URL' && link.source.locator) {
                <a [href]="link.source.locator" target="_blank" rel="noopener noreferrer"
                   data-testid="source-link"
                   [attr.aria-label]="link.source.externalId + ' (opens in a new tab)'">
                  {{ link.source.externalId }} <i class="pi pi-external-link" aria-hidden="true"></i>
                </a>
              } @else {
                <span data-testid="source-id">{{ link.source.externalId }}</span>
              }
              @if (link.source.kind) {
                <app-tag data-testid="source-kind" [tone]="'neutral'" [label]="link.source.kind" />
              }
              @if (link.fragment) {
                <span class="source-fragment" data-testid="source-fragment">{{ link.fragment }}</span>
              }
              }
              @if (link.source.locatorType === 'PATH' && link.source.locator
                   && link.source.locator !== link.source.externalId) {
                <span class="source-path" data-testid="source-path">{{ link.source.locator }}</span>
              }
              @if (link.ingestedAt && !isCitation(link)) {
                <span class="source-date">ingested {{ link.ingestedAt | date: 'mediumDate' }}</span>
              }
              @if (link.notInLatestSource && !isCitation(link)) {
                <app-tag data-testid="source-stale" [tone]="'warning'" icon="pi pi-history"
                         label="Not in latest source"
                         title="The source has a newer version this part was not read from; it may have been removed upstream." />
              }
            </li>
          }
        </ul>
      </app-card>
      </div>
    }
    @if (loadError()) {
      <p class="source-error" role="status" data-testid="sources-error">{{ loadError() }}</p>
    }
  `,
  styles: [`
    .source-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
    .source-item { display: flex; align-items: baseline; gap: 0.5rem; flex-wrap: wrap; }
    .source-relation { font-size: 0.8rem; font-weight: 600; }
    .source-system { font-size: 0.75rem; text-transform: uppercase; color: var(--p-text-secondary-color); }
    .source-fragment { font-weight: 600; }
    .source-domain { font-size: 0.9rem; }
    .source-path, .source-date { font-size: 0.8rem; color: var(--p-text-secondary-color); }
    .source-error { font-size: 0.85rem; color: var(--p-text-secondary-color); font-style: italic; }
  `],
})
export class SourcesSectionComponent implements OnChanges {
  @Input() projectName = '';
  @Input() entityType = '';
  @Input() entityId: number | null = null;

  private readonly provenanceService = inject(ProvenanceService);
  /** Looked up only when a link names a domain. */
  private readonly injector = inject(Injector);
  /** #609: the domains the links name, by key; null when one couldn't be loaded. */
  private readonly domains = signal<Record<string, DomainDto | null>>({});
  private readonly _links = signal<EntitySourceLinkDto[]>([]);
  readonly links = this._links.asReadonly();
  private readonly _loadError = signal<string | null>(null);
  readonly loadError = this._loadError.asReadonly();

  /** Issue #273: a citation — the entity refers to the document; nothing was built from it. */
  isCitation(link: EntitySourceLinkDto): boolean {
    return link.relation === 'CITES';
  }

  relationLabel(link: EntitySourceLinkDto): string {
    return this.isCitation(link) ? 'Cites' : 'Derived from';
  }

  /**
   * #609: a link from a domain ({@code requel-domain}, fragment {@code <version>/<option ref>} or
   * {@code <version>/base}) as its name, version and the answer that added it. Null, so the raw
   * system, key and fragment show, when the domain isn't loaded here or no longer has the option.
   */
  domainLabel(link: EntitySourceLinkDto): { name: string; version: string; option: string } | null {
    const domain = link.source.system === DOMAIN_SOURCE_SYSTEM ? this.domains()[link.source.externalId] : null;
    const part = domain && domainPart(domain, link.fragment);
    return part ? { name: domain.name, ...part } : null;
  }

  private loadDomains(links: EntitySourceLinkDto[]): void {
    const keys = new Set(links.filter(l => l.source.system === DOMAIN_SOURCE_SYSTEM).map(l => l.source.externalId));
    for (const key of keys) {
      if (key in this.domains()) continue;
      this.domains.update(d => ({ ...d, [key]: null }));
      this.injector.get(DomainService).get(key)
        .then(domain => this.domains.update(d => ({ ...d, [key]: domain })))
        .catch(() => undefined);
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['entityId'] || changes['entityType'] || changes['projectName']) {
      void this.load();
    }
  }

  private async load(): Promise<void> {
    if (this.entityId == null || !this.projectName || !this.entityType) {
      this._links.set([]);
      return;
    }
    try {
      this._links.set(await this.provenanceService.getEntitySources(
        this.projectName, this.entityType, this.entityId));
      this._loadError.set(null);
      this.loadDomains(this._links());
    } catch {
      // Supplemental, like the annotations: never block the editor, but say so.
      this._links.set([]);
      this._loadError.set('Sources could not be loaded.');
    }
  }
}

/** #609: the version and the answer that a link's fragment names, or null when the domain no longer has it. */
export function domainPart(domain: DomainDto, fragment: string | null): { version: string; option: string } | null {
  const [version, ref] = (fragment ?? '').split('/', 2);
  if (!version || !ref) return null;
  const option = ref === 'base' ? 'base set' : findOption(domain.questions, ref)?.text;
  return option ? { version, option } : null;
}

/** #609: the option with this ref anywhere in the question tree. */
function findOption(questions: DomainQuestionDto[], ref: string): DomainOptionDto | null {
  for (const q of questions) {
    for (const o of q.options) {
      if (o.ref === ref) return o;
      const nested = findOption(o.questions, ref);
      if (nested) return nested;
    }
  }
  return null;
}
