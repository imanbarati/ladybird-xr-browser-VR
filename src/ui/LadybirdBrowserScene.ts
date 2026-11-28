import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';

import {LibGfxPainter, VIEWPORT_HEIGHT, VIEWPORT_WIDTH} from '../engine/LibGfx.ts';
import {LibJSRuntime} from '../engine/LibJS.ts';
import {LibWebEngine} from '../engine/LibWeb.ts';
import {RequestServer} from '../engine/RequestServer.ts';
import {DomLayerVisualizer} from '../scene/DomLayerVisualizer.ts';
import {LadybirdMascot} from '../scene/LadybirdMascot.ts';
import type {
  BookmarkItem,
  BrowserTab,
  HitRegion,
  InspectorState,
  InspectorTab,
  PageState,
} from '../types.ts';

import {BrowserViewport} from './BrowserViewport.ts';
import {DevToolsCard} from './DevToolsCard.ts';

const MAX_TABS = 4;

const BOOKMARKS: BookmarkItem[] = [
  {label: 'Ladybird', icon: 'bug_report', url: 'about:ladybird'},
  {label: 'Start', icon: 'grid_view', url: 'about:newtab'},
  {label: 'Acid2', icon: 'sentiment_satisfied', url: 'about:acid2'},
  {label: 'WPT', icon: 'speed', url: 'about:wpt'},
  {label: 'HN Live', icon: 'newspaper', url: 'https://news.ycombinator.com'},
  {label: 'Wikipedia', icon: 'menu_book', url: 'https://en.wikipedia.org/wiki/Ladybird_(web_browser)'},
  {label: 'Playground', icon: 'code', url: 'about:playground'},
  {label: 'Arch', icon: 'hub', url: 'about:architecture'},
  {label: 'Version', icon: 'info', url: 'about:version'},
];

function createDefaultPageState(): PageState {
  return {
    counter: 0,
    darkPage: true,
    acidVerified: false,
    wptRunning: false,
    wptRunCount: 0,
    playgroundTemplate: 0,
    customSnippets: [],
    statusBanner: '',
  };
}

interface TabSlotUI {
  wrapper: xb.UIPanel;
  selectBtn: xb.UIButton;
  closeBtn: xb.UIButton;
}

export class LadybirdBrowserScene extends xb.Script {
  private readonly libWeb = new LibWebEngine();
  private readonly libJs = new LibJSRuntime();
  private readonly requestServer = new RequestServer();
  private libGfx!: LibGfxPainter;

  private tabs: BrowserTab[] = [];
  private activeTabIndex = 0;
  private nextTabId = 1;
  private nextPid = 4100;

  private inspector: InspectorState = {
    visible: false,
    activeTab: 'elements',
    selectedNodeId: null,
    showLayoutBoxes: false,
    show3DLayers: false,
    domScrollOffset: 0,
  };

  private pointerCanvasPos: {x: number; y: number} | null = null;
  private hoveredRegion: HitRegion | null = null;
  private needsRepaint = true;
  private elapsed = 0;
  private lastAnimatedPaint = 0;
  private validatedLayout = false;
  private frameCounter = 0;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  // Spatial UI references
  private browserCard!: xb.UICard;
  private devToolsCard!: DevToolsCard;
  private viewport!: BrowserViewport;
  private domLayers!: DomLayerVisualizer;
  private mascot!: LadybirdMascot;
  private hudOverlay!: xb.UIOverlay;

  private tabSlots: TabSlotUI[] = [];
  private newTabBtn!: xb.UIButton;
  private backBtn!: xb.UIButton;
  private forwardBtn!: xb.UIButton;
  private reloadBtn!: xb.UIButton;
  private lockIcon!: xb.UIIcon;
  private addressInput!: xb.UITextInput;
  private zoomLabel!: xb.UIText;
  private layersBtn!: xb.UIButton;
  private devToolsBtn!: xb.UIButton;
  private statusLeft!: xb.UIText;
  private statusRight!: xb.UIText;

  private readonly onWheelBound = (e: WheelEvent) => this.handleWheel(e);

  public init(): void {
    this.setupLightingAndEnvironment();

    const renderer = xb.core.renderer;
    const maxAniso =
      renderer instanceof THREE.WebGLRenderer
        ? renderer.capabilities.getMaxAnisotropy()
        : 4;
    this.libGfx = new LibGfxPainter(maxAniso);

    this.buildBrowserCard();
    this.buildDevToolsCard();
    this.buildMascot();
    this.buildOverlayHud();

    window.addEventListener('wheel', this.onWheelBound, {passive: true});

    // Boot initial Ladybird tabs
    this.openTab('about:ladybird', true);
    this.openTab('about:newtab', false);
  }

  private setupLightingAndEnvironment(): void {
    const hemi = new THREE.HemisphereLight(0xeef4ff, 0x1e293b, 2.2);
    this.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e8, 2.3);
    key.position.set(2.2, 3.8, 2.6);
    this.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 1.1);
    rim.position.set(-2.5, 2.0, -1.8);
    this.add(rim);

    const renderer = xb.core.renderer;
    if (renderer instanceof THREE.WebGLRenderer && xb.core.scene) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
        xb.core.scene.environment = this.envRenderTarget.texture;
        pmrem.dispose();
      } catch {
        // Fallback safely if PMREM unavailable in headless context
      }
    }
  }

  private buildBrowserCard(): void {
    // 1. Tab Bar
    const brandBadge = new xb.UIPanel({
      style: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingLeft: 6,
        paddingRight: 10,
      },
      children: [
        new xb.UIIcon({
          icon: 'bug_report',
          style: {width: 24, height: 24, color: '#ff4d5e'},
        }),
        new xb.UIText({
          text: 'Ladybird',
          style: {fontSize: 17, fontWeight: 'bold', color: '#ffffff'},
        }),
      ],
    });

    this.tabSlots = [];
    const tabSlotPanels: xb.UIPanel[] = [];
    for (let i = 0; i < MAX_TABS; i++) {
      const idx = i;
      const selectBtn = new xb.UIButton({
        label: `Tab ${i + 1}`,
        style: {
          flexGrow: 1,
          height: 32,
          fontSize: 13,
          borderRadius: 8,
          justifyContent: 'flex-start',
          paddingLeft: 10,
          paddingRight: 6,
          backgroundColor: 'rgba(255, 255, 255, 0.06)',
        },
        onClick: () => this.switchToTab(idx),
      });
      const closeBtn = new xb.UIButton({
        icon: 'close',
        ariaLabel: `Close tab ${i + 1}`,
        style: {
          width: 26,
          height: 26,
          padding: 0,
          borderRadius: 6,
          backgroundColor: 'transparent',
        },
        onClick: () => this.closeTab(idx),
      });
      const wrapper = new xb.UIPanel({
        visible: false,
        style: {
          flexGrow: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
          padding: 2,
          borderRadius: 10,
          backgroundColor: 'rgba(255, 255, 255, 0.05)',
        },
        children: [selectBtn, closeBtn],
      });
      this.tabSlots.push({wrapper, selectBtn, closeBtn});
      tabSlotPanels.push(wrapper);
    }

    this.newTabBtn = new xb.UIButton({
      icon: 'add',
      ariaLabel: 'New tab',
      style: {
        width: 34,
        height: 34,
        padding: 0,
        borderRadius: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.09)',
      },
      onClick: () => this.openTab('about:newtab', true),
    });

    const tabStrip = new xb.UIPanel({
      style: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      },
      children: [brandBadge, ...tabSlotPanels, this.newTabBtn],
    });

    // 2. Navigation & Address Bar
    this.backBtn = new xb.UIButton({
      icon: 'arrow_back',
      ariaLabel: 'Back',
      style: {width: 36, height: 36, padding: 0, borderRadius: 10},
      onClick: () => this.goBack(),
    });
    this.forwardBtn = new xb.UIButton({
      icon: 'arrow_forward',
      ariaLabel: 'Forward',
      style: {width: 36, height: 36, padding: 0, borderRadius: 10},
      onClick: () => this.goForward(),
    });
    this.reloadBtn = new xb.UIButton({
      icon: 'refresh',
      ariaLabel: 'Reload page',
      style: {width: 36, height: 36, padding: 0, borderRadius: 10},
      onClick: () => void this.reloadActiveTab(),
    });
    const homeBtn = new xb.UIButton({
      icon: 'home',
      ariaLabel: 'Ladybird Home',
      style: {width: 36, height: 36, padding: 0, borderRadius: 10},
      onClick: () => void this.navigateActiveTab('about:ladybird'),
    });

    this.lockIcon = new xb.UIIcon({
      icon: 'lock',
      style: {width: 18, height: 18, color: '#34d399'},
    });

    this.addressInput = new xb.UITextInput({
      ariaLabel: 'Ladybird address bar',
      value: 'about:ladybird',
      placeholder: 'Enter URL, about: page, or search Wikipedia…',
      style: {
        flexGrow: 1,
        height: 36,
        fontSize: 15,
        borderRadius: 8,
      },
      onSubmit: (value) => void this.navigateActiveTab(value),
    });

    const goBtn = new xb.UIButton({
      label: 'Go',
      style: {
        height: 36,
        paddingLeft: 12,
        paddingRight: 12,
        fontSize: 13,
        borderRadius: 10,
        backgroundColor: '#d93848',
      },
      onClick: () => void this.navigateActiveTab(this.addressInput.value),
    });

    const addressContainer = new xb.UIPanel({
      style: {
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingLeft: 10,
        paddingRight: 4,
        borderRadius: 12,
        backgroundColor: 'rgba(10, 14, 24, 0.88)',
      },
      children: [this.lockIcon, this.addressInput, goBtn],
    });

    const zoomOutBtn = new xb.UIButton({
      icon: 'remove',
      ariaLabel: 'Zoom out',
      style: {width: 32, height: 36, padding: 0, borderRadius: 8},
      onClick: () => this.adjustZoom(-0.1),
    });
    this.zoomLabel = new xb.UIText({
      text: '100%',
      style: {fontSize: 13, width: 42, textAlign: 'center', opacity: 0.85},
    });
    const zoomInBtn = new xb.UIButton({
      icon: 'add',
      ariaLabel: 'Zoom in',
      style: {width: 32, height: 36, padding: 0, borderRadius: 8},
      onClick: () => this.adjustZoom(0.1),
    });

    this.layersBtn = new xb.UIButton({
      label: '3D DOM',
      icon: 'layers',
      style: {
        height: 36,
        paddingLeft: 10,
        paddingRight: 10,
        fontSize: 13,
        borderRadius: 10,
      },
      onClick: () => this.toggle3DLayers(),
    });

    this.devToolsBtn = new xb.UIButton({
      label: 'Inspect',
      icon: 'code',
      style: {
        height: 36,
        paddingLeft: 10,
        paddingRight: 10,
        fontSize: 13,
        borderRadius: 10,
      },
      onClick: () => this.toggleDevTools(),
    });

    const navBar = new xb.UIPanel({
      style: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      },
      children: [
        this.backBtn,
        this.forwardBtn,
        this.reloadBtn,
        homeBtn,
        addressContainer,
        zoomOutBtn,
        this.zoomLabel,
        zoomInBtn,
        this.layersBtn,
        this.devToolsBtn,
      ],
    });

    // 3. Bookmarks Bar
    const bookmarkButtons = BOOKMARKS.map(
      (bm) =>
        new xb.UIButton({
          label: bm.label,
          icon: bm.icon,
          style: {
            height: 28,
            paddingLeft: 8,
            paddingRight: 8,
            fontSize: 12,
            borderRadius: 8,
            backgroundColor: 'rgba(255, 255, 255, 0.06)',
          },
          onClick: () => void this.navigateActiveTab(bm.url),
        }),
    );

    const bookmarksBar = new xb.UIPanel({
      style: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
      },
      children: bookmarkButtons,
    });

    // 4. Interactive LibWeb Viewport + Spatial Scroll Rail
    this.viewport = new BrowserViewport(this.libGfx.texture, {
      onPointerMove: (x, y) => this.handleViewportHover(x, y),
      onPointerLeave: () => this.handleViewportLeave(),
      onClick: (x, y) => this.handleViewportClick(x, y),
      onDragScroll: (dy) => this.scrollActiveTab(dy),
    });

    const scrollRail = new xb.UIPanel({
      style: {
        width: 36,
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
      },
      children: [
        new xb.UIButton({
          icon: 'vertical_align_top',
          ariaLabel: 'Scroll to top',
          style: {width: 34, height: 34, padding: 0, borderRadius: 8},
          onClick: () => this.scrollActiveTab(-99999),
        }),
        new xb.UIPanel({
          style: {flexDirection: 'column', gap: 6},
          children: [
            new xb.UIButton({
              icon: 'keyboard_arrow_up',
              ariaLabel: 'Scroll up',
              style: {width: 34, height: 44, padding: 0, borderRadius: 8},
              onClick: () => this.scrollActiveTab(-220),
            }),
            new xb.UIButton({
              icon: 'keyboard_arrow_down',
              ariaLabel: 'Scroll down',
              style: {width: 34, height: 44, padding: 0, borderRadius: 8},
              onClick: () => this.scrollActiveTab(220),
            }),
          ],
        }),
        new xb.UIButton({
          icon: 'grid_on',
          ariaLabel: 'Toggle LibWeb Layout Boxes',
          style: {width: 34, height: 34, padding: 0, borderRadius: 8},
          onClick: () => this.toggleLayoutBoxes(),
        }),
      ],
    });

    const viewportRow = new xb.UIPanel({
      style: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 8,
      },
      children: [
        new xb.UIPanel({
          style: {flexGrow: 1, overflow: 'hidden', borderRadius: 12},
          children: [this.viewport],
        }),
        scrollRail,
      ],
    });

    // 5. Status Bar
    this.statusLeft = new xb.UIText({
      text: 'Ready — LibWeb Engine',
      style: {fontSize: 12, opacity: 0.78},
    });
    this.statusRight = new xb.UIText({
      text: 'PID 4100',
      style: {fontSize: 12, opacity: 0.78, textAlign: 'right'},
    });
    const statusBar = new xb.UIPanel({
      style: {
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingLeft: 4,
        paddingRight: 4,
      },
      children: [this.statusLeft, this.statusRight],
    });

    this.browserCard = new xb.UICard({
      size: {width: 1.24, height: 'auto'},
      manipulation: true,
      edge: {translateFromSurface: false},
      style: {
        flexDirection: 'column',
        gap: 8,
        padding: 14,
        backgroundColor: 'rgba(13, 18, 29, 0.94)',
        borderRadius: 20,
      },
      children: [tabStrip, navBar, bookmarksBar, viewportRow, statusBar],
    });
    this.browserCard.name = 'Ladybird Spatial Browser';
    this.browserCard.position.set(0, 1.46, -1.24);

    // Attach 3D DOM Layer Extrusion directly to the browser window so it moves with the window!
    this.domLayers = new DomLayerVisualizer();
    this.domLayers.position.set(-0.022, -0.068, 0.014);
    this.browserCard.add(this.domLayers);

    this.add(this.browserCard);
  }

  private buildDevToolsCard(): void {
    this.devToolsCard = new DevToolsCard({
      onClose: () => this.toggleDevTools(false),
      onSelectTab: (tab: InspectorTab) => {
        this.inspector.activeTab = tab;
        this.syncInspectorUI();
      },
      onToggleLayoutBoxes: () => this.toggleLayoutBoxes(),
      onToggle3DLayers: () => this.toggle3DLayers(),
      onSelectDomNode: (nodeId: number | null) => {
        this.inspector.selectedNodeId = nodeId;
        this.needsRepaint = true;
        this.rebuild3DLayersIfActive();
        this.syncInspectorUI();
      },
      onScrollDomList: (delta: number) => {
        const tab = this.activeTab;
        const total = tab ? tab.flatNodes.length : 0;
        this.inspector.domScrollOffset = Math.max(
          0,
          Math.min(Math.max(0, total - 9), this.inspector.domScrollOffset + delta),
        );
        this.syncInspectorUI();
      },
      onRunConsoleExpr: (expr: string) => {
        const tab = this.activeTab;
        if (!tab) return;
        const {mutatedDom} = this.libJs.evaluate(expr, tab);
        if (mutatedDom) {
          this.relayoutActiveTab();
          this.syncChromeUI();
        }
        this.syncInspectorUI();
      },
      onClearConsole: () => {
        this.libJs.clear();
        this.syncInspectorUI();
      },
    });
    this.devToolsCard.visible = false;
    this.devToolsCard.position.set(0.92, 1.46, -1.12);
    this.devToolsCard.rotation.y = -0.26;
    this.add(this.devToolsCard);
  }

  private buildMascot(): void {
    this.mascot = new LadybirdMascot(new THREE.Vector3(-0.74, 1.72, -1.14), () => {
      this.toggle3DLayers();
      this.libJs.push('info', '[Mascot] Toggled 3D DOM Layer Extrusion!');
      this.syncInspectorUI();
    });
    this.add(this.mascot);
  }

  private buildOverlayHud(): void {
    this.hudOverlay = new xb.UIOverlay({
      style: {
        width: 720,
        position: 'absolute',
        left: '50%',
        bottom: 20,
        transform: {translateX: '-50%'},
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: 10,
        paddingLeft: 16,
        paddingRight: 12,
        borderRadius: 16,
      },
      children: [
        new xb.UIExitButton(),
        new xb.UIText({
          text: 'Ladybird XR  •  Click links/buttons in page  •  Drag page or wheel to scroll  •  Grab outer rim to move',
          pointerEvents: 'none',
          style: {fontSize: 13, opacity: 0.85, flexGrow: 1, textAlign: 'center'},
        }),
        new xb.UIButton({
          label: 'Reset Space',
          icon: 'restart_alt',
          style: {height: 32, paddingLeft: 10, paddingRight: 10, fontSize: 12, borderRadius: 10},
          onClick: () => this.resetSpatialPose(),
        }),
      ],
    });
    this.hudOverlay.name = 'Ladybird HUD';
    this.add(this.hudOverlay);
  }

  private get activeTab(): BrowserTab | undefined {
    return this.tabs[this.activeTabIndex];
  }

  private openTab(url: string, activate: boolean): void {
    if (this.tabs.length >= MAX_TABS) {
      if (activate) void this.navigateActiveTab(url);
      return;
    }

    const tab: BrowserTab = {
      id: this.nextTabId++,
      pid: this.nextPid++,
      title: 'Loading…',
      url,
      html: '',
      loading: true,
      secure: true,
      protocol: 'about',
      history: [],
      historyIndex: -1,
      scrollY: 0,
      contentHeight: VIEWPORT_HEIGHT,
      zoom: 1,
      document: null,
      layoutRoot: null,
      hitRegions: [],
      flatNodes: [],
      metrics: {
        pid: 0,
        parseMs: 0,
        layoutMs: 0,
        paintMs: 0,
        domNodes: 0,
        layoutBoxes: 0,
        memoryMb: 18.4,
        status: 'Running',
      },
      pageState: createDefaultPageState(),
    };
    tab.metrics.pid = tab.pid;

    this.tabs.push(tab);
    if (activate) {
      this.activeTabIndex = this.tabs.length - 1;
    }
    this.syncChromeUI();
    void this.loadUrlIntoTab(tab, url, true);
  }

  private switchToTab(index: number): void {
    if (index < 0 || index >= this.tabs.length) return;
    this.activeTabIndex = index;
    this.hoveredRegion = null;
    this.inspector.selectedNodeId = null;
    this.inspector.domScrollOffset = 0;
    this.needsRepaint = true;
    this.rebuild3DLayersIfActive();
    this.syncChromeUI();
    this.syncInspectorUI();
  }

  private closeTab(index: number): void {
    if (this.tabs.length <= 1 || index < 0 || index >= this.tabs.length) return;
    this.tabs.splice(index, 1);
    if (this.activeTabIndex >= this.tabs.length) {
      this.activeTabIndex = this.tabs.length - 1;
    }
    this.hoveredRegion = null;
    this.inspector.selectedNodeId = null;
    this.needsRepaint = true;
    this.rebuild3DLayersIfActive();
    this.syncChromeUI();
    this.syncInspectorUI();
  }

  private async navigateActiveTab(url: string): Promise<void> {
    const tab = this.activeTab;
    if (!tab) return;
    await this.loadUrlIntoTab(tab, url, true);
  }

  private async reloadActiveTab(): Promise<void> {
    const tab = this.activeTab;
    if (!tab) return;
    await this.loadUrlIntoTab(tab, tab.url, false);
  }

  private goBack(): void {
    const tab = this.activeTab;
    if (!tab || tab.historyIndex <= 0) return;
    tab.historyIndex -= 1;
    const entry = tab.history[tab.historyIndex];
    void this.loadUrlIntoTab(tab, entry.url, false, entry.scrollY);
  }

  private goForward(): void {
    const tab = this.activeTab;
    if (!tab || tab.historyIndex >= tab.history.length - 1) return;
    tab.historyIndex += 1;
    const entry = tab.history[tab.historyIndex];
    void this.loadUrlIntoTab(tab, entry.url, false, entry.scrollY);
  }

  private async loadUrlIntoTab(
    tab: BrowserTab,
    rawUrl: string,
    pushHistory: boolean,
    restoreScrollY = 0,
  ): Promise<void> {
    tab.loading = true;
    tab.metrics.status = 'Fetching…';
    if (tab === this.activeTab) {
      this.needsRepaint = true;
      this.syncChromeUI();
    }

    const activePids = this.tabs.map((t) => t.pid);
    const result = await this.requestServer.fetchPage(rawUrl, tab.pageState, activePids);
    tab.url = result.url;
    tab.html = result.html;
    tab.protocol = result.protocol;
    tab.secure = result.secure;
    tab.loading = false;
    tab.scrollY = restoreScrollY;
    tab.metrics.status = result.sourceLabel;

    this.compileTabDocument(tab);

    if (pushHistory) {
      tab.history = tab.history.slice(0, tab.historyIndex + 1);
      tab.history.push({url: tab.url, title: tab.title, scrollY: 0});
      tab.historyIndex = tab.history.length - 1;
    }

    if (tab === this.activeTab) {
      this.hoveredRegion = null;
      this.inspector.selectedNodeId = null;
      this.inspector.domScrollOffset = 0;
      this.needsRepaint = true;
      this.rebuild3DLayersIfActive();
      this.syncChromeUI();
      this.syncInspectorUI();
    } else {
      this.syncChromeUI();
    }
  }

  private compileTabDocument(tab: BrowserTab): void {
    const parsed = this.libWeb.parseHTML(tab.html);
    tab.document = parsed.document;
    tab.title = parsed.title;
    tab.flatNodes = parsed.flatNodes;
    tab.metrics.parseMs = parsed.parseMs;
    tab.metrics.domNodes = parsed.flatNodes.length;

    const laidOut = this.libWeb.layoutDocument(parsed.document, VIEWPORT_WIDTH - 16, tab.zoom);
    tab.layoutRoot = laidOut.layoutRoot;
    tab.hitRegions = laidOut.hitRegions;
    tab.contentHeight = laidOut.contentHeight;
    tab.metrics.layoutMs = laidOut.layoutMs;
    tab.metrics.layoutBoxes = laidOut.layoutBoxes;
    tab.metrics.memoryMb = Number((14.2 + parsed.flatNodes.length * 0.08 + laidOut.layoutBoxes * 0.05).toFixed(1));
  }

  private relayoutActiveTab(): void {
    const tab = this.activeTab;
    if (!tab || !tab.document) return;
    const laidOut = this.libWeb.layoutDocument(tab.document, VIEWPORT_WIDTH - 16, tab.zoom);
    tab.layoutRoot = laidOut.layoutRoot;
    tab.hitRegions = laidOut.hitRegions;
    tab.contentHeight = laidOut.contentHeight;
    tab.metrics.layoutMs = laidOut.layoutMs;
    tab.metrics.layoutBoxes = laidOut.layoutBoxes;
    const maxScroll = Math.max(0, tab.contentHeight - VIEWPORT_HEIGHT);
    tab.scrollY = THREE.MathUtils.clamp(tab.scrollY, 0, maxScroll);
    this.needsRepaint = true;
    this.rebuild3DLayersIfActive();
  }

  private adjustZoom(delta: number): void {
    const tab = this.activeTab;
    if (!tab) return;
    tab.zoom = Number(THREE.MathUtils.clamp(tab.zoom + delta, 0.7, 1.5).toFixed(2));
    this.relayoutActiveTab();
    this.syncChromeUI();
  }

  private scrollActiveTab(deltaY: number): void {
    const tab = this.activeTab;
    if (!tab) return;
    const maxScroll = Math.max(0, tab.contentHeight - VIEWPORT_HEIGHT);
    const next = THREE.MathUtils.clamp(tab.scrollY + deltaY, 0, maxScroll);
    if (Math.abs(next - tab.scrollY) < 0.2) return;
    tab.scrollY = next;
    this.needsRepaint = true;
    this.rebuild3DLayersIfActive();
  }

  private handleWheel(e: WheelEvent): void {
    if (!this.pointerCanvasPos) return;
    this.scrollActiveTab(e.deltaY * 0.65);
  }

  private hitTestRegion(canvasX: number, canvasY: number): HitRegion | null {
    const tab = this.activeTab;
    if (!tab) return null;
    const docY = canvasY + tab.scrollY;
    for (let i = tab.hitRegions.length - 1; i >= 0; i--) {
      const r = tab.hitRegions[i];
      if (
        canvasX >= r.x &&
        canvasX <= r.x + r.width &&
        docY >= r.y &&
        docY <= r.y + r.height
      ) {
        return r;
      }
    }
    return null;
  }

  private handleViewportHover(x: number, y: number): void {
    this.pointerCanvasPos = {x, y};
    const nextHover = this.hitTestRegion(x, y);
    if (nextHover !== this.hoveredRegion) {
      this.hoveredRegion = nextHover;
      this.updateStatusBar();
    }
    this.needsRepaint = true;
  }

  private handleViewportLeave(): void {
    this.pointerCanvasPos = null;
    if (this.hoveredRegion !== null) {
      this.hoveredRegion = null;
      this.updateStatusBar();
    }
    this.needsRepaint = true;
  }

  private handleViewportClick(x: number, y: number): void {
    const tab = this.activeTab;
    if (!tab) return;
    const hit = this.hitTestRegion(x, y);
    if (!hit) return;

    if (hit.kind === 'link' && hit.href) {
      void this.navigateActiveTab(hit.href);
      return;
    }

    if (hit.action) {
      const outcome = this.libJs.executeAction(hit.action, tab);
      if (outcome.navigateUrl) {
        void this.navigateActiveTab(outcome.navigateUrl);
      } else if (outcome.needsRecompileHtml) {
        void this.loadUrlIntoTab(tab, tab.url, false, tab.scrollY);
      } else {
        this.needsRepaint = true;
        this.syncInspectorUI();
      }
    } else if (hit.href) {
      void this.navigateActiveTab(hit.href);
    }
  }

  private toggleDevTools(force?: boolean): void {
    this.inspector.visible = force ?? !this.inspector.visible;
    this.devToolsBtn.style.backgroundColor = this.inspector.visible
      ? '#d93848'
      : 'rgba(255, 255, 255, 0.1)';
    this.syncInspectorUI();
  }

  private toggleLayoutBoxes(): void {
    this.inspector.showLayoutBoxes = !this.inspector.showLayoutBoxes;
    this.needsRepaint = true;
    this.syncInspectorUI();
  }

  private toggle3DLayers(): void {
    this.inspector.show3DLayers = !this.inspector.show3DLayers;
    this.domLayers.setEnabled(this.inspector.show3DLayers);
    this.mascot.setActiveGlow(this.inspector.show3DLayers);
    this.layersBtn.style.backgroundColor = this.inspector.show3DLayers
      ? '#2563eb'
      : 'rgba(255, 255, 255, 0.1)';
    if (this.inspector.show3DLayers) {
      this.rebuild3DLayersIfActive();
    }
    this.syncInspectorUI();
  }

  private rebuild3DLayersIfActive(): void {
    if (!this.inspector.show3DLayers) return;
    const tab = this.activeTab;
    this.domLayers.rebuild(
      tab?.layoutRoot ?? null,
      tab?.scrollY ?? 0,
      1.14,
      0.62,
      this.inspector.selectedNodeId,
    );
  }

  private resetSpatialPose(): void {
    this.browserCard.position.set(0, 1.46, -1.24);
    this.browserCard.rotation.set(0, 0, 0);
    this.browserCard.scale.setScalar(1);

    this.devToolsCard.position.set(0.92, 1.46, -1.12);
    this.devToolsCard.rotation.set(0, -0.26, 0);
    this.devToolsCard.scale.setScalar(1);
  }

  private syncChromeUI(): void {
    const tab = this.activeTab;
    for (let i = 0; i < MAX_TABS; i++) {
      const slot = this.tabSlots[i];
      const t = this.tabs[i];
      if (!t) {
        slot.wrapper.visible = false;
        continue;
      }
      slot.wrapper.visible = true;
      const isActive = i === this.activeTabIndex;
      const shortTitle = t.title.length > 17 ? `${t.title.slice(0, 16)}…` : t.title;
      slot.selectBtn.label = shortTitle;
      slot.selectBtn.style.backgroundColor = isActive
        ? '#d93848'
        : 'rgba(255, 255, 255, 0.06)';
      slot.wrapper.style.backgroundColor = isActive
        ? 'rgba(217, 56, 72, 0.28)'
        : 'rgba(255, 255, 255, 0.04)';
      slot.closeBtn.visible = this.tabs.length > 1;
    }

    this.newTabBtn.disabled = this.tabs.length >= MAX_TABS;

    if (!tab) return;
    this.backBtn.disabled = tab.historyIndex <= 0;
    this.forwardBtn.disabled = tab.historyIndex >= tab.history.length - 1;
    this.addressInput.value = tab.url;
    this.zoomLabel.text = `${Math.round(tab.zoom * 100)}%`;

    this.lockIcon.icon = tab.protocol === 'about' ? 'verified' : tab.secure ? 'lock' : 'public';
    this.lockIcon.style.color =
      tab.protocol === 'about' ? '#ff6b7a' : tab.secure ? '#34d399' : '#fbbf24';

    this.updateStatusBar();
  }

  private updateStatusBar(): void {
    const tab = this.activeTab;
    if (!tab) return;
    if (this.hoveredRegion) {
      const target = this.hoveredRegion.href
        ? `→ ${this.hoveredRegion.href}`
        : `⚡ Action: ${this.hoveredRegion.label}`;
      this.statusLeft.text = target.length > 68 ? `${target.slice(0, 67)}…` : target;
    } else {
      this.statusLeft.text = `${tab.metrics.status}  •  ${tab.url}`;
    }
    const m = tab.metrics;
    this.statusRight.text =
      `PID ${m.pid}  •  Parse ${m.parseMs}ms  •  Layout ${m.layoutMs}ms  •  Paint ${m.paintMs}ms  •  ${m.domNodes} DOM nodes`;
  }

  private syncInspectorUI(): void {
    const tab = this.activeTab;
    if (!tab) return;
    this.devToolsCard.sync(this.inspector, tab, this.tabs, this.libJs.logs);
  }

  public update(): void {
    const dt = Math.min(0.05, xb.getDeltaTime());
    this.elapsed += dt;
    this.frameCounter++;

    this.domLayers.update(dt);

    const tab = this.activeTab;
    const hasAnimatedWidget =
      tab &&
      (tab.loading || tab.url === 'about:ladybird' || tab.url === 'about:architecture');

    if (hasAnimatedWidget && this.elapsed - this.lastAnimatedPaint > 0.085) {
      this.needsRepaint = true;
      this.lastAnimatedPaint = this.elapsed;
    }

    if (this.needsRepaint && tab) {
      this.needsRepaint = false;
      const paintMs = this.libGfx.paint(tab.layoutRoot, {
        scrollY: tab.scrollY,
        contentHeight: tab.contentHeight,
        hoveredRegion: this.hoveredRegion,
        pointerCanvasPos: this.pointerCanvasPos,
        showLayoutBoxes: this.inspector.showLayoutBoxes,
        selectedNodeId: this.inspector.selectedNodeId,
        pageState: tab.pageState,
        loading: tab.loading,
        timeSec: this.elapsed,
      });
      tab.metrics.paintMs = paintMs;
      this.updateStatusBar();
    }

    // Run built-in spatial UI layout validation once after initial layout frames complete
    if (!this.validatedLayout && this.frameCounter === 12) {
      this.validatedLayout = true;
      try {
        const report = xb.ui.validate();
        if (report.ready && !report.ok) {
          console.warn('Ladybird XR UI validation issues:', report.issues);
        }
      } catch {
        // Ignore if validation is unavailable before first frame
      }
    }
  }

  public dispose(): void {
    window.removeEventListener('wheel', this.onWheelBound);
    this.libGfx?.dispose();
    this.domLayers?.dispose();
    this.mascot?.dispose();
    this.envRenderTarget?.dispose();
  }
}
