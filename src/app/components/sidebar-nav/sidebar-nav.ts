import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { SidebarNavItem } from '../../models/sidebar-nav-item.model';
import { DocumentStateService } from '../../services/document-state.service';

@Component({
  selector: 'app-sidebar-nav',
  imports: [RouterLink, RouterLinkActive, NgTemplateOutlet],
  host: {
    class: 'bg-surface border-outline-variant flex h-dvh w-60 shrink-0 flex-col border-r',
  },
  templateUrl: './sidebar-nav.html',
})
export class SidebarNav {
  readonly projectId = input<string | null>(null);

  private readonly documentState = toSignal(inject(DocumentStateService).state$, {
    requireSync: true,
  });

  protected readonly navItems = computed<readonly SidebarNavItem[]>(() => {
    const projectId = this.projectId();
    const documents = this.documentState();
    const documentCount = documents.loaded ? documents.documents.length : 0;
    return [
      { id: 'projects', label: 'Projects', icon: 'projects' },
      {
        id: 'documents',
        label: 'Documents',
        icon: 'documents',
        path: projectId === null ? undefined : `/project/${projectId}/documents`,
        badge: documentCount > 0 ? documentCount : undefined,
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
