import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { LoginPage } from './components/login-page/login-page';
import { ProjectsPage } from './components/projects-page/projects-page';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the login page at /login', async () => {
    const harness = await RouterTestingHarness.create();
    const activated = await harness.navigateByUrl('/login');
    expect(activated).toBeInstanceOf(LoginPage);
  });

  it('should render the projects page at the empty path', async () => {
    const harness = await RouterTestingHarness.create();
    const activated = await harness.navigateByUrl('/');
    expect(activated).toBeInstanceOf(ProjectsPage);
    expect(TestBed.inject(Location).path()).toBe('');
  });

  it('should redirect unknown paths to the projects page', async () => {
    const harness = await RouterTestingHarness.create();
    const activated = await harness.navigateByUrl('/does-not-exist');
    expect(activated).toBeInstanceOf(ProjectsPage);
    expect(TestBed.inject(Location).path()).toBe('');
  });
});
