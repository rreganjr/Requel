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
import { Injector, afterNextRender, inject, signal } from '@angular/core';
import { CommandResult } from '../../models/command';
import { refusalMessage } from '../../core/command.service';
import { SettingState } from '../../shared/setting-row';

/** One setting's last change. */
interface SettingWrite { state: SettingState; error: string | null }

/**
 * #638: settings that apply as soon as they are switched, each with its own progress: shown switched at
 * once, and put back when the server refuses. Several can be on their way together. Create it where
 * `inject()` works.
 */
export class SettingWrites {
  private readonly injector = inject(Injector);
  private readonly writes = signal<Readonly<Record<string, SettingWrite>>>({});

  state(key: string): SettingState | null {
    return this.writes()[key]?.state ?? null;
  }

  error(key: string): string | null {
    return this.writes()[key]?.error ?? null;
  }

  /**
   * @param show shows the setting as on or off
   * @param send sends the change
   * @param failure what to say when the server gives no reason
   */
  async write(key: string, on: boolean, show: (on: boolean) => void, send: () => Promise<CommandResult>,
              failure: string): Promise<void> {
    if (this.state(key) === 'saving') return;
    this.set(key, { state: 'saving', error: null });
    show(on);
    const drawn = new Promise<void>(resolve => afterNextRender(() => resolve(), { injector: this.injector }));
    let error: string | null;
    try {
      const result = await send();
      error = result.success ? null : refusalMessage(result, failure);
    } catch {
      error = failure;
    }
    if (error) {
      // The switch flips itself when clicked. Were the setting put back before the page had drawn it
      // switched, its binding would see no change and the switch would stay flipped.
      await drawn;
      show(!on);
    }
    this.set(key, { state: error ? 'failed' : 'saved', error });
  }

  private set(key: string, write: SettingWrite): void {
    this.writes.update(writes => ({ ...writes, [key]: write }));
  }
}
