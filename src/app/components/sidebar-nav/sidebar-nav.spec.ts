import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import axe from 'axe-core';
import { of } from 'rxjs';
import { projectSummary } from '../../mocks/project-summary.mock';
import { ProjectDocument } from '../../models/document.model';
import { ProjectApiService } from '../../services/project-api.service';
import { ProjectStateService } from '../../services/project-state.service';
import { DocumentApiService } from '../../services/document-api.service';
import { DocumentStateService } from '../../services/document-state.service';
import { SidebarNav } from './sidebar-nav';

function document(id: string): ProjectDocument {
  return {
    id,
    projectId: 'project-1',
    title: id,
    filename: `${id}.pdf`,
    sourceType: 'upload',
    status: 'processed',
    error: null,
    chunkCount: 3,
    createdAt: '2026-12-23T10:00:00Z',
  };
}

describe('SidebarNav', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarNav],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();
  });

  function render(projectId: string | null = null): {
    readonly host: HTMLElement;
    readonly fixture: ReturnType<typeof TestBed.createComponent<SidebarNav>>;
  } {
    const fixture = TestBed.createComponent(SidebarNav);
    fixture.componentRef.setInput('projectId', projectId);
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, fixture };
  }

  function linkTo(host: HTMLElement, label: string): HTMLAnchorElement | undefined {
    return Array.from(host.querySelectorAll('a')).find((a) => a.textContent?.includes(label));
  }

  it('renders all five nav labels', () => {
    const text = render().host.textContent ?? '';
    for (const label of ['Projects', 'Documents', 'Indicators', 'Export & Synthesis', 'Settings']) {
      expect(text).toContain(label);
    }
  });

  it('links Documents and Indicators to the pages of the project', () => {
    const { host } = render('project-1');
    expect(linkTo(host, 'Documents')?.getAttribute('href')).toBe('/project/project-1/documents');
    expect(linkTo(host, 'Indicators')?.getAttribute('href')).toBe('/project/project-1/indicators');
  });

  it('renders Documents and Indicators as buttons while no project is known', () => {
    const { host } = render(null);
    expect(linkTo(host, 'Documents')).toBeUndefined();
    expect(linkTo(host, 'Indicators')).toBeUndefined();
  });

  it('links Projects to the root, with or without a project', () => {
    expect(linkTo(render(null).host, 'Projects')?.getAttribute('href')).toBe('/');
    expect(linkTo(render('project-1').host, 'Projects')?.getAttribute('href')).toBe('/');
  });

  it('marks Projects as the current page only at the root', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [SidebarNav],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: '', pathMatch: 'full', children: [] },
          { path: 'new-project', children: [] },
        ]),
      ],
    }).compileComponents();
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(SidebarNav);
    const host = fixture.nativeElement as HTMLElement;

    fixture.detectChanges();

    await router.navigateByUrl('/');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(linkTo(host, 'Projects')?.getAttribute('aria-current')).toBe('page');

    await router.navigateByUrl('/new-project');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(linkTo(host, 'Projects')?.getAttribute('aria-current')).toBeNull();
  });

  it('renders placeholder items as buttons, not anchors', () => {
    const { host } = render('project-1');
    const anchorTexts = Array.from(host.querySelectorAll('a')).map((a) => a.textContent ?? '');
    for (const label of ['Export & Synthesis', 'Settings']) {
      expect(anchorTexts.some((t) => t.includes(label))).toBe(false);
    }
  });

  it('shows no Projects badge before the projects have loaded', () => {
    const { host } = render(null);
    expect(linkTo(host, 'Projects')?.querySelector('span.rounded')).toBeNull();
  });

  it('shows the number of projects as the Projects badge once they have loaded', () => {
    TestBed.inject(ProjectApiService).list = () =>
      of([projectSummary({ id: 'a' }), projectSummary({ id: 'b' })]);
    TestBed.inject(ProjectStateService).load();
    const { host } = render(null);
    expect(linkTo(host, 'Projects')?.querySelector('span.rounded')?.textContent?.trim()).toBe('2');
  });

  it('shows no Projects badge when the user has no projects', () => {
    TestBed.inject(ProjectApiService).list = () => of([]);
    TestBed.inject(ProjectStateService).load();
    const { host } = render(null);
    expect(linkTo(host, 'Projects')?.querySelector('span.rounded')).toBeNull();
  });

  it('shows no Documents badge while no project is known', () => {
    TestBed.inject(DocumentApiService).list = () => of([document('a')]);
    TestBed.inject(DocumentStateService).load('project-1');
    const { host } = render(null);
    expect(host.textContent).not.toMatch(/Documents\s*1/);
  });

  it('shows no Documents badge before the documents are known', () => {
    const { host } = render('project-1');
    expect(linkTo(host, 'Documents')?.querySelector('span.rounded')).toBeNull();
  });

  it('shows the number of documents of the project as the Documents badge', () => {
    TestBed.inject(DocumentApiService).list = () =>
      of([document('a'), document('b'), document('c')]);
    TestBed.inject(DocumentStateService).load('project-1');
    const { host } = render('project-1');
    expect(linkTo(host, 'Documents')?.textContent).toContain('3');
  });

  it('renders the user name, role and initials', () => {
    const text = render().host.textContent ?? '';
    expect(text).toContain('Prof. Radu Vasile');
    expect(text).toContain('QA Director · UPT');
    expect(text).toContain('RV');
  });

  it('exposes an accessible overflow menu button', () => {
    const menu = render().host.querySelector('button[aria-label="User menu"]');
    expect(menu).toBeTruthy();
  });

  it('links the New project button to the wizard', () => {
    const { host } = render();
    expect(linkTo(host, 'New project')?.getAttribute('href')).toBe('/new-project');
  });

  describe('mobile menu', () => {
    function menuButton(host: HTMLElement): HTMLButtonElement {
      const button = host.querySelector<HTMLButtonElement>('button[aria-controls="sidebar-panel"]');
      if (button === null) {
        throw new Error('Menu button not found');
      }
      return button;
    }

    it('opens with the menu button and closes with Escape', () => {
      const { host, fixture } = render();
      expect(menuButton(host).getAttribute('aria-expanded')).toBe('false');

      menuButton(host).click();
      fixture.detectChanges();
      expect(menuButton(host).getAttribute('aria-expanded')).toBe('true');
      expect(host.querySelector('div.fixed[aria-hidden="true"]')).toBeTruthy();

      globalThis.document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(menuButton(host).getAttribute('aria-expanded')).toBe('false');
      expect(host.querySelector('div.fixed[aria-hidden="true"]')).toBeNull();
    });

    it('closes from the close button', () => {
      const { host, fixture } = render();
      menuButton(host).click();
      fixture.detectChanges();

      host.querySelector<HTMLButtonElement>('button[aria-label="Close navigation menu"]')?.click();
      fixture.detectChanges();

      expect(menuButton(host).getAttribute('aria-expanded')).toBe('false');
    });

    it('has no detectable accessibility violations', async () => {
      const { host } = render('project-1');
      const results = await axe.run(host, {
        rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
      });
      expect(results.violations).toEqual([]);
    });
  });
});
