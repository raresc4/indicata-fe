import { Component, input } from '@angular/core';

@Component({
  selector: 'app-indicator-editor-header',
  host: {
    class: 'border-outline-variant mb-8 block border-b pb-6',
  },
  templateUrl: './indicator-editor-header.html',
})
export class IndicatorEditorHeader {
  readonly code = input.required<string>();
  readonly title = input.required<string>();
}
