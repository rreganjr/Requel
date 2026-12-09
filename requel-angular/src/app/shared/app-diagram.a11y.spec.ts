import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { signal } from '@angular/core';
import { DiagramComponent } from './app-diagram';
import { MERMAID_RENDERER } from './mermaid-renderer';
import { ThemeService } from '../core/theme.service';
import { expectNoAxeViolations } from './testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

describe('DiagramComponent — accessibility (#576)', () => {
  async function render(fail: boolean) {
    TestBed.configureTestingModule({
      imports: [DiagramComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MERMAID_RENDERER, useValue: { render: fail
          ? vi.fn().mockRejectedValue(new Error('Parse error'))
          : vi.fn().mockResolvedValue('<svg><title>x</title></svg>') } },
        { provide: ThemeService, useValue: { isDark: signal(false) } },
      ],
    });
    const fixture = TestBed.createComponent(DiagramComponent);
    fixture.componentRef.setInput('text', 'flowchart LR\n  a --> b');
    fixture.componentRef.setInput('title', 'Use case diagram');
    fixture.componentRef.setInput('downloadLabel', 'Download PlantUML');
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('has no axe-core violations with a drawn diagram', async () => {
    await expectNoAxeViolations(await render(false));
  });

  it('has no axe-core violations with a render error and its source', async () => {
    await expectNoAxeViolations(await render(true));
  });
});
