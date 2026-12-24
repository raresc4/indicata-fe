import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Editor } from '@tiptap/core';
import { Subject, debounceTime, fromEvent } from 'rxjs';

import { IndicatorContent } from '../../models/indicator-content.model';
import { EditorDoc, fromEditorDoc, toEditorDoc } from '../../services/indicator-editor-model';
import { removeUnsourcedAt } from '../../services/indicator-editor-commands';
import { indicatorEditorExtensions } from '../../services/indicator-editor-extensions';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { IndicatorSelectionToolbar } from '../indicator-selection-toolbar/indicator-selection-toolbar';

type MarkerMenuKind = 'unsourced' | 'missing-doc';

interface MarkerMenu {
  readonly kind: MarkerMenuKind;
  readonly top: number;
  readonly left: number;
  readonly pos: number;
}

function scrollElementIntoView(element: Element): void {
  const scroll = (element as HTMLElement).scrollIntoView;
  if (typeof scroll === 'function') {
    scroll.call(element, { block: 'nearest' });
  }
}

@Component({
  selector: 'app-indicator-draft-view',
  imports: [IndicatorSelectionToolbar],
  styleUrl: './indicator-draft-view.scss',
  host: {
    class: 'border-outline-variant bg-surface block rounded-lg border p-5 sm:p-8 lg:p-12',
    '(document:keydown.escape)': 'dismissMarkerMenu()',
    '(document:click)': 'onDocumentClick($event)',
    '(window:resize)': 'closeMarkerMenu()',
  },
  templateUrl: './indicator-draft-view.html',
})
export class IndicatorDraftView {
  private readonly state = inject(IndicatorStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly content = input.required<IndicatorContent>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly toolbar = viewChild(IndicatorSelectionToolbar);
  private readonly markerMenuEl = viewChild<ElementRef<HTMLElement>>('markerMenuEl');

  protected readonly editorRef = signal<Editor | null>(null);
  protected readonly markerMenu = signal<MarkerMenu | null>(null);

  private editor: Editor | null = null;
  private applyingProgrammatic = false;
  private pendingEdit = false;
  private lastEmittedContent: IndicatorContent | null = null;
  private activeMarker: HTMLElement | null = null;
  private readonly updates = new Subject<void>();

  constructor() {
    this.updates
      .pipe(debounceTime(600), takeUntilDestroyed())
      .subscribe(() => this.applyPendingEdit());

    this.state.flushRequests$.pipe(takeUntilDestroyed()).subscribe(() => this.applyPendingEdit());

    fromEvent(document, 'scroll', { capture: true, passive: true })
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.closeMarkerMenu());

    effect(() => {
      this.markerMenuEl()?.nativeElement.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });

    this.state.selectedSourceId$
      .pipe(takeUntilDestroyed())
      .subscribe((ref) => this.emphasizeChips(ref));

    afterNextRender(() => {
      this.createEditor();
    });

    effect(() => {
      const next = this.content();
      const editor = this.editor;
      if (editor === null) {
        return;
      }
      if (next === this.lastEmittedContent) {
        this.lastEmittedContent = null;
        return;
      }
      this.pendingEdit = false;
      this.applyingProgrammatic = true;
      editor.commands.setContent(toEditorDoc(next) as unknown as Record<string, unknown>);
      this.applyingProgrammatic = false;
      this.labelChips();
      this.emphasizeChips(this.state.snapshot.selectedSourceId);
    });

    this.destroyRef.onDestroy(() => this.teardown());
  }

  private applyPendingEdit(): void {
    const editor = this.editor;
    if (editor === null || !this.pendingEdit) {
      return;
    }
    this.pendingEdit = false;
    const edited = fromEditorDoc(editor.getJSON() as unknown as EditorDoc);
    this.lastEmittedContent = edited;
    this.state.applyEdit(edited);
  }

  private createEditor(): void {
    const editor = new Editor({
      element: this.host().nativeElement,
      extensions: [...indicatorEditorExtensions()],
      content: toEditorDoc(this.content()) as unknown as Record<string, unknown>,
      editable: true,
      editorProps: {
        attributes: { 'aria-label': 'Indicator draft content' },
      },
    });
    editor.on('update', () => {
      if (this.applyingProgrammatic) {
        return;
      }
      this.pendingEdit = true;
      this.state.markDirty();
      this.updates.next();
    });
    editor.on('selectionUpdate', () => this.syncToolbar());
    editor.on('transaction', () => this.syncToolbar());
    editor.on('blur', ({ event }) => {
      if (!this.toolbar()?.owns(event.relatedTarget)) {
        this.toolbar()?.dismiss();
      }
    });
    editor.view.dom.addEventListener('click', this.onPointer);
    editor.view.dom.addEventListener('keydown', this.onKeydown);
    this.editor = editor;
    this.editorRef.set(editor);
    this.labelChips();
    this.emphasizeChips(this.state.snapshot.selectedSourceId);
  }

  private syncToolbar(): void {
    this.toolbar()?.sync();
  }

  private labelChips(): void {
    const editor = this.editor;
    if (editor === null) {
      return;
    }
    const sources = this.state.snapshot.sources;
    const chips = editor.view.dom.querySelectorAll<HTMLElement>('[data-source-ref]');
    chips.forEach((chip) => {
      const ref = Number(chip.getAttribute('data-source-ref'));
      const source = sources.find((candidate) => candidate.ref === ref);
      const label =
        source === undefined ? `Citation ${ref}` : `Citation ${ref}, ${source.documentTitle}`;
      chip.setAttribute('aria-label', label);
    });
  }

  private emphasizeChips(ref: number | null): void {
    const editor = this.editor;
    if (editor === null) {
      return;
    }
    const chips = editor.view.dom.querySelectorAll<HTMLElement>('[data-source-ref]');
    let first: HTMLElement | null = null;
    chips.forEach((chip) => {
      const match = ref !== null && Number(chip.getAttribute('data-source-ref')) === ref;
      if (match) {
        chip.setAttribute('data-chip-active', '');
        if (first === null) {
          first = chip;
        }
      } else {
        chip.removeAttribute('data-chip-active');
      }
    });
    if (first !== null) {
      scrollElementIntoView(first);
    }
  }

  private readonly onPointer = (event: Event): void => {
    this.activate(event.target, event);
  };

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    if (this.activate(event.target, event)) {
      event.preventDefault();
    }
  };

  private activate(target: EventTarget | null, event: Event): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const chip = target.closest<HTMLElement>('[data-source-ref]');
    if (chip !== null) {
      return this.activateChip(chip);
    }
    const unsourced = target.closest<HTMLElement>('[data-unsourced]');
    if (unsourced !== null) {
      this.openMarkerMenu('unsourced', unsourced, event);
      return true;
    }
    const missingDoc = target.closest<HTMLElement>('[data-missing-doc]');
    if (missingDoc !== null) {
      this.openMarkerMenu('missing-doc', missingDoc, event);
      return true;
    }
    return false;
  }

  private activateChip(chip: HTMLElement): boolean {
    const ref = Number(chip.getAttribute('data-source-ref'));
    if (!Number.isFinite(ref)) {
      return false;
    }
    this.state.highlightCitation(ref);
    this.state.selectSource(ref);
    return true;
  }

  private openMarkerMenu(kind: MarkerMenuKind, marker: HTMLElement, event: Event): void {
    const editor = this.editor;
    if (editor === null) {
      return;
    }
    const pos = editor.view.posAtDOM(marker, 0);
    const rect = marker.getBoundingClientRect();
    this.activeMarker = marker;
    this.markerMenu.set({ kind, pos, top: rect.bottom + 4, left: rect.left });
    event.preventDefault();
  }

  protected onDocumentClick(event: Event): void {
    if (this.markerMenu() === null) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Node)) {
      return;
    }
    if (
      this.markerMenuEl()?.nativeElement.contains(target) ||
      this.activeMarker?.contains(target)
    ) {
      return;
    }
    this.closeMarkerMenu();
  }

  protected onMenuKeydown(event: KeyboardEvent): void {
    const menu = this.markerMenuEl()?.nativeElement;
    if (menu === undefined) {
      return;
    }
    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const index = items.findIndex((item) => item === document.activeElement);
    const last = items.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        items[index >= last ? 0 : index + 1]?.focus();
        break;
      case 'ArrowUp':
        items[index <= 0 ? last : index - 1]?.focus();
        break;
      case 'Home':
        items[0]?.focus();
        break;
      case 'End':
        items[last]?.focus();
        break;
      case 'Tab':
        this.dismissMarkerMenu();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  protected closeMarkerMenu(): void {
    if (this.markerMenu() === null) {
      return;
    }
    this.markerMenu.set(null);
    this.activeMarker = null;
  }

  protected dismissMarkerMenu(): void {
    if (this.markerMenu() === null) {
      return;
    }
    const marker = this.activeMarker;
    this.markerMenu.set(null);
    this.activeMarker = null;
    marker?.focus();
  }

  protected findSource(): void {
    this.state.setEvidenceTab('sources');
    this.dismissMarkerMenu();
  }

  protected removeClaim(pos: number): void {
    const editor = this.editor;
    if (editor !== null && removeUnsourcedAt(editor, pos)) {
      const edited = fromEditorDoc(editor.getJSON() as unknown as EditorDoc);
      this.lastEmittedContent = edited;
      this.state.applyEdit(edited);
    }
    this.dismissMarkerMenu();
  }

  protected uploadDocument(): void {
    const projectId = this.state.currentProjectId;
    this.dismissMarkerMenu();
    if (projectId !== null) {
      void this.router.navigate(['/project', projectId, 'documents']);
    }
  }

  private teardown(): void {
    const editor = this.editor;
    if (editor === null) {
      return;
    }
    editor.view.dom.removeEventListener('click', this.onPointer);
    editor.view.dom.removeEventListener('keydown', this.onKeydown);
    editor.destroy();
    this.editor = null;
    this.editorRef.set(null);
  }
}
