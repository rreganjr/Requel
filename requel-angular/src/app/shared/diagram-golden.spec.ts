// #575: the UML diagrams the server draws (UmlDiagramService) must parse with the Mermaid the app
// renders them with. The Java test compares the generator's output with these same golden files,
// so the two suites agree on the text: change the generator, refresh the files, and this checks
// that Mermaid still reads them.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import mermaid from 'mermaid';

const GOLDEN = resolve(process.cwd(), '../modules/service-impl/src/test/resources/diagrams');
const files = readdirSync(GOLDEN).filter((f) => f.endsWith('.mmd')).sort();

describe('UML diagram golden files (#575)', () => {
  beforeAll(() => mermaid.initialize({ startOnLoad: false }));

  it('finds the golden files', () => {
    expect(files.length).toBeGreaterThanOrEqual(6);
  });

  for (const file of files) {
    it(`parses ${file}`, async () => {
      const text = readFileSync(resolve(GOLDEN, file), 'utf8');
      const result = await mermaid.parse(text);
      expect(result).toBeTruthy();
    });
  }

  it('rejects text that is not a diagram, so a pass means something', async () => {
    await expect(mermaid.parse('flowchart TD\n  a[[unclosed')).rejects.toBeTruthy();
  });
});
