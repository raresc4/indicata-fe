import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Editor } from '@tiptap/core';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

import { INDICATOR_A111, INDICATOR_A111_SOURCES } from '../../mocks/indicator-a111.mock';
import { IndicatorApiService } from '../../services/indicator-api.service';
import { indicatorEditorExtensions } from '../../services/indicator-editor-extensions';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { IndicatorSelectionToolbar } from './indicator-selection-toolbar';

const DOC = {
  type: 'doc',
  content: [
    {
      type: 'blockParagraph',
      attrs: { blockId: 'b1' },
      content: [{ type: 'text', text: 'alpha beta gamma' }],
    },
  ],
};

function makeEditor(): Editor {
  const element = document.createElement('div');
  document.body.appendChild(element);
  return new Editor({
    element,
    extensions: [...indicatorEditorExtensions()],
    content: DOC as unknown as Record<string, unknown>,
  });
}

describe('IndicatorSelectionToolbar', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;
  let editor: Editor;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorSelectionToolbar],
      providers: [provideHttpClient()],
    });
    state = TestBed.inject(IndicatorStateService);
    api = TestBed.inject(IndicatorApiService);
    vi.spyOn(state, 'snapshot', 'get').mockReturnValue({
      ...state.snapshot,
      activeIndicator: INDICATOR_A111,
      sources: INDICATOR_A111_SOURCES,
    });
    editor = makeEditor();
  });

  afterEach(() => {
    editor.destroy();
  });

  function render() {
    const fixture = TestBed.createComponent(IndicatorSelectionToolbar);
    fixture.componentRef.setInput('editor', editor);
    fixture.detectChanges();
    return fixture;
  }

  function selectAll(): void {
    editor.commands.focus();
    editor.commands.selectAll();
  }

  it('renders real focusable buttons when a selection is present', () => {
    const fixture = render();
    selectAll();
    fixture.componentInstance.sync();
    fixture.detectChanges();
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    expect(buttons.length).toBeGreaterThan(0);
    const labels = Array.from(buttons).map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(labels.some((l) => l?.includes('Bold'))).toBe(true);
  });

  it('rewrite calls IndicatorApiService.rewrite with the active code and selection', () => {
    const spy = vi.spyOn(api, 'rewrite').mockReturnValue(of('rewritten text'));
    const fixture = render();
    selectAll();
    fixture.componentInstance.sync();
    fixture.detectChanges();
    const rewriteButton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => b.textContent?.includes('rewrite'));
    rewriteButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(spy).toHaveBeenCalledTimes(1);
    const [code, selection] = spy.mock.calls[0];
    expect(code).toBe('A.1.1.1');
    expect(selection).toContain('alpha beta gamma');
  });

  it('dismiss hides the toolbar', () => {
    const fixture = render();
    selectAll();
    fixture.componentInstance.sync();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="toolbar"]')).not.toBeNull();
    fixture.componentInstance.dismiss();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="toolbar"]')).toBeNull();
  });

  function showToolbar(): ReturnType<typeof render> {
    const fixture = render();
    selectAll();
    fixture.componentInstance.sync();
    fixture.detectChanges();
    return fixture;
  }

  function toolbarElement(fixture: ReturnType<typeof render>): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector('[role="toolbar"]');
  }

  it('keeps the editor focused when a toolbar button is pressed', () => {
    const fixture = showToolbar();
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });

    toolbarElement(fixture)?.querySelector('button')?.dispatchEvent(press);

    expect(press.defaultPrevented).toBe(true);
  });

  it('centres on the selection and stays inside a narrow viewport', () => {
    const original = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true, writable: true });
    vi.spyOn(editor.view, 'coordsAtPos').mockReturnValue({
      top: 200,
      bottom: 220,
      left: 5,
      right: 5,
    });
    const fixture = showToolbar();

    const bar = toolbarElement(fixture) as HTMLElement;
    expect(bar.classList.contains('-translate-x-1/2')).toBe(true);
    expect(bar.style.left).toBe('198px');
    expect(bar.style.top).toBe('152px');

    vi.spyOn(editor.view, 'coordsAtPos').mockReturnValue({
      top: 200,
      bottom: 220,
      left: 5000,
      right: 5000,
    });
    fixture.componentInstance.sync();
    fixture.detectChanges();
    expect((toolbarElement(fixture) as HTMLElement).style.left).toBe('202px');

    Object.defineProperty(window, 'innerWidth', {
      value: original,
      configurable: true,
      writable: true,
    });
  });

  it('never positions the toolbar above the viewport', () => {
    vi.spyOn(editor.view, 'coordsAtPos').mockReturnValue({
      top: 10,
      bottom: 30,
      left: 500,
      right: 500,
    });
    const fixture = showToolbar();

    expect((toolbarElement(fixture) as HTMLElement).style.top).toBe('8px');
  });

  it('hides when the page or a scroll container scrolls', () => {
    const fixture = showToolbar();
    expect(toolbarElement(fixture)).not.toBeNull();

    document.body.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    expect(toolbarElement(fixture)).toBeNull();
  });

  it('hides when the window is resized', () => {
    const fixture = showToolbar();

    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();

    expect(toolbarElement(fixture)).toBeNull();
  });

  it('owns focus targets inside itself and inside its citation menu only', () => {
    const fixture = showToolbar();
    const inside = toolbarElement(fixture)?.querySelector('button') as HTMLElement;
    const panel = document.createElement('div');
    panel.className = 'mat-mdc-menu-panel';
    const menuItem = document.createElement('button');
    panel.appendChild(menuItem);
    document.body.appendChild(panel);
    const outside = document.createElement('button');
    document.body.appendChild(outside);

    expect(fixture.componentInstance.owns(inside)).toBe(true);
    expect(fixture.componentInstance.owns(menuItem)).toBe(true);
    expect(fixture.componentInstance.owns(outside)).toBe(false);
    expect(fixture.componentInstance.owns(null)).toBe(false);

    panel.remove();
    outside.remove();
  });

  it('has no detectable accessibility violations', async () => {
    const fixture = render();
    selectAll();
    fixture.componentInstance.sync();
    fixture.detectChanges();
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
