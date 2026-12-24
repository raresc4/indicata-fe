import { CdkTrapFocus } from '@angular/cdk/a11y';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { SidebarNavItem } from '../../models/sidebar-nav-item.model';
import { DocumentStateService } from '../../services/document-state.service';
import { ProjectStateService } from '../../services/project-state.service';

const DESKTOP_MIN_WIDTH = 768;

@Component({
  selector: 'app-sidebar-nav',
  imports: [RouterLink, RouterLinkActive, NgTemplateOutlet, CdkTrapFocus],
  host: {
    class: 'bg-surface border-outline-variant flex shrink-0 flex-col md:h-dvh md:w-60 md:border-r',
    '(document:keydown.escape)': 'closeMenu()',
    '(window:resize)': 'onResize($event)',
  },
  templateUrl: './sidebar-nav.html',
})
export class SidebarNav {
  readonly projectId = input<string | null>(null);

  protected readonly menuOpen = signal(false);
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');

  constructor() {
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  protected openMenu(): void {
    this.menuOpen.set(true);
  }

  protected closeMenu(): void {
    if (!this.menuOpen()) {
      return;
    }
    this.menuOpen.set(false);
    this.menuButton()?.nativeElement.focus();
  }

  protected onResize(event: UIEvent): void {
    const target = event.target as Window;
    if (target.innerWidth >= DESKTOP_MIN_WIDTH) {
      this.menuOpen.set(false);
    }
  }

  private readonly documentState = toSignal(inject(DocumentStateService).state$, {
    requireSync: true,
  });
  private readonly projectCount = toSignal(inject(ProjectStateService).projectCount$, {
    requireSync: true,
  });

  protected readonly navItems = computed<readonly SidebarNavItem[]>(() => {
    const projectId = this.projectId();
    const documents = this.documentState();
    const projectCount = this.projectCount();
    const documentCount = documents.loaded ? documents.documents.length : 0;
    return [
      {
        id: 'projects',
        label: 'Projects',
        icon: 'projects',
        path: '/',
        exact: true,
        badge: projectCount !== null && projectCount > 0 ? projectCount : undefined,
      },
      {
        id: 'documents',
        label: 'Documents',
        icon: 'documents',
        path: projectId === null ? undefined : `/project/${projectId}/documents`,
        badge: projectId !== null && documentCount > 0 ? documentCount : undefined,
      },
      {
        id: 'indicators',
        label: 'Indicators',
        icon: 'indicators',
        path: projectId === null ? undefined : `/project/${projectId}/indicators`,
      },
      { id: 'export', label: 'Export & Synthesis', icon: 'export' },
      { id: 'settings', label: 'Settings', icon: 'settings' },
    ];
  });

  protected readonly userName = 'Prof. Radu Vasile';
  protected readonly userRole = 'QA Director · UPT';

  protected readonly initials = computed(() =>
    this.userName
      .split(/\s+/)
      .filter((part) => /\p{L}/u.test(part))
      .slice(-2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join(''),
  );
}
