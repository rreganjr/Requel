import { saveBlob, saveProjectXml } from './download';

describe('downloads (#615)', () => {
  let saved: { name: string; href: string }[];

  beforeEach(() => {
    vi.useFakeTimers();
    saved = [];
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({ name: this.download, href: this.href });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('saves under the name given, leaves no link behind, and revokes the URL only later', () => {
    saveBlob(new Blob(['x']), 'a file.txt');
    expect(saved).toEqual([{ name: 'a file.txt', href: 'blob:mock' }]);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock');
  });

  it('names a project\'s XML after the project, without characters a file name can\'t have', () => {
    saveProjectXml(new Blob(['<project/>']), 'Fares: v2/3');
    expect(saved[0].name).toBe('Fares__v2_3.xml');
  });
});
