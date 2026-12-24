import { Component, input } from '@angular/core';

@Component({
  selector: 'app-auth-card-header',
  templateUrl: './auth-card-header.html',
  host: { class: 'block' },
})
export class AuthCardHeader {
  readonly heading = input.required<string>();
}
