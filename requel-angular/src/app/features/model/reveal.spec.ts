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
import { revealIn } from './reveal';

describe('revealIn (#621)', () => {
  const at = (top: number, left: number, height: number, width: number) =>
    ({ top, left, bottom: top + height, right: left + width }) as DOMRect;
  function scroll(target: DOMRect): [number, number] {
    const [box, inner] = [document.createElement('div'), document.createElement('div')];
    box.getBoundingClientRect = () => at(100, 100, 200, 200);
    inner.getBoundingClientRect = () => target;
    box.scrollTop = 50;
    box.scrollLeft = 50;
    revealIn(box, inner, 10);
    return [box.scrollTop, box.scrollLeft];
  }

  it('leaves what already shows', () => expect(scroll(at(150, 150, 20, 20))).toEqual([50, 50]));
  it('scrolls down and right just enough', () => expect(scroll(at(290, 300, 20, 20))).toEqual([70, 80]));
  it('scrolls up and left just enough', () => expect(scroll(at(90, 80, 20, 20))).toEqual([30, 20]));
  it('shows the start of what does not fit', () => expect(scroll(at(150, 150, 500, 20))).toEqual([90, 50]));
});
