import { afterNextRender, Injector } from '@angular/core';

export function focusFirstInvalid(root: HTMLElement, injector: Injector): void {
  afterNextRender(
    () => {
      root.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
    { injector },
  );
}
