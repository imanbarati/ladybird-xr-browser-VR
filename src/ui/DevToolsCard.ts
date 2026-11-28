import * as xb from 'xrblocks';

import type {BrowserTab, ConsoleEntry, DOMNode, InspectorState, InspectorTab} from '../types.ts';

const MAX_DOM_ROWS = 9;

export interface DevToolsCallbacks {
  onClose: () => void;
  onSelectTab: (tab: InspectorTab) => void;
  onToggleLayoutBoxes: () => void;
  onToggle3DLayers: () => void;
  onSelectDomNode: (nodeId: number | null) => void;
  onScrollDomList: (delta: number) => void;
  onRunConsoleExpr: (expr: string) => void;
  onClearConsole: () => void;
}

/**
 * Spatial Ladybird DevTools Inspector Card.
 * Inspects live LibWeb DOM nodes, CSS box metrics, LibJS Console REPL, and WebContent process stats.
 */
export class DevToolsCard extends xb.UICard {
  private readonly tabButtons: Record<InspectorTab, xb.UIButton>;
  private readonly layoutToggleBtn: xb.UIButton;
  private readonly layers3DBtn: xb.UIButton;

  private readonly elementsPane: xb.UIPanel;
  private readonly consolePane: xb.UIPanel;
  private readonly processPane: xb.UIPanel;

  private readonly domNodeButtons: xb.UIButton[] = [];
  private readonly domNodeIds: Array<number | null> = [];
  private readonly selectedNodeSummary: xb.UIText;
  private readonly domRangeLabel: xb.UIText;

  private readonly consoleOutput: xb.UIText;
  private readonly consoleInput: xb.UITextInput;

  private readonly processSummary: xb.UIText;

  constructor(callbacks: DevToolsCallbacks) {
    const closeBtn = new xb.UIButton({
      icon: 'close',
      ariaLabel: 'Close DevTools',
      style: {width: 36, height: 36, padding: 0, borderRadius: 10},
      onClick: callbacks.onClose,
    });

    const elementsBtn = new xb.UIButton({
      label: 'Elements',
      style: {flexGrow: 1, height: 34, fontSize: 13, borderRadius: 8},
      onClick: () => callbacks.onSelectTab('elements'),
    });
    const consoleBtn = new xb.UIButton({
      label: 'LibJS',
      style: {flexGrow: 1, height: 34, fontSize: 13, borderRadius: 8},
      onClick: () => callbacks.onSelectTab('console'),
    });
    const processBtn = new xb.UIButton({
      label: 'Process',
      style: {flexGrow: 1, height: 34, fontSize: 13, borderRadius: 8},
      onClick: () => callbacks.onSelectTab('process'),
    });

    const layoutToggleBtn = new xb.UIButton({
      label: 'Layout Boxes: OFF',
      icon: 'grid_on',
      style: {flexGrow: 1, height: 34, fontSize: 12, borderRadius: 8},
      onClick: callbacks.onToggleLayoutBoxes,
    });
    const layers3DBtn = new xb.UIButton({
      label: '3D Layers: OFF',
      icon: 'layers',
      style: {flexGrow: 1, height: 34, fontSize: 12, borderRadius: 8},
      onClick: callbacks.onToggle3DLayers,
    });

    // Elements Pane
    const domNodeButtons: xb.UIButton[] = [];
    const domNodeIds: Array<number | null> = [];
    for (let i = 0; i < MAX_DOM_ROWS; i++) {
      domNodeIds.push(null);
      const rowIndex = i;
      const btn = new xb.UIButton({
        label: '<body>',
        style: {
          width: '100%',
          height: 30,
          justifyContent: 'flex-start',
          paddingLeft: 10,
          paddingRight: 8,
          fontSize: 13,
          borderRadius: 6,
          backgroundColor: 'rgba(255, 255, 255, 0.05)',
        },
        onClick: () => {
          const id = domNodeIds[rowIndex];
          if (id !== null) callbacks.onSelectDomNode(id);
        },
      });
      domNodeButtons.push(btn);
    }

    const domRangeLabel = new xb.UIText({
      text: 'Nodes 1–9',
      style: {fontSize: 12, opacity: 0.75},
    });
    const selectedNodeSummary = new xb.UIText({
      text: 'Select a DOM node to highlight its CSS box.',
      style: {
        width: '100%',
        padding: 10,
        borderRadius: 10,
        backgroundColor: '#101726',
        fontSize: 12,
        lineHeight: 1.35,
        whiteSpace: 'pre-line',
      },
    });

    const elementsPane = new xb.UIPanel({
      style: {width: '100%', flexDirection: 'column', gap: 6},
      children: [
        new xb.UIPanel({
          style: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
          },
          children: [
            domRangeLabel,
            new xb.UIPanel({
              style: {flexDirection: 'row', gap: 6},
              children: [
                new xb.UIButton({
                  icon: 'arrow_upward',
                  ariaLabel: 'Scroll DOM up',
                  style: {width: 30, height: 28, padding: 0, borderRadius: 6},
                  onClick: () => callbacks.onScrollDomList(-4),
                }),
                new xb.UIButton({
                  icon: 'arrow_downward',
                  ariaLabel: 'Scroll DOM down',
                  style: {width: 30, height: 28, padding: 0, borderRadius: 6},
                  onClick: () => callbacks.onScrollDomList(4),
                }),
                new xb.UIButton({
                  label: 'Clear',
                  style: {height: 28, paddingLeft: 8, paddingRight: 8, fontSize: 11, borderRadius: 6},
                  onClick: () => callbacks.onSelectDomNode(null),
                }),
              ],
            }),
          ],
        }),
        ...domNodeButtons,
        selectedNodeSummary,
      ],
    });

    // Console Pane (LibJS REPL)
    const consoleOutput = new xb.UIText({
      text: 'LibJS Runtime Ready.',
      style: {
        width: '100%',
        height: 250,
        padding: 10,
        borderRadius: 10,
        backgroundColor: '#0c121e',
        fontSize: 12,
        lineHeight: 1.35,
        whiteSpace: 'pre-line',
        verticalAlign: 'bottom',
        overflow: 'hidden',
      },
    });
    const consoleInput = new xb.UITextInput({
      ariaLabel: 'LibJS Console Expression',
      placeholder: 'document.title',
      value: 'document.querySelectorAll("a").length',
      style: {
        flexGrow: 1,
        height: 36,
        fontSize: 13,
        borderRadius: 8,
      },
      onSubmit: (val) => callbacks.onRunConsoleExpr(val),
    });

    const consolePane = new xb.UIPanel({
      visible: false,
      style: {width: '100%', flexDirection: 'column', gap: 8},
      children: [
        consoleOutput,
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: [
            consoleInput,
            new xb.UIButton({
              label: 'Run',
              style: {height: 36, paddingLeft: 12, paddingRight: 12, fontSize: 13, borderRadius: 8},
              onClick: () => callbacks.onRunConsoleExpr(consoleInput.value),
            }),
          ],
        }),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: [
            new xb.UIButton({
              label: 'Title',
              style: {flexGrow: 1, height: 30, fontSize: 11, borderRadius: 6},
              onClick: () => callbacks.onRunConsoleExpr('document.title'),
            }),
            new xb.UIButton({
              label: 'Tint BG',
              style: {flexGrow: 1, height: 30, fontSize: 11, borderRadius: 6},
              onClick: () =>
                callbacks.onRunConsoleExpr('document.body.style.background = "#18102b"'),
            }),
            new xb.UIButton({
              label: 'UserAgent',
              style: {flexGrow: 1, height: 30, fontSize: 11, borderRadius: 6},
              onClick: () => callbacks.onRunConsoleExpr('navigator.userAgent'),
            }),
            new xb.UIButton({
              label: 'Clear',
              style: {height: 30, paddingLeft: 8, paddingRight: 8, fontSize: 11, borderRadius: 6},
              onClick: callbacks.onClearConsole,
            }),
          ],
        }),
      ],
    });

    // Process & Performance Pane
    const processSummary = new xb.UIText({
      text: 'WebContent Process Telemetry',
      style: {
        width: '100%',
        height: 330,
        padding: 12,
        borderRadius: 10,
        backgroundColor: '#0c121e',
        fontSize: 13,
        lineHeight: 1.5,
        whiteSpace: 'pre-line',
      },
    });
    const processPane = new xb.UIPanel({
      visible: false,
      style: {width: '100%', flexDirection: 'column', gap: 8},
      children: [processSummary],
    });

    super({
      size: {width: 0.52, height: 'auto'},
      manipulation: true,
      edge: {translateFromSurface: false},
      style: {
        flexDirection: 'column',
        gap: 10,
        padding: 16,
        backgroundColor: 'rgba(14, 19, 31, 0.94)',
        borderRadius: 18,
      },
      children: [
        new xb.UIPanel({
          style: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          },
          children: [
            new xb.UIPanel({
              style: {flexDirection: 'row', alignItems: 'center', gap: 8},
              children: [
                new xb.UIIcon({
                  icon: 'bug_report',
                  style: {width: 24, height: 24, color: '#ff5c6c'},
                }),
                new xb.UIText({
                  text: 'Ladybird DevTools',
                  style: {fontSize: 18, fontWeight: 'bold'},
                }),
              ],
            }),
            closeBtn,
          ],
        }),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: [elementsBtn, consoleBtn, processBtn],
        }),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: [layoutToggleBtn, layers3DBtn],
        }),
        elementsPane,
        consolePane,
        processPane,
      ],
    });

    this.name = 'Ladybird DevTools';
    this.tabButtons = {
      elements: elementsBtn,
      console: consoleBtn,
      process: processBtn,
    };
    this.layoutToggleBtn = layoutToggleBtn;
    this.layers3DBtn = layers3DBtn;
    this.elementsPane = elementsPane;
    this.consolePane = consolePane;
    this.processPane = processPane;
    this.domNodeButtons = domNodeButtons;
    this.domNodeIds = domNodeIds;
    this.selectedNodeSummary = selectedNodeSummary;
    this.domRangeLabel = domRangeLabel;
    this.consoleOutput = consoleOutput;
    this.consoleInput = consoleInput;
    this.processSummary = processSummary;
  }

  public sync(
    state: InspectorState,
    activeTab: BrowserTab,
    allTabs: BrowserTab[],
    consoleLogs: ConsoleEntry[],
  ): void {
    this.visible = state.visible;

    const tabs: InspectorTab[] = ['elements', 'console', 'process'];
    for (const t of tabs) {
      this.tabButtons[t].style.backgroundColor =
        state.activeTab === t ? '#d93848' : 'rgba(255, 255, 255, 0.08)';
    }

    this.elementsPane.visible = state.activeTab === 'elements';
    this.consolePane.visible = state.activeTab === 'console';
    this.processPane.visible = state.activeTab === 'process';

    this.layoutToggleBtn.label = state.showLayoutBoxes ? 'Layout Boxes: ON' : 'Layout Boxes: OFF';
    this.layoutToggleBtn.style.backgroundColor = state.showLayoutBoxes
      ? '#0f766e'
      : 'rgba(255, 255, 255, 0.08)';

    this.layers3DBtn.label = state.show3DLayers ? '3D Layers: ON' : '3D Layers: OFF';
    this.layers3DBtn.style.backgroundColor = state.show3DLayers
      ? '#2563eb'
      : 'rgba(255, 255, 255, 0.08)';

    // Sync Elements DOM tree rows
    const visibleDomNodes = activeTab.flatNodes.filter(
      (n) => n.tag !== 'head' && n.tag !== 'style' && n.tag !== 'title' && n.tag !== 'script',
    );
    const maxOffset = Math.max(0, visibleDomNodes.length - MAX_DOM_ROWS);
    const offset = Math.min(Math.max(0, state.domScrollOffset), maxOffset);
    const slice = visibleDomNodes.slice(offset, offset + MAX_DOM_ROWS);

    this.domRangeLabel.text = `DOM ${offset + 1}–${offset + slice.length} / ${visibleDomNodes.length}`;

    for (let i = 0; i < MAX_DOM_ROWS; i++) {
      const node: DOMNode | undefined = slice[i];
      const btn = this.domNodeButtons[i];
      if (!node) {
        btn.visible = false;
        this.domNodeIds[i] = null;
        continue;
      }
      btn.visible = true;
      this.domNodeIds[i] = node.id;
      const indent = '  '.repeat(Math.min(4, Math.max(0, node.depth - 1)));
      const cls = node.classes.length ? `.${node.classes[0]}` : '';
      const rawLabel = `${indent}<${node.tag}${cls}>`;
      btn.label = rawLabel.length > 34 ? `${rawLabel.slice(0, 33)}…` : rawLabel;
      btn.style.backgroundColor =
        state.selectedNodeId === node.id ? '#2563eb' : 'rgba(255, 255, 255, 0.06)';
    }

    const selectedNode = visibleDomNodes.find((n) => n.id === state.selectedNodeId);
    if (selectedNode) {
      const s = selectedNode.style;
      const cls = selectedNode.classes.length ? `.${selectedNode.classes.join('.')}` : '(none)';
      this.selectedNodeSummary.text =
        `Node: <${selectedNode.tag}>  class=${cls}\n` +
        `display: ${s.display} (${s.flexDirection})  font: ${s.fontSize}px\n` +
        `padding: ${s.paddingTop}/${s.paddingRight}/${s.paddingBottom}/${s.paddingLeft}  bg: ${s.backgroundColor}`;
    } else {
      this.selectedNodeSummary.text =
        'Click any DOM node above to highlight its LibWeb CSS Box Model on the page.';
    }

    // Sync Console logs
    const recent = consoleLogs.slice(-11);
    this.consoleOutput.text = recent.map((e) => `[${e.timestamp}] ${e.text}`).join('\n');

    // Sync Process Monitor
    const m = activeTab.metrics;
    const pidList = allTabs
      .map(
        (t) =>
          `• PID ${t.pid} ${t.id === activeTab.id ? '(ACTIVE)' : '        '} — ${t.title.slice(0, 22)}`,
      )
      .join('\n');

    this.processSummary.text =
      `ACTIVE WEBCONTENT PROCESS\n` +
      `PID: ${m.pid}   Status: ${m.status}\n` +
      `HTML Parse:   ${m.parseMs.toFixed(2)} ms\n` +
      `CSS Layout:   ${m.layoutMs.toFixed(2)} ms\n` +
      `LibGfx Paint: ${m.paintMs.toFixed(2)} ms\n` +
      `DOM Nodes:    ${m.domNodes}   Boxes: ${m.layoutBoxes}\n` +
      `Memory Est:   ${m.memoryMb.toFixed(1)} MB\n\n` +
      `RUNNING TAB PROCESSES (${allTabs.length})\n` +
      pidList;
  }
}
