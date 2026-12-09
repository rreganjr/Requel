import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DiagramComponent } from './app-diagram';
import { MERMAID_RENDERER, MermaidRenderer } from './mermaid-renderer';
import { ThemeService } from '../core/theme.service';

@Component({
  standalone: true,
  imports: [DiagramComponent],
  template: `<app-diagram [text]="text()" title="Use cases" [loading]="loading()" [error]="error()"
                          [downloadLabel]="downloadLabel()" (download)="downloads = downloads + 1" />`,
})
class HostComponent {
  text = signal<string | null>('flowchart LR\n  a --> b');
  loading = signal(false);
  error = signal<string | null>(null);
  downloadLabel = signal<string | null>(null);
  downloads = 0;
}

const flush = () => new Promise(r => setTimeout(r, 0));

describe('DiagramComponent (#576)', () => {
  let renderer: MermaidRenderer & { render: ReturnType<typeof vi.fn> };
  let dark: ReturnType<typeof signal<boolean>>;

  function create() {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MERMAID_RENDERER, useValue: renderer },
        { provide: ThemeService, useValue: { isDark: dark } },
      ],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return fixture;
  }

  async function settle(fixture: { detectChanges(): void }) {
    await flush();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  beforeEach(() => {
    renderer = { render: vi.fn().mockResolvedValue('<svg data-fake="1"><g></g></svg>') };
    dark = signal(false);
  });

  it('draws the text into the SVG host with the light theme', async () => {
    const fixture = create();
    await settle(fixture);
    expect(renderer.render).toHaveBeenCalledWith('flowchart LR\n  a --> b', false);
    const host = fixture.nativeElement.querySelector('[data-testid="diagram-svg"]') as HTMLElement;
    expect(host.querySelector('svg[data-fake="1"]')).not.toBeNull();
    expect(host.hidden).toBe(false);
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('Use cases');
  });

  it('redraws with the dark theme when the app turns dark', async () => {
    const fixture = create();
    await settle(fixture);
    dark.set(true);
    await settle(fixture);
    expect(renderer.render).toHaveBeenLastCalledWith('flowchart LR\n  a --> b', true);
  });

  it('redraws when the text changes', async () => {
    const fixture = create();
    await settle(fixture);
    fixture.componentInstance.text.set('sequenceDiagram\n  a->>b: hi');
    await settle(fixture);
    expect(renderer.render).toHaveBeenLastCalledWith('sequenceDiagram\n  a->>b: hi', false);
  });

  it('shows the message and the source when drawing fails', async () => {
    renderer.render.mockRejectedValue(new Error('Parse error on line 2'));
    const fixture = create();
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="diagram-error"]')!.textContent).toContain('Parse error on line 2');
    expect(el.querySelector('[data-testid="diagram-source"]')!.textContent).toContain('a --> b');
    expect((el.querySelector('[data-testid="diagram-svg"]') as HTMLElement).hidden).toBe(true);
  });

  it('shows a fetch error from the parent without drawing', async () => {
    const fixture = create();
    fixture.componentInstance.text.set(null);
    fixture.componentInstance.error.set('Not found.');
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="diagram-error"]')!.textContent).toContain('Not found.');
    expect(el.querySelector('[data-testid="diagram-source"]')).toBeNull();
  });

  it('shows loading while the parent fetches', async () => {
    const fixture = create();
    fixture.componentInstance.text.set(null);
    fixture.componentInstance.loading.set(true);
    await settle(fixture);
    expect(fixture.nativeElement.querySelector('[data-testid="diagram-loading"]')).not.toBeNull();
  });

  it('toggles the source', async () => {
    const fixture = create();
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="diagram-source"]')).toBeNull();
    (el.querySelector('[data-testid="diagram-toggle-source"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="diagram-source"]')!.textContent).toContain('flowchart LR');
  });

  it('offers a download button only when given a label', async () => {
    const fixture = create();
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="diagram-download-plantuml"]')).toBeNull();
    fixture.componentInstance.downloadLabel.set('Download PlantUML');
    fixture.detectChanges();
    (el.querySelector('[data-testid="diagram-download-plantuml"] button') as HTMLButtonElement).click();
    expect(fixture.componentInstance.downloads).toBe(1);
  });

  it('drops a slow render that finishes after a newer one', async () => {
    let resolveFirst!: (svg: string) => void;
    renderer.render
      .mockImplementationOnce(() => new Promise<string>(r => { resolveFirst = r; }))
      .mockResolvedValueOnce('<svg data-v="2"></svg>');
    const fixture = create();
    await flush();
    fixture.componentInstance.text.set('flowchart TD\n  x');
    await settle(fixture);
    resolveFirst('<svg data-v="1"></svg>');
    await settle(fixture);
    const host = fixture.nativeElement.querySelector('[data-testid="diagram-svg"]') as HTMLElement;
    expect(host.querySelector('svg')!.getAttribute('data-v')).toBe('2');
  });
});
