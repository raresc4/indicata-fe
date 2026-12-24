import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';

import { ProjectIndicatorCounts } from '../../models/project-summary.model';
import { ProjectProgress } from './project-progress';

function render(counts: ProjectIndicatorCounts): HTMLElement {
  const fixture = TestBed.createComponent(ProjectProgress);
  fixture.componentRef.setInput('counts', counts);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function text(host: HTMLElement): string {
  return (host.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('ProjectProgress', () => {
  it('shows the ready count, the percentage and a progress bar', () => {
    const host = render({ total: 39, empty: 8, generating: 14, ready: 12, failed: 5 });

    expect(text(host)).toContain('12 of 39 indicators ready');
    expect(text(host)).toContain('31%');
    const bar = host.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('31');
    expect(bar?.getAttribute('aria-label')).toBe('Indicators ready');
  });

  it('lists only the statuses that have indicators', () => {
    const host = render({ total: 10, empty: 4, generating: 0, ready: 6, failed: 0 });

    const items = Array.from(host.querySelectorAll('li')).map((item) => text(item));
    expect(items).toEqual(['6 ready', '4 empty']);
  });

  it('sizes the segments from the counts', () => {
    const host = render({ total: 4, empty: 1, generating: 1, ready: 2, failed: 0 });

    const widths = Array.from(
      host.querySelectorAll<HTMLElement>('[role="progressbar"] > span'),
    ).map((segment) => segment.style.width);
    expect(widths).toEqual(['50%', '25%', '0%']);
  });

  it('shows a message and no bar when the level has no indicators', () => {
    const host = render({ total: 0, empty: 0, generating: 0, ready: 0, failed: 0 });

    expect(text(host)).toContain('No indicators for this level yet');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('has no detectable accessibility violations', async () => {
    const host = render({ total: 10, empty: 2, generating: 1, ready: 6, failed: 1 });

    const results = await axe.run(host, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
