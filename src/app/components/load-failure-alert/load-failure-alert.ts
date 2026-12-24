import { Component, computed, input, output } from '@angular/core';

import { LoadFailure } from '../../models/indicator-screen-state.model';
import { describeLoadFailure, isRetryableLoadFailure } from '../../services/indicator-selectors';

@Component({
  selector: 'app-load-failure-alert',
  host: {
    class: 'block',
  },
  templateUrl: './load-failure-alert.html',
})
export class LoadFailureAlert {
  readonly failure = input.required<LoadFailure>();

  readonly retry = output<void>();

  protected readonly message = computed<string>(() => describeLoadFailure(this.failure()));
  protected readonly retryable = computed<boolean>(() => isRetryableLoadFailure(this.failure()));
}
