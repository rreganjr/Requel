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
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { SelectModule } from '@openng/optimus-ui/select';
import { AnnouncerService } from '../../core/announcer.service';
import { CommandService, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { SOLUTION_ELEMENT_KIND_LABELS, SolutionElementDto } from '../../models/solution-element';
import { allowedParents } from './model-rules';

/**
 * #584: "Move to…": picks a new parent from the ones the rules allow and moves the element there. It
 * is the way to move one without dragging. Used by the element's page and, since #621, the Model page.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-move-element-dialog',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, SelectModule],
  template: `
    <p-dialog header="Move to…" [modal]="true" [visible]="visible()" (visibleChange)="visible.set($event)"
              [style]="{ width: '420px', maxWidth: '95vw' }" data-testid="element-move-dialog">
      @if (options().length) {
        <label for="move-parent" class="label">New parent for {{ element()?.name }}</label>
        <p-select inputId="move-parent" [options]="options()" optionLabel="label" optionValue="value"
                  [ngModel]="target()" (ngModelChange)="target.set($event)"
                  placeholder="Choose a parent" appendTo="body" data-testid="element-move-select" />
      } @else {
        <p class="muted" data-testid="element-move-none">There is nowhere else this element can go.</p>
      }
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Move" icon="pi pi-check" data-testid="element-move-confirm"
                  [disabled]="target() == null || moving()" [loading]="moving()" (onClick)="move()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .label { display: block; margin-bottom: var(--rq-space-2); }
    .muted { color: var(--p-text-muted-color); }
  `],
})
export class MoveElementDialogComponent {
  private readonly commandService = inject(CommandService);
  private readonly projectService = inject(ProjectService);
  private readonly messageService = inject(MessageService);
  private readonly announcer = inject(AnnouncerService);

  readonly projectName = input.required<string>();
  readonly element = input<SolutionElementDto | null>(null);
  /** All of the project's elements, to find the parents it can have. */
  readonly elements = input<readonly SolutionElementDto[]>([]);
  readonly moved = output<void>();
  /** Why the server refused. */
  readonly refused = output<string>();

  readonly visible = signal(false);
  readonly target = signal<number | null>(null);
  readonly moving = signal(false);
  /** The parents a move may pick, labelled with their kind. */
  readonly options = computed(() => {
    const e = this.element();
    return e ? allowedParents(e, this.elements()).map(p => ({
      label: `${p.name} (${SOLUTION_ELEMENT_KIND_LABELS[p.kind]})`, value: p.id,
    })) : [];
  });

  open(): void {
    this.target.set(null);
    this.visible.set(true);
  }

  async move(): Promise<void> {
    const [element, target] = [this.element(), this.target()];
    if (!element || target == null) return;
    this.moving.set(true);
    try {
      const result = await this.commandService.execute('MoveSolutionElement', {
        projectName: this.projectName(),
        solutionElementId: element.id,
        parentId: target,
      });
      this.visible.set(false);
      if (!result.success) {
        this.refused.emit(refusalMessage(result, 'The move failed.'));
        return;
      }
      const to = this.elements().find(e => e.id === target)?.name ?? 'its new parent';
      this.messageService.add({ severity: 'success', summary: 'Moved', detail: `Moved to ${to}.` });
      this.announcer.announce(`${element.name} moved to ${to}.`);
      this.projectService.notifyTreeChanged();
      this.moved.emit();
    } finally {
      this.moving.set(false);
    }
  }
}
