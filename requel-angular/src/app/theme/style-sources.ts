/// <reference types="node" />
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** What the tests in this folder read: the app's own files outside theme/, without the specs. */
export function componentSources(root: string, dir = root): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return relative(root, path) === 'theme' ? [] : componentSources(root, path);
    }
    return /\.(ts|html|scss|css)$/.test(name) && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

/** Comments mention issue numbers (#159), colours and sizes in prose; only code counts. Keeps the line count. */
export function withoutComments(text: string): string {
  const blank = (comment: string) => comment.replace(/[^\n]/g, '');
  return text
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/(^|\s)\/\/.*$/gm, '$1');
}

/** One CSS rule: its selector, what it sets, and whether it only applies in some state or window. */
export interface StyleRule {
  selector: string;
  declarations: Map<string, string>;
  conditional: boolean;
}

/** The flat rules of a stylesheet, and those in its @media and @container blocks. Nested rules are left out. */
export function rulesOf(css: string, conditional = false): StyleRule[] {
  const rules: StyleRule[] = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === ';' || css[i] === '}') start = i + 1;
    if (css[i] !== '{') continue;
    let end = i + 1;
    for (let depth = 1; depth > 0 && end < css.length; end++) {
      if (css[end] === '{') depth++;
      if (css[end] === '}') depth--;
    }
    const selector = css.slice(start, i).trim().replace(/\s+/g, ' ');
    const body = css.slice(i + 1, end - 1);
    if (selector.startsWith('@')) {
      rules.push(...rulesOf(body, true));
    } else {
      // A state (:hover, [aria-pressed]) isn't always there, so no class in the template could replace it.
      const state = /[[]|:(?!host(?![(]))/.test(selector);
      rules.push({ selector, declarations: declarationsOf(body), conditional: conditional || state });
    }
    i = end - 1;
    start = end;
  }
  return rules;
}

/** What a rule's body sets itself, without what is nested in it. */
function declarationsOf(body: string): Map<string, string> {
  const own = body.replace(/[^;{}]*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '');
  return new Map(own.split(';').flatMap(part => {
    const colon = part.indexOf(':');
    return colon < 0 ? []
      : [[part.slice(0, colon).trim(), part.slice(colon + 1).trim().replace(/\s+/g, ' ')] as [string, string]];
  }));
}
