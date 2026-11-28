import type {BrowserTab, ConsoleEntry} from '../types.ts';

export class LibJSRuntime {
  private nextLogId = 1;
  public logs: ConsoleEntry[] = [];

  constructor() {
    this.push('info', 'LibJS ECMAScript Runtime ready (Bytecode VM + DOM bindings)');
  }

  public push(level: ConsoleEntry['level'], text: string): void {
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    this.logs.push({
      id: this.nextLogId++,
      level,
      text,
      timestamp: ts,
    });
    if (this.logs.length > 24) {
      this.logs.shift();
    }
  }

  public clear(): void {
    this.logs = [];
    this.push('info', 'Console cleared.');
  }

  public evaluate(expression: string, tab: BrowserTab): {
    output: string;
    mutatedDom: boolean;
  } {
    const trimmed = expression.trim();
    if (!trimmed) return {output: 'undefined', mutatedDom: false};

    this.push('log', `> ${trimmed}`);
    let mutatedDom = false;

    const findBody = () => tab.flatNodes.find((n) => n.tag === 'body');

    const sandboxConsole = {
      log: (...args: unknown[]) => {
        this.push('info', args.map((a) => this.stringify(a)).join(' '));
      },
      warn: (...args: unknown[]) => {
        this.push('warn', args.map((a) => this.stringify(a)).join(' '));
      },
      error: (...args: unknown[]) => {
        this.push('error', args.map((a) => this.stringify(a)).join(' '));
      },
    };

    const bodyStyleProxy = {
      get background() {
        return findBody()?.style.backgroundColor ?? '#0e131d';
      },
      set background(value: string) {
        const body = findBody();
        if (body) {
          body.style.backgroundColor = value;
          mutatedDom = true;
        }
      },
      get color() {
        return findBody()?.style.color ?? '#e8edf7';
      },
      set color(value: string) {
        const body = findBody();
        if (body) {
          body.style.color = value;
          mutatedDom = true;
        }
      },
    };

    const sandboxDocument = {
      get title() {
        return tab.title;
      },
      set title(value: string) {
        tab.title = String(value);
        mutatedDom = true;
      },
      URL: tab.url,
      nodeCount: tab.flatNodes.length,
      body: {
        style: bodyStyleProxy,
        childrenCount: findBody()?.children.length ?? 0,
      },
      querySelectorAll: (selector: string) => {
        const s = selector.trim().toLowerCase();
        return tab.flatNodes
          .filter((n) =>
            s.startsWith('.')
              ? n.classes.includes(s.slice(1))
              : s.startsWith('#')
                ? n.attributes.id === s.slice(1)
                : n.tag === s,
          )
          .map((n) => ({tag: n.tag, id: n.id, classes: n.classes}));
      },
    };

    const sandboxNavigator = {
      userAgent: 'Mozilla/5.0 (Android XR; LadybirdXR/1.0) AppleWebKit/537.36 LibWeb/1.0 Ladybird/1.0',
      engine: 'LibWeb + LibJS + LibGfx',
      xr: true,
    };

    const sandboxWindow = {
      ladybird: {
        version: '1.0-xr',
        pid: tab.pid,
        zoom: tab.zoom,
        metrics: tab.metrics,
      },
      scrollY: Math.round(tab.scrollY),
    };

    try {
      const fn = new Function(
        'document',
        'window',
        'navigator',
        'console',
        'Math',
        'Date',
        `"use strict"; return (${trimmed});`,
      );
      const result = fn(
        sandboxDocument,
        sandboxWindow,
        sandboxNavigator,
        sandboxConsole,
        Math,
        Date,
      );
      const formatted = this.stringify(result);
      this.push('result', `<- ${formatted}`);
      return {output: formatted, mutatedDom};
    } catch {
      try {
        const stmtFn = new Function(
          'document',
          'window',
          'navigator',
          'console',
          'Math',
          'Date',
          `"use strict"; ${trimmed}`,
        );
        stmtFn(
          sandboxDocument,
          sandboxWindow,
          sandboxNavigator,
          sandboxConsole,
          Math,
          Date,
        );
        const formatted = mutatedDom ? 'DOM updated.' : 'undefined';
        this.push('result', `<- ${formatted}`);
        return {output: formatted, mutatedDom};
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.push('error', `Uncaught ${msg}`);
        return {output: `Error: ${msg}`, mutatedDom: false};
      }
    }
  }

  public executeAction(
    action: string,
    tab: BrowserTab,
  ): {needsRecompileHtml: boolean; navigateUrl?: string; message?: string} {
    switch (action) {
      case 'increment-counter':
        tab.pageState.counter += 1;
        this.push('info', `[LibJS] counter incremented -> ${tab.pageState.counter}`);
        return {needsRecompileHtml: true};
      case 'reset-counter':
        tab.pageState.counter = 0;
        this.push('info', '[LibJS] counter reset -> 0');
        return {needsRecompileHtml: true};
      case 'toggle-page-theme':
        tab.pageState.darkPage = !tab.pageState.darkPage;
        this.push('info', `[LibJS] document color-scheme -> ${tab.pageState.darkPage ? 'dark' : 'light'}`);
        return {needsRecompileHtml: true};
      case 'verify-acid2':
        tab.pageState.acidVerified = true;
        tab.pageState.statusBanner = 'Acid2 reference bitmap verified: 0 pixel diffs in LibWeb/LibGfx.';
        this.push('result', '[Acid2] Reference comparison PASSED (0 diffs).');
        return {needsRecompileHtml: true};
      case 'run-wpt':
        tab.pageState.wptRunCount += 1;
        tab.pageState.statusBanner = `WPT Suite Run #${tab.pageState.wptRunCount} completed: 54,820 subtests executed.`;
        this.push('result', `[WPT] Run #${tab.pageState.wptRunCount} completed across 5 subsystems.`);
        return {needsRecompileHtml: true};
      case 'template-0':
      case 'template-1':
      case 'template-2': {
        const idx = Number(action.split('-')[1]);
        tab.pageState.playgroundTemplate = idx;
        this.push('info', `[Playground] Loaded HTML/CSS template #${idx + 1}`);
        return {needsRecompileHtml: true};
      }
      case 'inject-node':
        tab.pageState.customSnippets.push(
          `Dynamic <div class="pill"> injected by LibJS at ${new Date().toLocaleTimeString()}`,
        );
        this.push('info', '[LibJS] document.body.appendChild(div) executed.');
        return {needsRecompileHtml: true};
      case 'clear-nodes':
        tab.pageState.customSnippets = [];
        this.push('info', '[LibJS] Cleared injected DOM nodes.');
        return {needsRecompileHtml: true};
      default:
        if (action.startsWith('nav:')) {
          return {needsRecompileHtml: false, navigateUrl: action.slice(4)};
        }
        return {needsRecompileHtml: false};
    }
  }

  private stringify(value: unknown): string {
    if (value === undefined) return 'undefined';
    if (value === null) return 'null';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
}
