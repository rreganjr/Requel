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
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';

/**
 * #642: a password input with a button that shows what was typed. The library's `p-password` has an icon
 * for it that only a mouse can use and that has no name. Put a plain `<input type="password">` inside, with
 * its own id, autocomplete and form binding, so that password managers see an ordinary field.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-password-reveal',
  standalone: true,
  template: `
    <ng-content />
    <button type="button" [attr.aria-label]="(shown() ? 'Hide ' : 'Show ') + name()" (click)="toggle()">
      <i class="pi" [class.pi-eye]="!shown()" [class.pi-eye-slash]="shown()" aria-hidden="true"></i>
    </button>
  `,
  styles: [`
    /* The second is the end of the line, which keeps a long password clear of the button. */
    :host { position: relative; display: block; --p-inputtext-padding-x: 0.75rem 2.75rem; }
    /* Edge has a button of its own for this. */
    :host ::ng-deep input::-ms-reveal { display: none; }
    button { position: absolute; inset-block: 0; inset-inline-end: 0; width: 2.75rem; padding: 0; border: 0; background: none;
      color: var(--p-text-secondary-color); cursor: pointer; border-radius: var(--rq-radius-md); }
    button:hover { color: var(--p-text-color); }
    button:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: -4px; }
  `],
})
export class PasswordRevealComponent {
  /** What the button shows, when the page has more than one: "current password". */
  readonly name = input('password');
  readonly shown = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  toggle(): void {
    this.shown.update(shown => !shown);
    this.host.nativeElement.querySelector('input')!.type = this.shown() ? 'text' : 'password';
  }
}
