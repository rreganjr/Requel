import { bundledReport, fileKind, hasParameters, reportIcon, reportParameters } from './report';

describe('what a report is (#636)', () => {
  it('goes by the bundled key, whatever the report is called', () => {
    expect(bundledReport({ builtinKey: 'gherkin' })).toMatchObject({ extension: '.feature', description: 'Use cases and scenarios as Gherkin.' });
    expect(bundledReport({ builtinKey: 'reqif' })?.extension).toBe('.reqif');
    expect(reportIcon({ builtinKey: 'project-html' })).toBe('pi pi-globe');
  });

  it("isn't known for a template of the project's own, or a bundled one this page doesn't know", () => {
    for (const builtinKey of [null, undefined, '', 'something-new']) {
      expect(bundledReport({ builtinKey })).toBeNull();
      expect(reportIcon({ builtinKey })).toBe('pi pi-file');
    }
  });

  it('asks for the parameters it declares: the Gherkin tag in words, the others by their names', () => {
    expect([hasParameters({}), hasParameters({ parameters: [] }), hasParameters({ parameters: ['tag'] })]).toEqual([false, false, true]);
    expect(reportParameters({ builtinKey: 'gherkin', parameters: ['tag'] })[0]).toMatchObject({ name: 'tag', label: 'Use case tag', blank: 'All use cases' });
    expect(reportParameters({ builtinKey: null, parameters: ['tag', 'audience'] }).map(p => p.label)).toEqual(['tag', 'audience']);
  });

  it('names the sort of file from its extension', () => {
    expect(['A.feature', 'B.MD', 'c.csv', 'README'].map(fileKind)).toEqual(['Gherkin feature file', 'Markdown file', 'CSV file', 'File']);
  });
});
