import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { beforeEach, describe, expect, it } from 'vitest';

import { UNIVERSITIES } from '../../mocks/universities.mock';
import { WizardStateService } from '../../services/wizard-state.service';
import { ProjectSetupWizardPage } from './project-setup-wizard-page';

describe('ProjectSetupWizardPage', () => {
  let state: WizardStateService;

  function render(): {
    fixture: ReturnType<typeof TestBed.createComponent<ProjectSetupWizardPage>>;
    host: HTMLElement;
  } {
    const fixture = TestBed.createComponent(ProjectSetupWizardPage);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProjectSetupWizardPage],
      providers: [provideRouter([]), provideHttpClient()],
    });
    state = TestBed.inject(WizardStateService);
  });

  it('renders inside the sidebar layout with a single main landmark', () => {
    const { host } = render();

    expect(host.querySelector('app-sidebar-nav')).toBeTruthy();
    expect(host.querySelectorAll('main').length).toBe(1);
    expect(host.querySelector('main')?.querySelector('app-wizard-stepper')).toBeTruthy();
    const buttonLabels = Array.from(host.querySelectorAll('button')).map((button) =>
      (button.textContent ?? '').trim(),
    );
    expect(buttonLabels).not.toContain('Cancel');
  });

  it('starts from a clean wizard each time the page is opened', () => {
    state.patchStep({ faculty: 'Left over', university: UNIVERSITIES[0] });
    state.goNext();
    state.patchStep({ reportName: 'Left over' });

    const { host } = render();

    expect(state.snapshot.step).toBe(1);
    expect(state.snapshot.values.faculty).toBe('');
    expect(state.snapshot.values.reportName).toBe('');
    expect(host.querySelector('main h1')?.textContent).toContain('What are you evaluating?');
  });

  it('reports the real number of steps on the first step', () => {
    const { host } = render();

    expect((host.textContent ?? '').replace(/\s+/g, ' ')).toContain('Step 1 of 3');
  });

  it('has no detectable accessibility violations', async () => {
    const { host } = render();

    const results = await axe.run(host, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
