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
import { AfterViewInit, DestroyRef, Directive, ElementRef, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgControl } from '@angular/forms';

/**
 * #609: a textarea that grows with its text. It replaces Optimus UI's `[autoResize]`, which resizes on
 * every change detection: each resize sets the height to `auto` first, the page gets shorter for a
 * moment, the scrolling `main` clamps its `scrollTop`, and the content jumps under the pointer, so a
 * click on a button below the textarea lands on nothing. This one resizes only when the value
 * changes (typed, or set through the form control), keeps the scroll position of every scrolling
 * ancestor, and stops at the textarea's CSS `max-height`, scrolling inside it after that.
 *
 * #626: the text also needs measuring again when the width changes, since it wraps differently, and
 * when a textarea on a hidden tab is shown: there is nothing to measure while it is hidden, and a
 * refresh can change its text meanwhile.
 */
@Directive({
  selector: 'textarea[appAutoGrow]',
  standalone: true,
})
export class AutoGrowDirective implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLTextAreaElement>>(ElementRef);
  private readonly control = inject(NgControl, { optional: true, self: true });
  private readonly destroyRef = inject(DestroyRef);
  private last: string | null = null;
  private lastWidth = 0;

  ngAfterViewInit(): void {
    this.control?.valueChanges?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => queueMicrotask(() => this.resize()));
    // The form control writes its first value during the first change detection.
    queueMicrotask(() => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      // In the next frame: a height set in the callback is a change the browser reports as a loop.
      const observer = new ResizeObserver(() => requestAnimationFrame(() => this.resize()));
      observer.observe(this.host.nativeElement);
      this.destroyRef.onDestroy(() => observer.disconnect());
    }
  }

  @HostListener('input')
  onInput(): void {
    this.resize();
  }

  /** Grows or shrinks to fit the text when it, or the width, changed since the last resize. */
  resize(): void {
    const el = this.host.nativeElement;
    const width = el.offsetWidth;
    if ((el.value === this.last && width === this.lastWidth) || el.checkVisibility?.() === false) {
      return;
    }
    this.last = el.value;
    this.lastWidth = width;
    const scrolled = scrollingAncestors(el).map(a => [a, a.scrollTop] as const);
    const style = getComputedStyle(el);
    const border = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    const max = parseFloat(style.maxHeight);
    el.style.height = 'auto';
    const wanted = el.scrollHeight + border;
    const height = Number.isFinite(max) && max > 0 ? Math.min(wanted, max) : wanted;
    el.style.height = `${height}px`;
    el.style.overflowY = Number.isFinite(max) && wanted > max ? 'auto' : 'hidden';
    for (const [a, top] of scrolled) {
      if (a.scrollTop !== top) {
        a.scrollTop = top;
      }
    }
  }
}

/** The element's ancestors that scroll, and the document's scrolling element. */
function scrollingAncestors(el: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (node.scrollTop > 0 || node.scrollHeight > node.clientHeight) {
      const overflow = getComputedStyle(node).overflowY;
      if (overflow === 'auto' || overflow === 'scroll') {
        found.push(node);
      }
    }
  }
  const root = document.scrollingElement as HTMLElement | null;
  if (root && !found.includes(root)) {
    found.push(root);
  }
  return found;
}
