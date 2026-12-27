/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { componentSources, rulesOf, StyleRule, withoutComments } from './style-sources';

/**
 * #655: a component doesn't repeat a shared class of styles.scss. It uses the class in its template, and its
 * own rule keeps only what is different, such as the gap. The classes are read from styles.scss, so one added
 * there is checked from then on. doc/ui/SHARED_UI_COMPONENTS.md, "Shared page styles", says what each is for.
 */
describe('component styles', () => {
  const root = join(process.cwd(), 'src', 'app');
  const shared = withoutComments(readFileSync(join(process.cwd(), 'src', 'styles.scss'), 'utf-8'));

  const tokens = new Map([...shared.matchAll(/(--rq-[\w-]+)\s*:\s*([^;]+);/g)].reverse()
    .map(([, name, value]) => [name, value.trim().replace(/\s+/g, ' ')]));

  /** A value with the app's own tokens filled in, so that two names for one size are the same size. */
  function resolved(value: string): string {
    const next = value.replace(/var\((--rq-[\w-]+)\)/g, (use, name: string) => tokens.get(name) ?? use);
    return next === value ? value : resolved(next);
  }

  /** The declarations that make a class what it is. Its gap can differ. */
  function essence(rule: StyleRule): [string, string][] {
    return [...rule.declarations].map(([name, value]) => [name, resolved(value)] as [string, string])
      .filter(([name]) => name !== 'gap');
  }

  // A class with one declaration, such as rq-between, is a part to combine, not something to find copies of.
  const classes = rulesOf(shared)
    .filter(rule => !rule.conditional && /^\.rq-[\w-]+(, \.rq-[\w-]+)*$/.test(rule.selector))
    .map(rule => ({ name: rule.selector, gap: rule.declarations.has('gap'), essence: essence(rule),
      column: rule.declarations.has('flex-direction') }))
    .filter(c => c.essence.length >= 2)
    .sort((a, b) => b.essence.length - a.essence.length);

  /** The shared class that a component's rule repeats, if it does. */
  function copied(rule: StyleRule): string | undefined {
    if (rule.conditional) return undefined;
    // Text has the normal weight unless a rule says otherwise.
    const own = new Map([['font-weight', '400'],
      ...[...rule.declarations].map(([name, value]) => [name, resolved(value)] as [string, string])]);
    return classes.find(c => c.essence.every(([name, value]) => own.get(name) === value)
      && (!c.gap || own.has('gap')) && (c.column || !own.has('flex-direction')))?.name;
  }

  const stylesIn = (source: string) =>
    [...source.matchAll(/styles\s*:\s*\[?\s*([`'])([\s\S]*?)\1/g)].map(match => match[2]).join('\n');

  it('repeat no shared class', () => {
    const offenders = componentSources(root).flatMap(file =>
      rulesOf(stylesIn(withoutComments(readFileSync(file, 'utf-8')))).flatMap(rule => {
        const name = copied(rule);
        return name ? [`${relative(root, file)}: ${rule.selector} repeats ${name}`] : [];
      }));
    expect(offenders).toEqual([]);
  });

  it('are found when they do', () => {
    const found = (css: string) => rulesOf(css).map(copied);
    expect(found('.a { display: flex; align-items: center; gap: 2px; color: red; }')).toEqual(['.rq-row']);
    expect(found('.a { gap: 0; align-items: center; flex-wrap: wrap; display: flex; }')).toEqual(['.rq-row-wrap']);
    expect(found('.a { display: flex; flex-direction: column; gap: 0; align-items: center; }')).toEqual(['.rq-stack']);
    expect(found('.a { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }')).toEqual(['.rq-helper']);
    expect(found(':host { display: flex; flex-direction: column; flex: 1; min-height: 0; }')).toEqual(['.rq-fill']);
    // Not copies: no gap, only in some state or window, or something of its own.
    expect(found('.a { display: flex; align-items: center; } .a:hover { display: flex; align-items: center; gap: 0; }'
      + '@media (width < 1px) { .a { display: flex; align-items: center; gap: 0; } } .b { display: grid; gap: 0; }'))
      .toEqual([undefined, undefined, undefined, undefined]);
  });
});
