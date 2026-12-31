import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../core/auth.service';
import { DomainService } from '../../core/domain.service';
import { webDomain } from './testing/domains';
import { DomainViewComponent } from './domain-view';

describe('DomainViewComponent (#514, #644)', () => {
  async function open(get: ReturnType<typeof vi.fn>) {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'domains/:key', component: DomainViewComponent }]),
      { provide: DomainService, useValue: { get } }] });
    const harness = await RouterTestingHarness.create('/domains/web');
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { harness, find: (testid: string) => harness.routeNativeElement!.querySelector<HTMLElement>(`[data-testid="${testid}"]`) };
  }

  it('previews the domain, with the way back to the catalog and nothing to apply', async () => {
    const get = vi.fn().mockResolvedValue(webDomain());
    const { find } = await open(get);
    expect(get).toHaveBeenCalledExactlyOnceWith('web');
    expect(find('domain-preview')?.textContent).toContain('Web Application');
    expect(find('domain-back')?.getAttribute('href')).toBe('/domains');
    expect(find('domain-loading')).toBeNull();
    expect(find('project-domain-add')).toBeNull();
  });

  it('goes back to the catalog as it was filtered, and says it is loading until it has the domain', async () => {
    let answer!: (domain: unknown) => void;
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'domains/:key', component: DomainViewComponent }]),
      { provide: DomainService, useValue: { get: () => new Promise(r => { answer = r; }) } }] });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/domains/web?q=shop&tab=questions');
    harness.detectChanges();
    const find = (testid: string) => harness.routeNativeElement!.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
    expect(find('domain-back')?.getAttribute('href')).toBe('/domains?q=shop');
    expect(find('domain-loading')).not.toBeNull();
    answer(webDomain());
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(find('domain-loading')).toBeNull();
  });

  it('says when no domain has the key, without a retry', async () => {
    const { find } = await open(vi.fn().mockRejectedValue(new HttpErrorResponse({ status: 404 })));
    expect(find('domain-error')?.textContent).toContain('No domain has the key "web"');
    expect(find('domain-error')?.querySelector('button')).toBeNull();
    expect(find('domain-view')?.querySelectorAll('h1')).toHaveLength(1);
  });

  it('offers a retry when the load fails otherwise', async () => {
    const { find, harness } = await open(vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(webDomain()));
    find('domain-error')!.querySelector('button')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(find('domain-error')).toBeNull();
    expect(find('domain-preview')).not.toBeNull();
  });

  it('offers a system administrator the editor, and says when a version was just published (#646)', async () => {
    const roles = signal(['ProjectUserRole']);
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'domains/:key', component: DomainViewComponent }]),
      { provide: DomainService, useValue: { get: () => Promise.resolve(webDomain()) } },
      { provide: AuthService, useValue: { user: () => ({ username: 'u', roles: roles() }) } }] });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigate(['/domains/web'], { state: { publishedVersion: 3 } });
    await harness.fixture.whenStable();
    harness.detectChanges();
    const find = (testid: string) => harness.routeNativeElement!.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
    expect(find('domain-edit')).toBeNull();
    expect(find('domain-published')?.textContent).toBe('Version 3 is published.');
    roles.set(['SystemAdminUserRole']);
    harness.detectChanges();
    expect(find('domain-edit')?.getAttribute('href')).toBe('/domains/web/edit');
  });
});
