import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-indicator-empty-view',
  host: {
    class:
      'border-outline-variant bg-surface flex min-h-[460px] flex-col items-center justify-center rounded-lg border p-6 text-center sm:p-12',
  },
  templateUrl: './indicator-empty-view.html',
})
export class IndicatorEmptyView {
  readonly batchPending = input<boolean>(false);
  readonly generate = output<void>();
  readonly uploadSources = output<void>();
}
