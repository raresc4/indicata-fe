import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import axe from 'axe-core';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProjectDocument } from '../../models/document.model';
import { DocumentApiService } from '../../services/document-api.service';
import { DocumentStateService } from '../../services/document-state.service';
import { DocumentsPage } from './documents-page';

function document(overrides: Partial<ProjectDocument> & { id: string }): ProjectDocument {
  return {
    projectId: 'project-1',
    title: `Document ${overrides.id}`,
    filename: `${overrides.id}.pdf`,
    sourceType: 'upload',
    status: 'processed',
    error: null,
    chunkCount: 12,
    createdAt: '2026-12-23T10:00:00Z',
    ...overrides,
  };
}

const READY = document({ id: 'ready', title: 'Carta Universității', chunkCount: 128 });
const PROCESSING = document({ id: 'processing', status: 'pending', chunkCount: 0 });
const FAILED = document({
  id: 'failed',
  status: 'failed',
  chunkCount: 0,
  error: 'No readable text was found',
});

function activatedRouteStub(projectId: string): Partial<ActivatedRoute> {
  return {
    snapshot: { paramMap: convertToParamMap({ projectId }) } as ActivatedRoute['snapshot'],
  };
}

function text(fixture: { nativeElement: unknown }): string {
  return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
}

function buttonLabelled(host: HTMLElement, label: string): HTMLButtonElement {
  const button = host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (button === null) {
    throw new Error(`No button labelled ${label}`);
  }
  return button;
}

describe('DocumentsPage', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<DocumentsPage>>;
  let host: HTMLElement;
  let state: DocumentStateService;
  let api: DocumentApiService;
  let dialogResult: Observable<boolean | undefined>;
  let dialogOpen: ReturnType<typeof vi.fn>;

  function render(documents: readonly ProjectDocument[]): void {
    api.list = () => of(documents);
    fixture = TestBed.createComponent(DocumentsPage);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    dialogResult = of(true);
    dialogOpen = vi.fn(() => ({ afterClosed: () => dialogResult }));
    TestBed.configureTestingModule({
      imports: [DocumentsPage],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: activatedRouteStub('project-1') },
        { provide: MatDialog, useValue: { open: dialogOpen } },
      ],
    });
    api = TestBed.inject(DocumentApiService);
    state = TestBed.inject(DocumentStateService);
  });

  it('shows the drop zone, a first-steps hint and a disabled continue button when empty', () => {
    render([]);

    expect(text(fixture)).toContain('Drop PDFs here, or choose files');
    expect(text(fixture)).toContain('PDF only, up to 50 MB each');
    expect(text(fixture)).toContain('No documents yet.');
    const next = Array.from(host.querySelectorAll('button')).find((button) =>
      (button.textContent ?? '').includes('Go to indicators'),
    );
    expect(next?.disabled).toBe(true);
    expect(next?.getAttribute('aria-describedby')).toBe('continue-hint');
    expect(host.querySelector('#continue-hint')?.textContent).toContain('Add a PDF to continue.');
  });

  it('shows a status for each document', () => {
    render([READY, PROCESSING, FAILED]);

    const rows = host.querySelectorAll('li');
    expect(rows).toHaveLength(3);
    const content = text(fixture);
    expect(content).toContain('Carta Universității');
    expect(content).toContain('Ready · 128 passages');
    expect(content).toContain('Processing');
    expect(content).toContain('Failed');
    expect(content).toContain('No readable text was found');
    expect(content).toContain('Delete it, then upload a corrected copy.');
  });

  it('uses the singular for a single passage', () => {
    render([document({ id: 'one', chunkCount: 1 })]);

    expect(text(fixture)).toContain('Ready · 1 passage');
    expect(text(fixture)).not.toContain('1 passages');
  });

  it('summarises the documents in a status region', () => {
    render([READY, PROCESSING, FAILED]);

    const status = host.querySelector('[role="status"]');
    expect((status?.textContent ?? '').trim()).toBe(
      '3 documents · 1 ready · 1 processing · 1 failed',
    );
  });

  it('links to the indicators of the project once a document is ready', () => {
    render([READY]);

    const link = Array.from(host.querySelectorAll('main a')).find((anchor) =>
      (anchor.textContent ?? '').includes('Go to indicators'),
    );
    expect(link?.getAttribute('href')).toBe('/project/project-1/indicators');
  });

  it('links the sidebar to the pages of the project and shows the document count', () => {
    render([READY, PROCESSING]);

    const nav = host.querySelector('nav');
    expect(nav?.querySelector('a[href="/project/project-1/documents"]')?.textContent).toContain(
      '2',
    );
    expect(nav?.querySelector('a[href="/project/project-1/indicators"]')).not.toBeNull();
  });

  it('keeps continue disabled while documents are still processing and says why', () => {
    render([PROCESSING]);

    expect(host.querySelector('main a[href="/project/project-1/indicators"]')).toBeNull();
    expect(host.querySelector('#continue-hint')?.textContent).toContain(
      'Available once a document has finished processing.',
    );
  });

  it('uploads the files chosen in the picker and resets it', () => {
    render([]);
    const upload = vi.spyOn(state, 'upload').mockImplementation(() => undefined);
    const file = new File(['%PDF-1.7'], 'regulament.pdf', { type: 'application/pdf' });
    const input = host.querySelector<HTMLInputElement>('input[type="file"]');
    if (input === null) {
      throw new Error('No file input');
    }
    Object.defineProperty(input, 'files', { value: [file], configurable: true });

    input.dispatchEvent(new Event('change'));

    expect(upload).toHaveBeenCalledWith([file]);
    expect(input.value).toBe('');
  });

  it('accepts several PDFs in the picker', () => {
    render([]);

    const input = host.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input?.multiple).toBe(true);
    expect(input?.getAttribute('accept')).toBe('application/pdf,.pdf');
  });

  it('opens the picker from the drop zone button', () => {
    render([]);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]');
    const click = vi.spyOn(input as HTMLInputElement, 'click');
    const zone = Array.from(host.querySelectorAll('button')).find((button) =>
      (button.textContent ?? '').includes('Drop PDFs here'),
    );

    zone?.click();

    expect(click).toHaveBeenCalled();
  });

  it('uploads dropped files and highlights the drop zone while dragging', () => {
    render([]);
    const upload = vi.spyOn(state, 'upload').mockImplementation(() => undefined);
    const zone = Array.from(host.querySelectorAll('button')).find((button) =>
      (button.textContent ?? '').includes('Drop PDFs here'),
    ) as HTMLButtonElement;
    const file = new File(['%PDF-1.7'], 'carta.pdf', { type: 'application/pdf' });

    zone.dispatchEvent(new Event('dragover', { cancelable: true }));
    fixture.detectChanges();
    expect(zone.classList.contains('border-primary')).toBe(true);

    const drop = new Event('drop', { cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } });
    zone.dispatchEvent(drop);
    fixture.detectChanges();

    expect(upload).toHaveBeenCalledWith([file]);
    expect(zone.classList.contains('border-primary')).toBe(false);
  });

  it('asks for confirmation and removes the document when confirmed', () => {
    render([READY]);
    const remove = vi.spyOn(state, 'remove').mockImplementation(() => undefined);

    buttonLabelled(host, 'Delete Carta Universității').click();

    expect(dialogOpen).toHaveBeenCalledTimes(1);
    const config = dialogOpen.mock.calls[0][1] as { data: { title: string; confirmLabel: string } };
    expect(config.data.title).toBe('Delete this document?');
    expect(config.data.confirmLabel).toBe('Delete');
    expect(remove).toHaveBeenCalledWith('ready');
  });

  it('keeps the document when the confirmation is cancelled', () => {
    dialogResult = of(false);
    render([READY]);
    const remove = vi.spyOn(state, 'remove').mockImplementation(() => undefined);

    buttonLabelled(host, 'Delete Carta Universității').click();

    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps the document when the confirmation is dismissed', () => {
    dialogResult = of(undefined);
    render([READY]);
    const remove = vi.spyOn(state, 'remove').mockImplementation(() => undefined);

    buttonLabelled(host, 'Delete Carta Universității').click();

    expect(remove).not.toHaveBeenCalled();
  });

  it('shows upload and delete problems as alerts that can be dismissed', () => {
    render([READY]);
    state.upload([new File(['x'], 'notes.txt', { type: 'text/plain' })]);
    fixture.detectChanges();

    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('notes.txt');
    expect(alert?.textContent).toContain('Only PDF files can be uploaded.');

    buttonLabelled(host, 'Dismiss message about notes.txt').click();
    fixture.detectChanges();

    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('offers a retry when the documents cannot be loaded', () => {
    api.list = () => throwError(() => new Error('down'));
    fixture = TestBed.createComponent(DocumentsPage);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't load the documents.",
    );

    api.list = () => of([READY]);
    const retry = Array.from(host.querySelectorAll('button')).find((button) =>
      (button.textContent ?? '').includes('Retry'),
    );
    retry?.click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Carta Universității');
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows the documents of the project from the route', () => {
    const load = vi.spyOn(state, 'load');
    render([READY]);

    expect(load).toHaveBeenCalledWith('project-1');
  });

  it('has a single main landmark and a level-one heading', () => {
    render([READY]);

    expect(host.querySelectorAll('main')).toHaveLength(1);
    expect(host.querySelector('h1')?.textContent?.trim()).toBe('Documents');
  });

  it('has no detectable accessibility violations', async () => {
    render([READY, PROCESSING, FAILED]);

    const results = await axe.run(host, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });

    expect(results.violations).toEqual([]);
  });
});
