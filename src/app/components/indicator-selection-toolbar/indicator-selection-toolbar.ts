import { Component, ElementRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatMenuModule } from '@angular/material/menu';
import { Editor } from '@tiptap/core';
import { fromEvent } from 'rxjs';

import { IndicatorSource } from '../../models/indicator-source.model';
import {
  SelectionRange,
  applyRewrite,
  hasTextSelection,
  insertCitation,
  selectedText,
} from '../../services/indicator-editor-commands';
import { IndicatorApiService } from '../../services/indicator-api.service';
import { IndicatorStateService } from '../../services/indicator-state.service';

const TOOLBAR_HALF_WIDTH = 190;
const VIEWPORT_MARGIN = 8;

interface ToolbarPosition {
  readonly top: number;
  readonly left: number;
}

@Component({
  selector: 'app-indicator-selection-toolbar',
  imports: [MatMenuModule],
  host: {
    '(document:keydown.escape)': 'dismiss()',
    '(window:resize)': 'dismiss()',
  },
  templateUrl: './indicator-selection-toolbar.html',
})
export class IndicatorSelectionToolbar {
  private readonly state = inject(IndicatorStateService);
  private readonly api = inject(IndicatorApiService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly editor = input.required<Editor>();

  protected readonly visible = signal(false);
  protected readonly position = signal<ToolbarPosition | null>(null);
  protected readonly rewriting = signal(false);

  constructor() {
    fromEvent(document, 'scroll', { capture: true, passive: true })
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.hide());
  }

  protected sources(): readonly IndicatorSource[] {
    return this.state.snapshot.sources;
  }

  sync(): void {
    const editor = this.editor();
    if (!hasTextSelection(editor)) {
      this.hide();
      return;
    }
    this.position.set(this.coords(editor));
    this.visible.set(true);
  }

  owns(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) {
      return false;
    }
    if (this.element.nativeElement.contains(target)) {
      return true;
    }
    return target instanceof Element && target.closest('.mat-mdc-menu-panel') !== null;
  }

  private coords(editor: Editor): ToolbarPosition {
    const { from, to } = editor.state.selection;
    try {
      const start = editor.view.coordsAtPos(from);
      const end = editor.view.coordsAtPos(to);
      const center = (start.left + end.right) / 2;
      const minLeft = TOOLBAR_HALF_WIDTH + VIEWPORT_MARGIN;
      const maxLeft = Math.max(minLeft, window.innerWidth - TOOLBAR_HALF_WIDTH - VIEWPORT_MARGIN);
      return {
        top: Math.max(start.top - 48, VIEWPORT_MARGIN),
        left: Math.min(Math.max(center, minLeft), maxLeft),
      };
    } catch {
      return { top: VIEWPORT_MARGIN, left: VIEWPORT_MARGIN + TOOLBAR_HALF_WIDTH };
    }
  }

  dismiss(): void {
    this.hide();
  }

  private hide(): void {
    this.visible.set(false);
    this.position.set(null);
  }

  private currentRange(): SelectionRange {
    const { from, to } = this.editor().state.selection;
    return { from, to };
  }

  protected toggleBold(): void {
    this.editor().chain().focus().toggleBold().run();
  }

  protected toggleItalic(): void {
    this.editor().chain().focus().toggleItalic().run();
  }

  protected addCitation(sourceRef: number): void {
    insertCitation(this.editor(), this.currentRange(), sourceRef);
    this.hide();
  }

  protected rewrite(): void {
    const code = this.state.snapshot.activeIndicator?.code;
    if (code === undefined || this.rewriting()) {
      return;
    }
    const editor = this.editor();
    const range = this.currentRange();
    const selection = selectedText(editor, range);
    this.rewriting.set(true);
    this.api.rewrite(code, selection).subscribe({
      next: (result) => {
        applyRewrite(editor, range, result);
        this.rewriting.set(false);
        this.hide();
      },
      error: () => {
        this.rewriting.set(false);
      },
    });
  }
}
