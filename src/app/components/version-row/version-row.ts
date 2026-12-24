import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

import { IndicatorVersion, VersionOrigin } from '../../models/indicator-version.model';

interface OriginPresentation {
  readonly label: string;
  readonly chip: string;
}

const ORIGIN_PRESENTATION: Record<VersionOrigin, OriginPresentation> = {
  generated: {
    label: 'Generated',
    chip: 'bg-surface-container-high text-on-surface-variant',
  },
  edited: {
    label: 'Edited',
    chip: 'bg-primary-container text-on-primary-container',
  },
  unified: {
    label: 'Unified',
    chip: 'bg-secondary-container text-on-secondary-container',
  },
};

@Component({
  selector: 'app-version-row',
  imports: [DatePipe],
  host: {
    class: 'block',
  },
  templateUrl: './version-row.html',
})
export class VersionRow {
  readonly version = input.required<IndicatorVersion>();
  readonly selected = input<boolean>(false);
  readonly active = input<boolean>(false);
  readonly pickLabel = input<string>('');

  readonly select = output<string>();
  readonly load = output<string>();

  protected readonly originPresentation = computed<OriginPresentation>(
    () => ORIGIN_PRESENTATION[this.version().origin],
  );

  protected readonly loadButtonClasses = computed<string>(() =>
    this.active()
      ? 'border-primary bg-primary text-on-primary hover:bg-primary/90'
      : 'border-outline-variant text-on-surface hover:border-primary hover:text-primary',
  );

  protected emitSelect(): void {
    this.select.emit(this.version().id);
  }

  protected emitLoad(): void {
    this.load.emit(this.version().id);
  }
}
