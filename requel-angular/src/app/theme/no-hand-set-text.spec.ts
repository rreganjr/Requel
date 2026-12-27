/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { componentSources, withoutComments } from './style-sources';

/**
 * #655: a component takes its text sizes and weights from the shared classes in styles.scss, or from a
 * `--rq-*` token where a class can't be used. It never types one in, and never gives a size token a value
 * of its own, which would do the same. doc/ui/UI_DESIGN_GUIDE.md, section 6, lists the kinds of text.
 */
describe('component text', () => {
  const root = join(process.cwd(), 'src', 'app');

  /** Mermaid measures a drawing's labels before the drawing is on the page, where no token has a value. */
  const DRAWING = join('features', 'model', 'c4-look.ts');

  const TOKEN = String.raw`var\(--rq-[\w-]+\)`;
  const HAND_SET = [
    new RegExp(String.raw`(?<![\w-])font-(?:size|weight)\s*:(?!\s*(?:${TOKEN}|inherit\b))`),
    // The shorthand resets the size and weight, so it can only pass on the ones around it.
    /(?<![\w-])font\s*:(?!\s*inherit\b)/,
    new RegExp(String.raw`--rq-(?:text|font|icon)-[\w-]+\s*:(?!\s*${TOKEN})`),
    /\[?style\.font/,
  ];

  const offends = (line: string) => HAND_SET.some(pattern => pattern.test(line));

  it('sets no size or weight by hand', () => {
    const offenders: string[] = [];
    for (const file of componentSources(root)) {
      if (relative(root, file) === DRAWING) continue;
      withoutComments(readFileSync(file, 'utf-8')).split('\n').forEach((line, i) => {
        if (offends(line)) offenders.push(`${relative(root, file)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('is told by the test above when it does', () => {
    for (const line of ['.a { font-size: 13px; }', '.a { font-size: 0.85em; }', '.a { font-weight: 600; }',
      '.a { font-weight: bold; }', '.a { font: 600 14px serif; }', '<p style="font-size: 1.1rem">',
      '<p [style.font-size.px]="12">', '.a { --rq-text-page-title-size: 2.25rem; }',
      '.a { font-size: var(--rq-font-size-sm, 0.875rem); }', '.a { font-size: var(--p-size); }']) {
      expect(offends(line), line).toBe(true);
    }
    for (const line of ['.a { font-size: var(--rq-icon-sm); }', '.a { font: inherit; }', '.a { font-size: inherit; }',
      '.a { font-weight: var(--rq-font-weight-semibold); }', '.a { font-family: monospace; }',
      '.a { --rq-text-page-title-size: var(--rq-text-card-title-size); }']) {
      expect(offends(line), line).toBe(false);
    }
  });
});
