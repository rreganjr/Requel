import { fromSegment, kindLabel, sourceIcon, sourceLabel, sourceRoute, sourceTitle, systemLabel, toSegment } from './provenance';
import { source } from '../features/references/testing/sources';

describe('toSegment and fromSegment (#640)', () => {
  it('writes what the server refuses in a path another way, and leaves the rest', () => {
    expect(toSegment('docs/pilot 2026/Reader (v2).pdf')).toBe('docs~2Fpilot 2026~2FReader (v2).pdf');
    expect(toSegment('PROJ-1234')).toBe('PROJ-1234');
    expect(toSegment('50% off; a\\b')).toBe('50~25 off~3B a~5Cb');
    expect(toSegment('~draft')).toBe('~7Edraft');
    expect(toSegment('..')).toBe('~2E~2E');
    expect(toSegment('v2..')).toBe('v2..');
  });

  it('comes back as it was', () => {
    for (const id of ['docs/guide.pdf', '~2F', '~', '...', 'a\u2028b\tc', 'https://example.com/a?b=c#d', '日本/仕様.md', '100%', 'a;b=c']) {
      const segment = toSegment(id);
      expect(fromSegment(segment), id).toBe(id);
      expect(encodeURIComponent(segment), id).not.toMatch(/%(2F|5C|25|3B|0\d|E2%80%A8)/i);
    }
  });

  it('leaves alone what it could not have written', () => {
    expect(fromSegment('a~zz~')).toBe('a~zz~');
    expect(fromSegment('~FF')).toBe('~FF');
  });
});

describe('a source in words (#640)', () => {
  it('is called by its title, or its external id without one', () => {
    expect(sourceTitle(source())).toBe('Fare reader pilot specification');
    expect(sourceTitle(source({ title: null }))).toBe('fare-reader-pilot');
  });

  it('names its system and kind, and has an icon for them', () => {
    expect(['document', 'jira', 'requel-domain', 'polarion'].map(systemLabel)).toEqual(['Document', 'Jira', 'Requel domain', 'polarion']);
    expect([kindLabel('meeting notes'), kindLabel(null)]).toEqual(['Meeting notes', '']);
    expect([source(), source({ kind: 'meeting notes' }), source({ kind: 'issue' }), source({ kind: null, system: 'jira' }),
      source({ kind: 'policy', system: 'jira' }), source({ system: 'requel-domain', kind: null })].map(sourceIcon))
      .toEqual(['pi pi-file', 'pi pi-book', 'pi pi-ticket', 'pi pi-ticket', 'pi pi-file', 'pi pi-box']);
  });

  it('has a page by its system and external id', () => {
    expect(sourceRoute('Harbor Transit', source({ externalId: 'docs/a.pdf' })))
      .toEqual(['/projects', 'Harbor Transit', 'references', 'doc', 'docs~2Fa.pdf']);
  });
});

describe('sourceLabel (#640)', () => {
  it('adds what identifies a source only when another has its title', () => {
    const [a, b, c] = [source({ title: 'Notes', externalId: 'a.md' }), source({ title: 'Notes', system: 'jira', externalId: 'FARE-9' }), source()];
    expect([a, b, c].map(s => sourceLabel(s, [a, b, c]))).toEqual(['Notes (Document · a.md)', 'Notes (Jira · FARE-9)', 'Fare reader pilot specification']);
  });
});
