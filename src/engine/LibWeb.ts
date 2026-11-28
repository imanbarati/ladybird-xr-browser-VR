import type {ComputedStyle, DOMNode, HitRegion, LayoutBox, TextLine} from '../types.ts';

interface CssRule {
  selector: string;
  declarations: Record<string, string>;
  specificity: number;
}

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const DEFAULT_STYLE: ComputedStyle = {
  display: 'block',
  flexDirection: 'column',
  gap: 0,
  backgroundColor: 'transparent',
  color: '#e8edf7',
  fontSize: 17,
  fontWeight: 'normal',
  fontFamily: 'sans',
  lineHeight: 1.5,
  textAlign: 'left',
  paddingTop: 0,
  paddingRight: 0,
  paddingBottom: 0,
  paddingLeft: 0,
  marginTop: 0,
  marginBottom: 0,
  marginLeft: 0,
  marginRight: 0,
  borderRadius: 0,
  borderWidth: 0,
  borderColor: 'transparent',
  textDecoration: 'none',
  cursor: 'default',
};

const UA_STYLES: Record<string, Partial<ComputedStyle>> = {
  body: {
    backgroundColor: '#0e131d',
    color: '#e8edf7',
    paddingTop: 32,
    paddingRight: 44,
    paddingBottom: 48,
    paddingLeft: 44,
    fontSize: 17,
  },
  h1: {
    fontSize: 38,
    fontWeight: 'bold',
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 1.2,
    color: '#ffffff',
  },
  h2: {
    fontSize: 26,
    fontWeight: 'bold',
    marginTop: 22,
    marginBottom: 10,
    lineHeight: 1.25,
    color: '#f3f6fc',
  },
  h3: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 8,
    lineHeight: 1.3,
    color: '#eef2fb',
  },
  p: {
    marginTop: 4,
    marginBottom: 12,
    lineHeight: 1.55,
  },
  a: {
    color: '#6bb3ff',
    textDecoration: 'underline',
    cursor: 'pointer',
    marginTop: 3,
    marginBottom: 5,
  },
  button: {
    display: 'block',
    backgroundColor: '#d93848',
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
    paddingTop: 11,
    paddingRight: 18,
    paddingBottom: 11,
    paddingLeft: 18,
    borderRadius: 10,
    cursor: 'pointer',
    textAlign: 'center',
  },
  code: {
    fontFamily: 'mono',
    fontSize: 15,
    backgroundColor: '#192233',
    color: '#8ce99a',
    paddingTop: 4,
    paddingRight: 8,
    paddingBottom: 4,
    paddingLeft: 8,
    borderRadius: 6,
  },
  pre: {
    fontFamily: 'mono',
    fontSize: 14,
    backgroundColor: '#121926',
    color: '#b8e994',
    paddingTop: 14,
    paddingRight: 18,
    paddingBottom: 14,
    paddingLeft: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#29354d',
    marginTop: 10,
    marginBottom: 14,
    lineHeight: 1.5,
  },
  blockquote: {
    backgroundColor: '#161e2e',
    borderWidth: 2,
    borderColor: '#d93848',
    borderRadius: 10,
    paddingTop: 14,
    paddingRight: 18,
    paddingBottom: 14,
    paddingLeft: 20,
    marginTop: 12,
    marginBottom: 14,
    color: '#cfd8ea',
  },
  hr: {
    backgroundColor: '#263248',
    minHeight: 2,
    marginTop: 16,
    marginBottom: 16,
  },
  ul: {
    paddingLeft: 20,
    marginTop: 6,
    marginBottom: 14,
  },
  li: {
    marginTop: 3,
    marginBottom: 5,
    lineHeight: 1.48,
  },
  head: {display: 'none'},
  style: {display: 'none'},
  script: {display: 'none'},
  title: {display: 'none'},
  meta: {display: 'none'},
  link: {display: 'none'},
};

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&rarr;/g, '→')
    .replace(/&bull;/g, '•');
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrText)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeEntities(val);
  }
  return attrs;
}

function parseCssDeclarations(block: string): Record<string, string> {
  const declarations: Record<string, string> = {};
  const parts = block.split(';');
  for (const part of parts) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (prop && val) declarations[prop] = val;
  }
  return declarations;
}

function parseStylesheet(cssText: string): CssRule[] {
  const rules: CssRule[] = [];
  const cleaned = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const ruleRegex = /([^{}]+)\{([^{}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = ruleRegex.exec(cleaned)) !== null) {
    const selectors = match[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const declarations = parseCssDeclarations(match[2]);
    for (const selector of selectors) {
      let specificity = 1;
      if (selector.startsWith('#')) specificity = 100;
      else if (selector.includes('.')) specificity = selector.startsWith('.') ? 10 : 11;
      rules.push({selector, declarations, specificity});
    }
  }
  return rules;
}

function matchesSelector(node: DOMNode, selector: string): boolean {
  if (node.type !== 'element') return false;
  const clean = selector.trim();
  if (!clean || clean.includes(' ')) {
    // Support simple descendant selectors like "nav a" or ".card p"
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 2) {
      if (!matchesSimpleSelector(node, parts[1])) return false;
      let ancestor = node.parent;
      while (ancestor) {
        if (matchesSimpleSelector(ancestor, parts[0])) return true;
        ancestor = ancestor.parent;
      }
      return false;
    }
    return false;
  }
  return matchesSimpleSelector(node, clean);
}

function matchesSimpleSelector(node: DOMNode, selector: string): boolean {
  if (node.type !== 'element') return false;
  if (selector === '*') return true;
  if (selector.startsWith('#')) {
    return node.attributes.id === selector.slice(1);
  }
  if (selector.startsWith('.')) {
    return node.classes.includes(selector.slice(1));
  }
  if (selector.includes('.')) {
    const [tag, cls] = selector.split('.');
    return node.tag === tag.toLowerCase() && node.classes.includes(cls);
  }
  return node.tag === selector.toLowerCase();
}

function parsePx(val: string, fallback: number): number {
  const num = parseFloat(val);
  return Number.isFinite(num) ? num : fallback;
}

function applyBoxShorthand(
  value: string,
  target: ComputedStyle,
  prefix: 'padding' | 'margin',
): void {
  const nums = value
    .split(/\s+/)
    .map((v) => parsePx(v, 0));
  let t = 0;
  let r = 0;
  let b = 0;
  let l = 0;
  if (nums.length === 1) {
    t = r = b = l = nums[0];
  } else if (nums.length === 2) {
    t = b = nums[0];
    r = l = nums[1];
  } else if (nums.length === 3) {
    t = nums[0];
    r = l = nums[1];
    b = nums[2];
  } else if (nums.length >= 4) {
    [t, r, b, l] = nums;
  }
  if (prefix === 'padding') {
    target.paddingTop = t;
    target.paddingRight = r;
    target.paddingBottom = b;
    target.paddingLeft = l;
  } else {
    target.marginTop = t;
    target.marginRight = r;
    target.marginBottom = b;
    target.marginLeft = l;
  }
}

function applyDeclarations(
  style: ComputedStyle,
  declarations: Record<string, string>,
): void {
  for (const [prop, val] of Object.entries(declarations)) {
    switch (prop) {
      case 'display':
        if (val === 'flex' || val === 'block' || val === 'inline' || val === 'none') {
          style.display = val;
        }
        break;
      case 'flex-direction':
        if (val === 'row' || val === 'column') style.flexDirection = val;
        break;
      case 'gap':
        style.gap = parsePx(val, 0);
        break;
      case 'background':
      case 'background-color': {
        const gradMatch = val.match(/linear-gradient\([^,]+,\s*([^,]+),\s*([^)]+)\)/i);
        if (gradMatch) {
          style.backgroundGradient = [gradMatch[1].trim(), gradMatch[2].trim()];
          style.backgroundColor = gradMatch[1].trim();
        } else {
          style.backgroundColor = val;
          style.backgroundGradient = undefined;
        }
        break;
      }
      case 'color':
        style.color = val;
        break;
      case 'font-size':
        style.fontSize = parsePx(val, style.fontSize);
        break;
      case 'font-weight':
        style.fontWeight = val === 'bold' || parseInt(val, 10) >= 600 ? 'bold' : 'normal';
        break;
      case 'font-family':
        if (val.includes('mono') || val.includes('Courier')) style.fontFamily = 'mono';
        else if (val.includes('serif') && !val.includes('sans')) style.fontFamily = 'serif';
        else style.fontFamily = 'sans';
        break;
      case 'line-height':
        style.lineHeight = parsePx(val, style.lineHeight);
        break;
      case 'text-align':
        if (val === 'left' || val === 'center' || val === 'right') style.textAlign = val;
        break;
      case 'padding':
        applyBoxShorthand(val, style, 'padding');
        break;
      case 'padding-top':
        style.paddingTop = parsePx(val, 0);
        break;
      case 'padding-right':
        style.paddingRight = parsePx(val, 0);
        break;
      case 'padding-bottom':
        style.paddingBottom = parsePx(val, 0);
        break;
      case 'padding-left':
        style.paddingLeft = parsePx(val, 0);
        break;
      case 'margin':
        applyBoxShorthand(val, style, 'margin');
        break;
      case 'margin-top':
        style.marginTop = parsePx(val, 0);
        break;
      case 'margin-bottom':
        style.marginBottom = parsePx(val, 0);
        break;
      case 'margin-left':
        style.marginLeft = parsePx(val, 0);
        break;
      case 'margin-right':
        style.marginRight = parsePx(val, 0);
        break;
      case 'border-radius':
        style.borderRadius = parsePx(val, 0);
        break;
      case 'border': {
        const parts = val.split(/\s+/);
        style.borderWidth = parsePx(parts[0] ?? '1', 1);
        style.borderColor = parts[parts.length - 1] ?? '#334155';
        break;
      }
      case 'border-color':
        style.borderColor = val;
        break;
      case 'border-width':
        style.borderWidth = parsePx(val, 1);
        break;
      case 'width':
        if (val.endsWith('%')) style.widthPercent = parseFloat(val);
        break;
      case 'min-height':
      case 'height':
        style.minHeight = parsePx(val, 0);
        break;
      case 'text-decoration':
        style.textDecoration = val.includes('underline') ? 'underline' : 'none';
        break;
      case 'cursor':
        style.cursor = val === 'pointer' ? 'pointer' : 'default';
        break;
    }
  }
}

export function buildFontString(style: ComputedStyle, zoom = 1): string {
  const size = Math.max(10, Math.round(style.fontSize * zoom));
  const weight = style.fontWeight === 'bold' ? '700' : '400';
  const family =
    style.fontFamily === 'mono'
      ? '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace'
      : style.fontFamily === 'serif'
        ? 'Georgia, "Times New Roman", serif'
        : '"Google Sans", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  return `${weight} ${size}px ${family}`;
}

export class LibWebEngine {
  private measureCanvas: HTMLCanvasElement;
  private measureCtx: CanvasRenderingContext2D;
  private nextNodeId = 1;

  constructor() {
    this.measureCanvas = document.createElement('canvas');
    this.measureCanvas.width = 16;
    this.measureCanvas.height = 16;
    const ctx = this.measureCanvas.getContext('2d');
    if (!ctx) throw new Error('LibWeb failed to initialize 2D font metrics context.');
    this.measureCtx = ctx;
  }

  public parseHTML(html: string): {
    document: DOMNode;
    title: string;
    flatNodes: DOMNode[];
    cssRules: CssRule[];
    parseMs: number;
  } {
    const t0 = performance.now();
    this.nextNodeId = 1;

    const root: DOMNode = {
      id: this.nextNodeId++,
      type: 'document',
      tag: '#document',
      text: '',
      attributes: {},
      classes: [],
      children: [],
      parent: null,
      depth: 0,
      style: {...DEFAULT_STYLE},
    };

    const stack: DOMNode[] = [root];
    const tokenRegex = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
    let match: RegExpExecArray | null;

    while ((match = tokenRegex.exec(html)) !== null) {
      if (match[0].startsWith('<!--') || match[0].toLowerCase().startsWith('<!doctype')) {
        continue;
      }

      if (match[1]) {
        const closingTag = match[1].toLowerCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tag === closingTag) {
            stack.length = i;
            break;
          }
        }
      } else if (match[2]) {
        const tag = match[2].toLowerCase();
        const rawAttrs = match[3] ?? '';
        const selfClosing = rawAttrs.trimEnd().endsWith('/') || VOID_TAGS.has(tag);
        const attributes = parseAttributes(rawAttrs.replace(/\/$/, ''));
        const parent = stack[stack.length - 1];
        const classes = attributes.class
          ? attributes.class.split(/\s+/).filter(Boolean)
          : [];

        const element: DOMNode = {
          id: this.nextNodeId++,
          type: 'element',
          tag,
          text: '',
          attributes,
          classes,
          children: [],
          parent,
          depth: parent.depth + 1,
          style: {...DEFAULT_STYLE},
        };
        parent.children.push(element);
        if (!selfClosing) {
          stack.push(element);
        }
      } else if (match[4]) {
        const parent = stack[stack.length - 1];
        const raw = match[4];
        const preserveWhitespace = parent.tag === 'pre' || parent.tag === 'style' || parent.tag === 'script';
        const decoded = decodeEntities(preserveWhitespace ? raw : raw.replace(/\s+/g, ' '));
        if (!preserveWhitespace && decoded.trim().length === 0) continue;

        const textNode: DOMNode = {
          id: this.nextNodeId++,
          type: 'text',
          tag: '#text',
          text: preserveWhitespace ? decoded : decoded.trim(),
          attributes: {},
          classes: [],
          children: [],
          parent,
          depth: parent.depth + 1,
          style: {...DEFAULT_STYLE},
        };
        parent.children.push(textNode);
      }
    }

    let title = 'Untitled — Ladybird';
    const cssChunks: string[] = [];
    const flatNodes: DOMNode[] = [];

    const walk = (node: DOMNode) => {
      if (node.type === 'element') {
        flatNodes.push(node);
        if (node.tag === 'title') {
          const text = node.children.map((c) => c.text).join('').trim();
          if (text) title = text;
        }
        if (node.tag === 'style') {
          cssChunks.push(node.children.map((c) => c.text).join('\n'));
        }
      }
      for (const child of node.children) walk(child);
    };
    walk(root);

    const cssRules = parseStylesheet(cssChunks.join('\n'));
    this.computeStyles(root, cssRules, DEFAULT_STYLE);

    const parseMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)));
    return {document: root, title, flatNodes, cssRules, parseMs};
  }

  private computeStyles(node: DOMNode, rules: CssRule[], inherited: ComputedStyle): void {
    const computed: ComputedStyle = {
      ...DEFAULT_STYLE,
      color: inherited.color,
      fontSize: inherited.fontSize,
      fontWeight: inherited.fontWeight,
      fontFamily: inherited.fontFamily,
      lineHeight: inherited.lineHeight,
      textAlign: inherited.textAlign,
    };

    if (node.type === 'element') {
      const ua = UA_STYLES[node.tag];
      if (ua) Object.assign(computed, ua);

      const matched = rules
        .filter((rule) => matchesSelector(node, rule.selector))
        .sort((a, b) => a.specificity - b.specificity);

      for (const rule of matched) {
        applyDeclarations(computed, rule.declarations);
      }

      if (node.attributes.style) {
        applyDeclarations(computed, parseCssDeclarations(node.attributes.style));
      }
    }

    node.style = computed;
    for (const child of node.children) {
      this.computeStyles(child, rules, computed);
    }
  }

  public layoutDocument(
    document: DOMNode,
    viewportWidth: number,
    zoom = 1,
  ): {
    layoutRoot: LayoutBox;
    hitRegions: HitRegion[];
    contentHeight: number;
    layoutBoxes: number;
    layoutMs: number;
  } {
    const t0 = performance.now();
    const hitRegions: HitRegion[] = [];
    let boxCount = 0;

    const findBody = (n: DOMNode): DOMNode => {
      if (n.tag === 'body') return n;
      for (const c of n.children) {
        const found = findBody(c);
        if (found.tag === 'body') return found;
      }
      return document;
    };

    const bodyNode = findBody(document);

    const layoutNode = (
      node: DOMNode,
      x: number,
      y: number,
      availableWidth: number,
    ): LayoutBox | null => {
      if (node.type === 'element' && node.style.display === 'none') return null;

      const s = node.style;
      const scale = zoom;
      const mt = s.marginTop * scale;
      const mb = s.marginBottom * scale;
      const ml = s.marginLeft * scale;
      const mr = s.marginRight * scale;
      const pt = s.paddingTop * scale;
      const pr = s.paddingRight * scale;
      const pb = s.paddingBottom * scale;
      const pl = s.paddingLeft * scale;

      const boxX = x + ml;
      const boxY = y + mt;
      const boxWidth = s.widthPercent
        ? Math.max(80, (availableWidth - ml - mr) * (s.widthPercent / 100))
        : Math.max(40, availableWidth - ml - mr);

      const contentX = boxX + pl;
      const contentY = boxY + pt;
      const contentWidth = Math.max(20, boxWidth - pl - pr);

      const lines: TextLine[] = [];
      const childBoxes: LayoutBox[] = [];
      let cursorY = contentY;

      const widget = node.attributes['data-widget'];
      if (widget) {
        const widgetH = (s.minHeight ?? 230) * scale;
        cursorY = contentY + widgetH;
      } else if (node.tag === 'hr') {
        cursorY = contentY + Math.max(2, (s.minHeight ?? 2) * scale);
      } else {
        const directText = this.collectDirectText(node);
        if (directText.length > 0 && node.children.every((c) => c.type === 'text' || c.tag === 'br' || c.tag === 'strong' || c.tag === 'code' || c.tag === 'span')) {
          const prefix = node.tag === 'li' ? '• ' : '';
          const wrapped = this.wrapText(
            prefix + directText,
            s,
            contentX,
            cursorY,
            contentWidth,
            scale,
            node.tag === 'pre',
          );
          lines.push(...wrapped.lines);
          cursorY = wrapped.endY;
        } else {
          // Layout element children (flex-row or block column)
          const visibleChildren = node.children.filter(
            (c) => !(c.type === 'element' && c.style.display === 'none'),
          );

          if (s.display === 'flex' && s.flexDirection === 'row') {
            const elemChildren = visibleChildren.filter((c) => c.type === 'element');
            const gap = s.gap * scale;
            const count = Math.max(1, elemChildren.length);
            const totalGap = gap * Math.max(0, count - 1);
            const colWidth = (contentWidth - totalGap) / count;
            let rowMaxHeight = 0;
            let cursorX = contentX;

            for (const child of elemChildren) {
              const childW = child.style.widthPercent
                ? (contentWidth - totalGap) * (child.style.widthPercent / 100)
                : colWidth;
              const childBox = layoutNode(child, cursorX, cursorY, childW);
              if (childBox) {
                childBoxes.push(childBox);
                const fullH = childBox.height + (child.style.marginTop + child.style.marginBottom) * scale;
                if (fullH > rowMaxHeight) rowMaxHeight = fullH;
              }
              cursorX += childW + gap;
            }
            // Equalize heights of flex-row siblings for crisp cards
            for (const cb of childBoxes) {
              if (cb.height < rowMaxHeight && cb.node.style.backgroundColor !== 'transparent') {
                cb.height = rowMaxHeight;
              }
            }
            cursorY += rowMaxHeight;
          } else {
            const gap = s.display === 'flex' ? s.gap * scale : 0;
            let placedCount = 0;
            for (const child of visibleChildren) {
              if (child.type === 'text') {
                const wrapped = this.wrapText(
                  child.text,
                  s,
                  contentX,
                  cursorY,
                  contentWidth,
                  scale,
                  node.tag === 'pre',
                );
                lines.push(...wrapped.lines);
                cursorY = wrapped.endY;
              } else {
                if (placedCount > 0 && gap > 0) cursorY += gap;
                const childBox = layoutNode(child, contentX, cursorY, contentWidth);
                if (childBox) {
                  childBoxes.push(childBox);
                  cursorY = childBox.y + childBox.height + child.style.marginBottom * scale;
                  placedCount++;
                }
              }
            }
          }
        }
      }

      const contentHeight = Math.max(0, cursorY - contentY);
      const minH = (s.minHeight ?? 0) * scale;
      const boxHeight = Math.max(minH, contentHeight + pt + pb);

      let interactive: LayoutBox['interactive'];
      if (node.tag === 'a' && node.attributes.href) {
        interactive = {
          kind: 'link',
          href: node.attributes.href,
          label: this.collectDirectText(node) || node.attributes.href,
        };
      } else if (node.tag === 'button' || node.attributes['data-action']) {
        interactive = {
          kind: 'button',
          action: node.attributes['data-action'],
          href: node.attributes.href,
          label: this.collectDirectText(node) || 'Button',
        };
      }

      const layoutBox: LayoutBox = {
        node,
        x: boxX,
        y: boxY,
        width: boxWidth,
        height: boxHeight,
        contentX,
        contentY,
        contentWidth,
        contentHeight,
        depth: node.depth,
        lines,
        children: childBoxes,
        interactive,
        widget,
      };
      boxCount++;

      if (interactive) {
        hitRegions.push({
          box: layoutBox,
          x: boxX,
          y: boxY,
          width: boxWidth,
          height: boxHeight,
          kind: interactive.kind,
          href: interactive.href,
          action: interactive.action,
          label: interactive.label,
        });
      }

      // Preserve margin bottom spacing at caller level
      void mb;
      return layoutBox;
    };

    const layoutRoot = layoutNode(bodyNode, 0, 0, viewportWidth) ?? {
      node: bodyNode,
      x: 0,
      y: 0,
      width: viewportWidth,
      height: 800,
      contentX: 0,
      contentY: 0,
      contentWidth: viewportWidth,
      contentHeight: 800,
      depth: 1,
      lines: [],
      children: [],
    };

    const layoutMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)));
    const contentHeight = Math.max(800, Math.ceil(layoutRoot.height + 40));
    return {layoutRoot, hitRegions, contentHeight, layoutBoxes: boxCount, layoutMs};
  }

  private collectDirectText(node: DOMNode): string {
    let out = '';
    for (const child of node.children) {
      if (child.type === 'text') {
        out += (out && !out.endsWith(' ') && !child.text.startsWith(' ') ? ' ' : '') + child.text;
      } else if (child.tag === 'br') {
        out += '\n';
      } else if (child.tag === 'strong' || child.tag === 'code' || child.tag === 'span') {
        const inner = this.collectDirectText(child);
        if (inner) out += (out && !out.endsWith(' ') ? ' ' : '') + inner;
      }
    }
    return out;
  }

  private wrapText(
    text: string,
    style: ComputedStyle,
    startX: number,
    startY: number,
    maxWidth: number,
    zoom: number,
    preserveLines: boolean,
  ): {lines: TextLine[]; endY: number} {
    const font = buildFontString(style, zoom);
    this.measureCtx.font = font;
    const fontSize = Math.max(10, Math.round(style.fontSize * zoom));
    const lineH = Math.round(fontSize * style.lineHeight);
    const lines: TextLine[] = [];

    const paragraphs = preserveLines ? text.split('\n') : text.split('\n');
    let y = startY;

    for (const paragraph of paragraphs) {
      if (preserveLines) {
        const w = this.measureCtx.measureText(paragraph).width;
        let lineX = startX;
        if (style.textAlign === 'center') lineX = startX + Math.max(0, (maxWidth - w) / 2);
        else if (style.textAlign === 'right') lineX = startX + Math.max(0, maxWidth - w);
        lines.push({
          text: paragraph,
          x: lineX,
          y: y + fontSize,
          width: w,
          font,
          color: style.color,
          underline: style.textDecoration === 'underline',
        });
        y += lineH;
        continue;
      }

      const words = paragraph.trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        y += Math.round(lineH * 0.5);
        continue;
      }

      let current = words[0];
      for (let i = 1; i < words.length; i++) {
        const candidate = `${current} ${words[i]}`;
        if (this.measureCtx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          const w = this.measureCtx.measureText(current).width;
          let lineX = startX;
          if (style.textAlign === 'center') lineX = startX + Math.max(0, (maxWidth - w) / 2);
          else if (style.textAlign === 'right') lineX = startX + Math.max(0, maxWidth - w);
          lines.push({
            text: current,
            x: lineX,
            y: y + fontSize,
            width: w,
            font,
            color: style.color,
            underline: style.textDecoration === 'underline',
          });
          y += lineH;
          current = words[i];
        }
      }

      const w = this.measureCtx.measureText(current).width;
      let lineX = startX;
      if (style.textAlign === 'center') lineX = startX + Math.max(0, (maxWidth - w) / 2);
      else if (style.textAlign === 'right') lineX = startX + Math.max(0, maxWidth - w);
      lines.push({
        text: current,
        x: lineX,
        y: y + fontSize,
        width: w,
        font,
        color: style.color,
        underline: style.textDecoration === 'underline',
      });
      y += lineH;
    }

    return {lines, endY: y};
  }
}
