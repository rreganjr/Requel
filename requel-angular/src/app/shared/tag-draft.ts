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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TagService } from '../core/tag.service';
import { TagCategoryDto, TagDto, tagLabel } from '../models/tag';
import { AppChipComponent } from './app-chip';

/** A tag chosen for something not created yet. */
export interface DraftTag {
  category: string | null;
  value: string;
}

/**
 * #619: tags for an entity that doesn't exist yet. {@link TagSelectorComponent} writes as the user
 * works and needs an entity's id; this keeps the choice, and the page writes it when it creates the
 * entity. The same rules apply: a tag is a value or category=value, and a category that allows one
 * tag replaces the one before.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-tag-draft',
  standalone: true,
  imports: [FormsModule, ButtonModule, InputText, AppChipComponent],
  template: `
    <div class="tag-draft" data-testid="tag-draft">
      @for (t of tags(); track label(t)) {
        <app-chip data-testid="tag-draft-chip" [attr.data-tag]="label(t)" [label]="label(t)" [removable]="true"
                  removeTestid="tag-draft-remove" [removeAriaLabel]="'Remove tag ' + label(t)" (remove)="remove(t)" />
      }
      <input pInputText class="tag-draft-input" list="tag-draft-options" autocomplete="off"
             placeholder="Find or add a tag" aria-label="Find or add a tag" aria-describedby="tag-draft-hint"
             [attr.aria-invalid]="problem() ? 'true' : null" data-testid="tag-draft-input"
             [ngModel]="text()" (ngModelChange)="onText($event)" (keydown.enter)="onEnter($event)" />
      <datalist id="tag-draft-options">
        @for (o of options(); track o) { <option [value]="o"></option> }
      </datalist>
      <p-button label="Add tag" size="small" severity="secondary" [outlined]="true" [disabled]="!text().trim()"
                data-testid="tag-draft-add" (onClick)="addTyped()" />
    </div>
    <p id="tag-draft-hint" class="tag-draft-hint">For a tag with a category, enter category=value.</p>
    @if (problem()) { <p class="tag-draft-problem" role="alert" data-testid="tag-draft-problem">{{ problem() }}</p> }
  `,
  styles: [`
    :host { display: block; }
    .tag-draft { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .tag-draft-input { flex: 1 1 12rem; min-width: 0; }
    .tag-draft-hint, .tag-draft-problem { margin: var(--rq-space-1) 0 0; font-size: var(--rq-font-size-sm); }
    .tag-draft-hint { color: var(--p-text-secondary-color); }
    .tag-draft-problem { color: var(--rq-field-error-fg); }
  `],
})
export class TagDraftComponent implements OnInit {
  private readonly tagService = inject(TagService);

  readonly tags = model.required<DraftTag[]>();
  /** The discriminator of what the tags are for, checked against a category's allowed types. */
  readonly entityType = 'Project';
  readonly text = signal('');
  readonly problem = signal<string | null>(null);
  private readonly known = signal<TagDto[]>([]);
  private readonly categories = signal<TagCategoryDto[]>([]);

  readonly options = computed(() => {
    const chosen = new Set(this.tags().map(t => this.label(t)));
    const typed = this.categories().filter(c => this.allowed(c))
      .flatMap(c => c.values.map(value => `${c.name}=${value}`));
    return [...new Set([...this.known().map(tagLabel), ...typed])].filter(o => o && !chosen.has(o)).sort();
  });

  /** The installation's tags and categories; a new project has none of its own. Suggestions only. */
  ngOnInit(): void {
    this.tagService.getTagsForProject(null).then(tags => this.known.set(tags ?? []), () => undefined);
    this.tagService.getTypedCategories(null).then(all => this.categories.set(all ?? []), () => undefined);
  }

  label(t: DraftTag): string {
    return tagLabel(t);
  }

  onText(value: string): void {
    this.text.set(value);
    this.problem.set(null);
  }

  onEnter(event: Event): void {
    event.preventDefault();
    this.addTyped();
  }

  /** Adds what is typed, if anything. False when it can't be a tag; the reason shows. */
  addTyped(): boolean {
    const typed = this.text().trim();
    if (!typed) return true;
    const equals = typed.indexOf('=');
    const category = equals < 0 ? null : typed.slice(0, equals).trim();
    const value = typed.slice(equals + 1).trim();
    if (!value || category === '') {
      this.problem.set('Enter a value, or a category and a value such as team=payments.');
      return false;
    }
    const rules = this.categories().find(c => c.name.toLowerCase() === category?.toLowerCase());
    if (rules && !this.allowed(rules)) {
      this.problem.set(`Tags in the category ${rules.name} can't be used on a project.`);
      return false;
    }
    const tag: DraftTag = { category, value };
    this.tags.update(tags => [
      ...tags.filter(t => this.label(t).toLowerCase() !== this.label(tag).toLowerCase()
        && !(rules?.exclusive && t.category?.toLowerCase() === category?.toLowerCase())),
      tag,
    ]);
    this.text.set('');
    this.problem.set(null);
    return true;
  }

  remove(tag: DraftTag): void {
    this.tags.update(tags => tags.filter(t => t !== tag));
  }

  private allowed(category: TagCategoryDto): boolean {
    return category.allowedEntityTypes.length === 0 || category.allowedEntityTypes.includes(this.entityType);
  }
}
