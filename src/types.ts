export interface ComputedStyle {
  display: 'block' | 'inline' | 'flex' | 'none';
  flexDirection: 'row' | 'column';
  gap: number;
  backgroundColor: string;
  backgroundGradient?: [string, string];
  color: string;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  fontFamily: 'sans' | 'mono' | 'serif';
  lineHeight: number;
  textAlign: 'left' | 'center' | 'right';
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  widthPercent?: number;
  minHeight?: number;
  textDecoration: 'none' | 'underline';
  cursor: 'default' | 'pointer';
}

export interface DOMNode {
  id: number;
  type: 'document' | 'element' | 'text';
  tag: string;
  text: string;
  attributes: Record<string, string>;
  classes: string[];
  children: DOMNode[];
  parent: DOMNode | null;
  depth: number;
  style: ComputedStyle;
}

export interface TextLine {
  text: string;
  x: number;
  y: number;
  width: number;
  font: string;
  color: string;
  underline: boolean;
}

export interface LayoutBox {
  node: DOMNode;
  x: number;
  y: number;
  width: number;
  height: number;
  contentX: number;
  contentY: number;
  contentWidth: number;
  contentHeight: number;
  depth: number;
  lines: TextLine[];
  children: LayoutBox[];
  interactive?: {
    kind: 'link' | 'button';
    href?: string;
    action?: string;
    label: string;
  };
  widget?: string;
}

export interface HitRegion {
  box: LayoutBox;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'link' | 'button';
  href?: string;
  action?: string;
  label: string;
}

export interface ProcessMetrics {
  pid: number;
  parseMs: number;
  layoutMs: number;
  paintMs: number;
  domNodes: number;
  layoutBoxes: number;
  memoryMb: number;
  status: string;
}

export interface ConsoleEntry {
  id: number;
  level: 'log' | 'info' | 'warn' | 'error' | 'result';
  text: string;
  timestamp: string;
}

export interface HistoryEntry {
  url: string;
  title: string;
  scrollY: number;
}

export interface PageState {
  counter: number;
  darkPage: boolean;
  acidVerified: boolean;
  wptRunning: boolean;
  wptRunCount: number;
  playgroundTemplate: number;
  customSnippets: string[];
  statusBanner: string;
}

export interface BrowserTab {
  id: number;
  pid: number;
  title: string;
  url: string;
  html: string;
  loading: boolean;
  secure: boolean;
  protocol: 'about' | 'https' | 'data';
  history: HistoryEntry[];
  historyIndex: number;
  scrollY: number;
  contentHeight: number;
  zoom: number;
  document: DOMNode | null;
  layoutRoot: LayoutBox | null;
  hitRegions: HitRegion[];
  flatNodes: DOMNode[];
  metrics: ProcessMetrics;
  pageState: PageState;
}

export interface BookmarkItem {
  label: string;
  icon: string;
  url: string;
}

export type InspectorTab = 'elements' | 'console' | 'process';

export interface InspectorState {
  visible: boolean;
  activeTab: InspectorTab;
  selectedNodeId: number | null;
  showLayoutBoxes: boolean;
  show3DLayers: boolean;
  domScrollOffset: number;
}
