import { Component, computed, DestroyRef, forwardRef, inject, input, signal } from '@angular/core';
import {
  ControlValueAccessor,
  FormControl,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { University } from '../../models/university.model';
import { UNIVERSITIES } from '../../mocks/universities.mock';
import { filterUniversities } from '../../services/wizard-validators';

@Component({
  selector: 'app-university-typeahead',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatAutocompleteModule],
  templateUrl: './university-typeahead.html',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UniversityTypeahead),
      multi: true,
    },
  ],
})
export class UniversityTypeahead implements ControlValueAccessor {
  private readonly destroyRef = inject(DestroyRef);

  readonly options = input<readonly University[]>(UNIVERSITIES);
  readonly invalid = input<boolean>(false);
  readonly errorId = input<string | null>(null);

  protected readonly describedBy = computed<string | null>(() =>
    this.invalid() ? this.errorId() : null,
  );

  protected readonly queryControl = new FormControl<string | University>('', {
    nonNullable: true,
  });
  protected readonly selected = signal<University | null>(null);
  protected readonly query = signal<string>('');

  protected readonly filtered = computed<readonly University[]>(() => {
    const current = this.selected();
    if (current !== null && this.query() === current.name) {
      return this.options();
    }
    return filterUniversities(this.options(), this.query());
  });

  protected readonly hasResults = computed<boolean>(() => this.filtered().length > 0);

  private onChange: (value: University | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.queryControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      if (typeof value === 'string') {
        this.query.set(value);
        const current = this.selected();
        if (current !== null && value !== current.name) {
          this.selected.set(null);
          this.onChange(null);
        }
        return;
      }
      this.selected.set(value);
      this.query.set(value.name);
      this.onChange(value);
      this.onTouched();
    });
  }

  protected displayWith(value: string | University | null): string {
    if (value === null) {
      return '';
    }
    return typeof value === 'string' ? value : value.name;
  }

  protected onBlur(): void {
    this.onTouched();
  }

  writeValue(value: University | null): void {
    this.selected.set(value);
    this.query.set(this.displayWith(value));
    this.queryControl.setValue(value ?? '', { emitEvent: false });
  }

  registerOnChange(fn: (value: University | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    if (isDisabled) {
      this.queryControl.disable({ emitEvent: false });
    } else {
      this.queryControl.enable({ emitEvent: false });
    }
  }
}
