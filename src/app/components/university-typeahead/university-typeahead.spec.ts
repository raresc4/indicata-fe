import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { UNIVERSITIES } from '../../mocks/universities.mock';
import { University } from '../../models/university.model';
import { UniversityTypeahead } from './university-typeahead';

@Component({
  imports: [ReactiveFormsModule, UniversityTypeahead],
  template: `<app-university-typeahead [formControl]="control" />`,
})
class HostComponent {
  readonly control = new FormControl<University | null>(null);
}

function inputOf(fixture: ComponentFixture<HostComponent>): HTMLInputElement {
  return fixture.nativeElement.querySelector('input') as HTMLInputElement;
}

function optionLabels(): string[] {
  return Array.from(document.querySelectorAll('mat-option')).map(
    (option) => option.textContent?.trim() ?? '',
  );
}

async function settle(fixture: ComponentFixture<HostComponent>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

function type(fixture: ComponentFixture<HostComponent>, text: string): void {
  const input = inputOf(fixture);
  input.value = text;
  input.dispatchEvent(new Event('input'));
}

describe('UniversityTypeahead', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    await settle(fixture);
  });

  afterEach(() => {
    fixture.destroy();
    document.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  it('shows the name of a restored university in the input', async () => {
    host.control.setValue(UNIVERSITIES[0]);
    await settle(fixture);

    expect(inputOf(fixture).value).toBe(UNIVERSITIES[0].name);
  });

  it('lists every university when a restored university is focused', async () => {
    host.control.setValue(UNIVERSITIES[0]);
    await settle(fixture);

    inputOf(fixture).dispatchEvent(new Event('focusin'));
    await settle(fixture);

    expect(optionLabels().length).toBe(UNIVERSITIES.length);
    expect(optionLabels()[0]).toContain('check');
  });

  it('filters the list and clears the selection when the text is edited', async () => {
    host.control.setValue(UNIVERSITIES[0]);
    await settle(fixture);

    inputOf(fixture).dispatchEvent(new Event('focusin'));
    type(fixture, UNIVERSITIES[0].name.slice(0, -1));
    await settle(fixture);

    expect(host.control.value).toBeNull();
    expect(optionLabels().length).toBeGreaterThan(0);
    expect(optionLabels().length).toBeLessThan(UNIVERSITIES.length);
  });

  it('writes the chosen university to the form control', async () => {
    inputOf(fixture).dispatchEvent(new Event('focusin'));
    await settle(fixture);

    const options = document.querySelectorAll<HTMLElement>('mat-option');
    options[1].click();
    await settle(fixture);

    expect(host.control.value).toEqual(UNIVERSITIES[1]);
    expect(inputOf(fixture).value).toBe(UNIVERSITIES[1].name);
  });

  it('clears the input when the control is reset', async () => {
    host.control.setValue(UNIVERSITIES[0]);
    await settle(fixture);

    host.control.setValue(null);
    await settle(fixture);

    expect(inputOf(fixture).value).toBe('');
  });
});
