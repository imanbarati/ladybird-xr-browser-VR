import type {PageState} from '../types.ts';

export interface FetchPageResult {
  url: string;
  html: string;
  protocol: 'about' | 'https' | 'data';
  secure: boolean;
  sourceLabel: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'about:newtab';
  if (
    trimmed.startsWith('about:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  if (trimmed.includes('.') && !trimmed.includes(' ')) {
    return `https://${trimmed}`;
  }
  // Treat plain text queries as Wikipedia/Web search via Ladybird RequestServer
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(trimmed.replace(/\s+/g, '_'))}`;
}

export class RequestServer {
  public async fetchPage(rawUrl: string, state: PageState, activePids: number[]): Promise<FetchPageResult> {
    const url = normalizeUrl(rawUrl);

    if (url.startsWith('data:text/html,')) {
      const html = decodeURIComponent(url.slice('data:text/html,'.length));
      return {
        url,
        html,
        protocol: 'data',
        secure: true,
        sourceLabel: 'Data URI',
      };
    }

    if (url === 'about:ladybird' || url === 'https://ladybird.org' || url === 'https://www.ladybird.org') {
      return {
        url,
        html: this.renderLadybirdHome(state),
        protocol: url.startsWith('https') ? 'https' : 'about',
        secure: true,
        sourceLabel: 'LibWeb Internal',
      };
    }

    if (url === 'about:newtab' || url === 'about:blank') {
      return {
        url: 'about:newtab',
        html: this.renderNewTab(state),
        protocol: 'about',
        secure: true,
        sourceLabel: 'Ladybird Start',
      };
    }

    if (url === 'about:acid2' || url.includes('acid2.acidtests.org')) {
      return {
        url,
        html: this.renderAcid2(state),
        protocol: url.startsWith('https') ? 'https' : 'about',
        secure: true,
        sourceLabel: 'Acid2 Suite',
      };
    }

    if (url === 'about:wpt' || url.includes('wpt.fyi')) {
      return {
        url,
        html: this.renderWpt(state),
        protocol: url.startsWith('https') ? 'https' : 'about',
        secure: true,
        sourceLabel: 'WPT Telemetry',
      };
    }

    if (url === 'about:architecture') {
      return {
        url,
        html: this.renderArchitecture(activePids),
        protocol: 'about',
        secure: true,
        sourceLabel: 'Multi-Process IPC',
      };
    }

    if (url === 'about:playground') {
      return {
        url,
        html: this.renderPlayground(state),
        protocol: 'about',
        secure: true,
        sourceLabel: 'LibWeb Sandbox',
      };
    }

    if (url === 'about:version') {
      return {
        url,
        html: this.renderVersion(activePids),
        protocol: 'about',
        secure: true,
        sourceLabel: 'Build Metadata',
      };
    }

    if (url.includes('wikipedia.org/wiki/')) {
      const slug = url.split('/wiki/')[1]?.split('#')[0]?.split('?')[0] || 'Ladybird_(web_browser)';
      return this.fetchWikipediaPage(url, slug);
    }

    if (url.includes('news.ycombinator.com')) {
      return this.fetchHackerNews(url);
    }

    if (url.includes('developer.mozilla.org')) {
      return {
        url,
        html: this.renderMdnReference(),
        protocol: 'https',
        secure: true,
        sourceLabel: 'MDN Docs Snapshot',
      };
    }

    return this.fetchGenericExternal(url);
  }

  private renderLadybirdHome(state: PageState): string {
    const bg = state.darkPage ? '#0d121d' : '#f4f6fb';
    const fg = state.darkPage ? '#e8edf7' : '#182032';
    const cardBg = state.darkPage ? '#151d2e' : '#ffffff';
    const cardBorder = state.darkPage ? '#26334d' : '#d6deec';
    const muted = state.darkPage ? '#9eb0cf' : '#4d5c78';

    return `<!DOCTYPE html>
<html>
<head>
  <title>Ladybird — Truly Independent Web Browser</title>
  <style>
    body { background: ${bg}; color: ${fg}; padding: 28 40 44 40; }
    .hero { min-height: 205; border-radius: 16; border: 1px solid ${cardBorder}; margin-bottom: 22; }
    .row { display: flex; flex-direction: row; gap: 18; margin-bottom: 20; }
    .card { background: ${cardBg}; border: 1px solid ${cardBorder}; border-radius: 14; padding: 18 20; }
    .muted { color: ${muted}; font-size: 15; }
    .badge { background: #2d1822; color: #ff8596; border: 1px solid #6b2434; border-radius: 8; padding: 6 12; font-size: 13; font-weight: bold; margin-bottom: 10; }
    .cta-row { display: flex; flex-direction: row; gap: 14; margin-top: 12; }
    .btn-secondary { background: #243047; color: #e8edf7; }
    .btn-accent { background: #0f766e; color: #ffffff; }
    .demo-box { background: ${cardBg}; border: 1px solid #d93848; border-radius: 14; padding: 18 22; margin-top: 8; margin-bottom: 20; }
  </style>
</head>
<body>
  <div class="hero" data-widget="ladybird-emblem"></div>

  <div class="row">
    <div class="card">
      <div class="badge">LIBWEB ENGINE</div>
      <h3>Built From Scratch</h3>
      <p class="muted">Zero Blink, WebKit, or Gecko code. Ladybird implements its own HTML5 parser, CSS cascade, Flexbox/Block layout engine, and DOM tree from first principles.</p>
      <a href="about:architecture">Explore Multi-Process Architecture →</a>
    </div>
    <div class="card">
      <div class="badge">WEB STANDARDS</div>
      <h3>Acid2 &amp; WPT Compliance</h3>
      <p class="muted">Continuously validated against the Acid2 specification and tens of thousands of Web Platform Tests across HTML, CSS, DOM, and LibJS.</p>
      <a href="about:acid2">Launch Acid2 Test →</a>
      <a href="about:wpt">View WPT Dashboard →</a>
    </div>
    <div class="card">
      <div class="badge">XR SPATIAL PORT</div>
      <h3>3D DOM Inspection</h3>
      <p class="muted">Inspect live parsed DOM layers extruded into 3D space, overlay CSS Box Model boundaries, and run expressions in the spatial LibJS console.</p>
      <a href="about:playground">Open Live HTML/JS Playground →</a>
    </div>
  </div>

  <div class="demo-box">
    <h3>Live LibJS + LibWeb Reactivity Check</h3>
    <p class="muted">Every click below runs inside the sandboxed LibJS runtime, mutates document state, and triggers a full LibWeb relayout + LibGfx repaint. Current counter: ${state.counter}  •  Page Theme: ${state.darkPage ? 'Dark' : 'Light'}</p>
    <div class="cta-row">
      <button data-action="increment-counter">Increment Counter (${state.counter})</button>
      <button class="btn-secondary" data-action="reset-counter">Reset Counter</button>
      <button class="btn-accent" data-action="toggle-page-theme">Toggle Page Color Scheme</button>
    </div>
  </div>

  <h2>Explore the Web in Ladybird XR</h2>
  <div class="row">
    <div class="card">
      <h3>Live Hacker News</h3>
      <p class="muted">Fetches real-time top stories over HTTPS via RequestServer and renders them natively through LibWeb.</p>
      <a href="https://news.ycombinator.com">Open news.ycombinator.com →</a>
    </div>
    <div class="card">
      <h3>Live Wikipedia</h3>
      <p class="muted">Queries live encyclopedic articles via Wikipedia REST API and lays out clean readable typography in XR.</p>
      <a href="https://en.wikipedia.org/wiki/Ladybird_(web_browser)">Read Ladybird on Wikipedia →</a>
    </div>
    <div class="card">
      <h3>Build &amp; Process Info</h3>
      <p class="muted">Inspect WebContent process IDs, LibWeb/LibJS/LibGfx versions, and WebXR runtime capabilities.</p>
      <a href="about:version">Open about:version →</a>
    </div>
  </div>
</body>
</html>`;
  }

  private renderNewTab(state: PageState): string {
    return `<!DOCTYPE html>
<html>
<head>
  <title>New Tab — Ladybird</title>
  <style>
    body { background: #0c111b; color: #eef2fa; padding: 34 44; }
    .header { text-align: center; margin-bottom: 24; }
    .sub { color: #95a8c8; text-align: center; font-size: 16; margin-bottom: 28; }
    .grid { display: flex; flex-direction: row; gap: 16; margin-bottom: 18; }
    .tile { background: #141c2d; border: 1px solid #26344f; border-radius: 14; padding: 18 20; }
    .tile-title { font-size: 19; font-weight: bold; color: #ffffff; margin-bottom: 6; }
    .tile-desc { font-size: 14; color: #90a3c4; margin-bottom: 10; }
    .tip { background: #171324; border: 1px solid #3c2b5e; border-radius: 12; padding: 16 20; margin-top: 12; color: #cbbef5; font-size: 15; }
  </style>
</head>
<body>
  <h1 class="header">Ladybird XR</h1>
  <p class="sub">Independent Spatial Web Browser  •  Type any URL, about: page, or search topic in the address bar above</p>

  <div class="grid">
    <div class="tile">
      <div class="tile-title">Ladybird Home</div>
      <p class="tile-desc">Overview, live LibJS reactivity demo, and engine highlights.</p>
      <a href="about:ladybird">about:ladybird</a>
    </div>
    <div class="tile">
      <div class="tile-title">Acid2 Test</div>
      <p class="tile-desc">Classic CSS2/HTML standards compliance smiley benchmark.</p>
      <a href="about:acid2">about:acid2</a>
    </div>
    <div class="tile">
      <div class="tile-title">WPT Dashboard</div>
      <p class="tile-desc">Live Web Platform Tests pass rates across Ladybird subsystems.</p>
      <a href="about:wpt">about:wpt</a>
    </div>
    <div class="tile">
      <div class="tile-title">Architecture</div>
      <p class="tile-desc">Multi-process IPC diagram: UI, WebContent, RequestServer.</p>
      <a href="about:architecture">about:architecture</a>
    </div>
  </div>

  <div class="grid">
    <div class="tile">
      <div class="tile-title">Hacker News (Live)</div>
      <p class="tile-desc">Real-time top tech stories fetched by RequestServer.</p>
      <a href="https://news.ycombinator.com">https://news.ycombinator.com</a>
    </div>
    <div class="tile">
      <div class="tile-title">Wikipedia (Live)</div>
      <p class="tile-desc">Read live Wikipedia summaries formatted by LibWeb.</p>
      <a href="https://en.wikipedia.org/wiki/Ladybird_(web_browser)">en.wikipedia.org/wiki/Ladybird</a>
    </div>
    <div class="tile">
      <div class="tile-title">HTML Playground</div>
      <p class="tile-desc">Switch live HTML/CSS templates and inject DOM nodes.</p>
      <a href="about:playground">about:playground</a>
    </div>
    <div class="tile">
      <div class="tile-title">MDN Web Docs</div>
      <p class="tile-desc">Quick reference for HTML5, CSS Flexbox, and WebXR APIs.</p>
      <a href="https://developer.mozilla.org">developer.mozilla.org</a>
    </div>
  </div>

  <div class="tip">
    Spatial Controls: Point and click links or buttons inside the viewport • Drag vertically on empty page areas or use the scroll wheel to scroll • Grab the outer rim of the browser frame to reposition it in 3D space • Toggle DevTools or 3D DOM Layers in the toolbar above. ${state.statusBanner ? '  |  ' + escapeHtml(state.statusBanner) : ''}
  </div>
</body>
</html>`;
  }

  private renderAcid2(state: PageState): string {
    return `<!DOCTYPE html>
<html>
<head>
  <title>Acid2 Browser Test — Ladybird</title>
  <style>
    body { background: #101521; color: #edf2fb; padding: 28 44; }
    .stage { min-height: 290; border-radius: 14; border: 2px solid #2b3854; margin-top: 12; margin-bottom: 18; }
    .row { display: flex; flex-direction: row; gap: 16; margin-top: 10; }
    .note { background: #172033; border: 1px solid #2a3a58; border-radius: 12; padding: 16 18; font-size: 15; color: #b8c7e0; }
  </style>
</head>
<body>
  <h1>Acid2 Standards Compliance Test</h1>
  <p>Acid2 was one of Ladybird's earliest major milestones — verifying CSS positioning, box-model sizing, paint ordering, and pixel-accurate rasterization in LibWeb + LibGfx.</p>

  <div class="stage" data-widget="acid2"></div>

  <div class="row">
    <button data-action="verify-acid2">${state.acidVerified ? '✓ Acid2 Verified — Re-run Check' : 'Run Pixel-Diff Verification'}</button>
    <button style="background: #243047;" data-action="nav:about:wpt">Inspect Full WPT Suite →</button>
    <button style="background: #243047;" data-action="nav:about:ladybird">Back to Ladybird Home</button>
  </div>

  <div class="note" style="margin-top: 18;">
    ${state.statusBanner ? escapeHtml(state.statusBanner) : 'Tip: Open DevTools and enable "Layout Boxes" or "3D DOM Layers" to inspect how LibWeb stacks the Acid2 document boxes.'}
  </div>
</body>
</html>`;
  }

  private renderWpt(state: PageState): string {
    return `<!DOCTYPE html>
<html>
<head>
  <title>Web Platform Tests — Ladybird</title>
  <style>
    body { background: #0d1320; color: #edf2fb; padding: 28 44; }
    .chart { min-height: 290; border-radius: 14; border: 1px solid #283652; margin-top: 14; margin-bottom: 18; }
    .row { display: flex; flex-direction: row; gap: 14; margin-bottom: 16; }
    .metric { background: #141d2f; border: 1px solid #26344f; border-radius: 12; padding: 14 18; }
    .big { font-size: 28; font-weight: bold; color: #38bdf8; }
    .lbl { font-size: 13; color: #94a8c9; }
  </style>
</head>
<body>
  <h1>Web Platform Tests (WPT) Telemetry</h1>
  <p>Ladybird tracks daily WPT conformance across its independent C++/JS engine libraries. Run a live benchmark pass below to measure subsystem scores.</p>

  <div class="row">
    <div class="metric">
      <div class="big">${(95.2 + Math.min(1.5, state.wptRunCount * 0.3)).toFixed(1)}%</div>
      <div class="lbl">Core Standards Index</div>
    </div>
    <div class="metric">
      <div class="big" style="color: #34d399;">54,820</div>
      <div class="lbl">Subtests Executed</div>
    </div>
    <div class="metric">
      <div class="big" style="color: #fbbf24;">${state.wptRunCount}</div>
      <div class="lbl">Local Session Runs</div>
    </div>
  </div>

  <div class="chart" data-widget="wpt"></div>

  <div class="row">
    <button data-action="run-wpt">Execute WPT Benchmark Pass</button>
    <button style="background: #243047;" data-action="nav:about:acid2">Open Acid2 Test</button>
    <button style="background: #243047;" data-action="nav:about:architecture">View Engine Architecture</button>
  </div>
  ${state.statusBanner ? `<pre>${escapeHtml(state.statusBanner)}</pre>` : ''}
</body>
</html>`;
  }

  private renderArchitecture(activePids: number[]): string {
    return `<!DOCTYPE html>
<html>
<head>
  <title>Architecture — Ladybird Browser</title>
  <style>
    body { background: #0c111d; color: #ebf0fa; padding: 28 44; }
    .diagram { min-height: 230; border-radius: 14; border: 1px solid #263450; margin-top: 12; margin-bottom: 20; }
    .row { display: flex; flex-direction: row; gap: 16; margin-bottom: 16; }
    .box { background: #141c2e; border: 1px solid #253450; border-radius: 12; padding: 16 18; }
    .sub { color: #9ab0d1; font-size: 14; }
  </style>
</head>
<body>
  <h1>Ladybird Multi-Process Architecture</h1>
  <p>Every browser tab runs inside an isolated WebContent context communicating over structured IPC with the UI Chrome, RequestServer, and ImageDecoder.</p>

  <div class="diagram" data-widget="arch"></div>

  <div class="row">
    <div class="box">
      <h3>LibWeb (HTML + CSS + Layout)</h3>
      <p class="sub">Tokenizes HTML5 markup, resolves selector specificity &amp; cascade, builds the Box Layout Tree, and outputs hit-testable spatial regions.</p>
    </div>
    <div class="box">
      <h3>LibJS (ECMAScript Runtime)</h3>
      <p class="sub">Executes interactive page scripts and live DevTools console queries inside a controlled DOM-bound sandbox.</p>
    </div>
    <div class="box">
      <h3>LibGfx (2D Rasterizer)</h3>
      <p class="sub">Paints display lists, typography, vector graphics, and CSS Box Model diagnostic overlays onto high-DPI GPU CanvasTextures.</p>
    </div>
  </div>

  <pre>Active WebContent PIDs: [${activePids.join(', ')}]
IPC Transport: Zero-copy Spatial Texture Surface (1280×760 sRGB)
3D Extension: XR Blocks Unified Raycast + 3D DOM Depth Layer Extrusion</pre>

  <a href="about:version">Inspect Full System Version Table →</a>
</body>
</html>`;
  }

  private renderPlayground(state: PageState): string {
    const templates = [
      {
        title: 'Template 1: Flexbox Spatial Cards',
        body: `<div class="row">
  <div class="demo-card" style="border-color: #38bdf8;">
    <h3>Column A</h3>
    <p>Computed by LibWeb Flex Row solver with automatic height equalization.</p>
  </div>
  <div class="demo-card" style="border-color: #a78bfa;">
    <h3>Column B</h3>
    <p>Try toggling "3D DOM Layers" in the toolbar to see this flexbox float in Z-depth!</p>
  </div>
  <div class="demo-card" style="border-color: #34d399;">
    <h3>Column C</h3>
    <p>Click "Inject DOM Node" below to dynamically append new elements via LibJS.</p>
  </div>
</div>`,
      },
      {
        title: 'Template 2: Editorial Typography Spec',
        body: `<blockquote>“The web should never belong to a single rendering engine. Independence ensures resilience, innovation, and open standards for everyone.”</blockquote>
<p>LibGfx renders antialiased typography with custom line-height ratios, word-boundary wrapping, and crisp sub-pixel baseline alignment for extended reading comfort in XR headsets.</p>
<pre>const engine = new LibWebEngine();
const dom = engine.parseHTML('&lt;h1&gt;Hello Ladybird XR&lt;/h1&gt;');
console.log(dom.flatNodes.length);</pre>`,
      },
      {
        title: 'Template 3: Data URI Quick Test',
        body: `<p>You can also type raw HTML directly into the Ladybird address bar using <code>data:text/html,&lt;h1&gt;Hello XR&lt;/h1&gt;</code>!</p>
<div class="row">
  <a href="data:text/html,%3Cbody%20style%3D%22background%3A%231a1026%3Bcolor%3A%23f5d0fe%3Bpadding%3A40%22%3E%3Ch1%3EHello%20from%20Data%20URI!%3C%2Fh1%3E%3Cp%3EThis%20entire%20page%20was%20parsed%20straight%20out%20of%20the%20URL%20bar%20by%20LibWeb.%3C%2Fp%3E%3Ca%20href%3D%22about%3Aplayground%22%3EReturn%20to%20Playground%3C%2Fa%3E%3C%2Fbody%3E">Launch Live Data URI Page →</a>
</div>`,
      },
    ];

    const tpl = templates[state.playgroundTemplate % templates.length];
    const injected = state.customSnippets
      .map(
        (s) =>
          `<div style="background: #132a24; border: 1px solid #34d399; border-radius: 8; padding: 10 14; margin-top: 8; color: #a7f3d0; font-size: 14;">${escapeHtml(s)}</div>`,
      )
      .join('\n');

    return `<!DOCTYPE html>
<html>
<head>
  <title>Playground — Ladybird LibWeb</title>
  <style>
    body { background: #0e1422; color: #ecf2fc; padding: 28 42; }
    .row { display: flex; flex-direction: row; gap: 14; margin-bottom: 16; }
    .demo-card { background: #162035; border: 2px solid #334668; border-radius: 12; padding: 16 18; }
    .btn-alt { background: #25334f; }
    .btn-green { background: #0f766e; }
  </style>
</head>
<body>
  <h1>LibWeb + LibJS Live Playground</h1>
  <p>Switch live HTML/CSS documents or dynamically mutate the DOM tree. Open DevTools on the right to inspect live node counts and run custom JS expressions.</p>

  <div class="row">
    <button class="${state.playgroundTemplate === 0 ? '' : 'btn-alt'}" data-action="template-0">1. Flexbox Cards</button>
    <button class="${state.playgroundTemplate === 1 ? '' : 'btn-alt'}" data-action="template-1">2. Typography Spec</button>
    <button class="${state.playgroundTemplate === 2 ? '' : 'btn-alt'}" data-action="template-2">3. Data URI Lab</button>
    <button class="btn-green" data-action="inject-node">+ Inject DOM Node</button>
    <button class="btn-alt" data-action="clear-nodes">Clear Injected</button>
  </div>

  <h2>${tpl.title}</h2>
  ${tpl.body}
  ${injected}
</body>
</html>`;
  }

  private renderVersion(activePids: number[]): string {
    return `<!DOCTYPE html>
<html>
<head>
  <title>about:version — Ladybird XR</title>
  <style>
    body { background: #0c111b; color: #e8edf7; padding: 30 44; }
    .card { background: #141c2d; border: 1px solid #263550; border-radius: 14; padding: 20 24; margin-top: 14; }
  </style>
</head>
<body>
  <h1>Ladybird XR — Version &amp; Runtime</h1>
  <div class="card">
    <pre>Browser:          Ladybird XR 1.0 (Spatial Port)
Engine Stack:     LibWeb 1.0 / LibJS 1.0 / LibGfx 1.0 / RequestServer
XR Runtime:       WebXR Device API via XR Blocks v0.24.0 + Three.js r186
Viewport Surface: 1280 × 760 High-DPI sRGB CanvasTexture
Active Tab PIDs:  ${activePids.join(', ')}
User-Agent:       Mozilla/5.0 (Android XR; LadybirdXR/1.0) LibWeb/1.0 Ladybird/1.0
Standards:        HTML5 Tokenizer, CSS Cascade &amp; Flexbox, Acid2, WPT Telemetry
Spatial Features: Movable Spatial Window, 3D DOM Depth Extrusion, Spatial DevTools</pre>
  </div>
  <p style="margin-top: 18;"><a href="about:ladybird">← Return to Ladybird Home</a></p>
</body>
</html>`;
  }

  private renderMdnReference(): string {
    return `<!DOCTYPE html>
<html>
<head>
  <title>MDN Web Docs — WebXR &amp; CSS Reference</title>
  <style>
    body { background: #10141f; color: #eef2fa; padding: 28 42; }
    .row { display: flex; flex-direction: row; gap: 16; margin-top: 14; margin-bottom: 18; }
    .doc { background: #171f31; border: 1px solid #2c3b59; border-radius: 12; padding: 16 18; }
    .muted { color: #9db0d1; font-size: 14; }
  </style>
</head>
<body>
  <h1>MDN Web Docs — Spatial Web Reference</h1>
  <p>Core standards implemented and inspected in Ladybird XR.</p>
  <div class="row">
    <div class="doc">
      <h3>CSS Flexible Box Layout</h3>
      <p class="muted">One-dimensional layout model distributing space across items with row/column axes and gap gutters.</p>
      <pre>display: flex;
flex-direction: row;
gap: 16px;</pre>
    </div>
    <div class="doc">
      <h3>WebXR Device API</h3>
      <p class="muted">Provides access to VR/AR head poses, hand tracking, depth sensing, and spatial controllers.</p>
      <pre>navigator.xr.requestSession(
  'immersive-ar'
);</pre>
    </div>
  </div>
  <a href="about:playground">Try CSS &amp; DOM live in Playground →</a>
  <a href="about:newtab">Return to New Tab →</a>
</body>
</html>`;
  }

  private async fetchWikipediaPage(url: string, slug: string): Promise<FetchPageResult> {
    const cleanTitle = decodeURIComponent(slug).replace(/_/g, ' ');
    try {
      const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`;
      const res = await fetch(endpoint, {headers: {Accept: 'application/json'}});
      if (res.ok) {
        const data = (await res.json()) as {
          title?: string;
          description?: string;
          extract?: string;
          content_urls?: {desktop?: {page?: string}};
        };
        const title = data.title || cleanTitle;
        const desc = data.description || 'Wikipedia Encyclopedia Article';
        const extract = data.extract || 'No summary text available for this topic.';
        return {
          url,
          protocol: 'https',
          secure: true,
          sourceLabel: 'Live Wikipedia HTTPS',
          html: `<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(title)} — Wikipedia</title>
  <style>
    body { background: #f8f9fa; color: #202122; padding: 30 46; font-family: serif; }
    .wiki-top { background: #ffffff; border: 1px solid #c8ccd1; border-radius: 10; padding: 14 20; margin-bottom: 18; font-family: sans; }
    .wiki-sub { color: #54595d; font-size: 15; font-family: sans; }
    .article { background: #ffffff; border: 1px solid #d5d9de; border-radius: 12; padding: 24 28; }
    .links { display: flex; flex-direction: row; gap: 14; margin-top: 18; font-family: sans; }
    a { color: #1a56db; }
  </style>
</head>
<body>
  <div class="wiki-top">
    <h3>Wikipedia — The Free Encyclopedia (Live via Ladybird RequestServer)</h3>
    <div class="wiki-sub">${escapeHtml(desc)}</div>
  </div>
  <div class="article">
    <h1 style="color: #111827;">${escapeHtml(title)}</h1>
    <p style="font-size: 19; line-height: 1.65; color: #1f2937;">${escapeHtml(extract)}</p>
    <hr />
    <p class="wiki-sub">Fetched live over HTTPS from en.wikipedia.org REST API and laid out by LibWeb.</p>
    <div class="links">
      <a href="https://en.wikipedia.org/wiki/WebXR">Read: WebXR →</a>
      <a href="https://en.wikipedia.org/wiki/SerenityOS">Read: SerenityOS →</a>
      <a href="https://en.wikipedia.org/wiki/Acid2">Read: Acid2 →</a>
      <a href="about:ladybird">Back to Ladybird →</a>
    </div>
  </div>
</body>
</html>`,
        };
      }
    } catch {
      // Fallback below
    }

    return {
      url,
      protocol: 'https',
      secure: true,
      sourceLabel: 'Wikipedia Cached',
      html: `<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(cleanTitle)} — Wikipedia</title>
  <style>
    body { background: #f8f9fa; color: #202122; padding: 30 46; font-family: serif; }
    .card { background: #ffffff; border: 1px solid #d0d7de; border-radius: 12; padding: 24 28; }
    a { color: #1a56db; }
  </style>
</head>
<body>
  <div class="card">
    <h1 style="color: #111827;">${escapeHtml(cleanTitle)}</h1>
    <p>Ladybird is an independent open-source web browser developed by the Ladybird Browser Initiative. Originally created as an HTML viewer for SerenityOS by Andreas Kling, it evolved into a standalone cross-platform browser powered by its own LibWeb, LibJS, and LibGfx engine libraries.</p>
    <p>Its architecture uses a multi-process security model separating the main browser UI from sandboxed WebContent, RequestServer, and ImageDecoder processes.</p>
    <hr />
    <a href="about:ladybird">← Return to Ladybird Home</a>
  </div>
</body>
</html>`,
    };
  }

  private async fetchHackerNews(url: string): Promise<FetchPageResult> {
    try {
      const topRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json');
      if (topRes.ok) {
        const ids = ((await topRes.json()) as number[]).slice(0, 8);
        const stories = await Promise.all(
          ids.map(async (id) => {
            const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
            return r.ok
              ? ((await r.json()) as {title?: string; score?: number; by?: string; url?: string; descendants?: number})
              : null;
          }),
        );
        const valid = stories.filter((s): s is NonNullable<typeof s> => Boolean(s?.title));
        if (valid.length > 0) {
          const itemsHtml = valid
            .map(
              (s, i) => `<div class="story">
  <h3>${i + 1}. ${escapeHtml(s.title ?? 'Untitled')}</h3>
  <p class="meta">${s.score ?? 0} points by ${escapeHtml(s.by ?? 'anon')}  •  ${s.descendants ?? 0} comments</p>
  ${s.url ? `<a href="${escapeHtml(s.url)}">${escapeHtml(s.url.slice(0, 72))}</a>` : ''}
</div>`,
            )
            .join('\n');

          return {
            url,
            protocol: 'https',
            secure: true,
            sourceLabel: 'Live HN Firebase API',
            html: `<!DOCTYPE html>
<html>
<head>
  <title>Hacker News — Ladybird XR</title>
  <style>
    body { background: #f6f6ef; color: #1a1a1a; padding: 24 40; }
    .hn-bar { background: #ff6600; color: #000000; padding: 12 18; border-radius: 8; margin-bottom: 16; font-weight: bold; font-size: 19; }
    .story { background: #ffffff; border: 1px solid #e2e0d4; border-radius: 10; padding: 12 18; margin-bottom: 10; }
    .meta { color: #666666; font-size: 13; margin-top: 2; margin-bottom: 4; }
    a { color: #c2410c; font-size: 14; }
  </style>
</head>
<body>
  <div class="hn-bar">Y  Hacker News  •  Live Feed via Ladybird RequestServer</div>
  ${itemsHtml}
  <p style="margin-top: 14;"><a href="about:newtab">← Back to Ladybird Start Page</a></p>
</body>
</html>`,
          };
        }
      }
    } catch {
      // Fallback below
    }

    return {
      url,
      protocol: 'https',
      secure: true,
      sourceLabel: 'HN Snapshot',
      html: `<!DOCTYPE html>
<html>
<head>
  <title>Hacker News — Ladybird XR</title>
  <style>
    body { background: #f6f6ef; color: #1a1a1a; padding: 24 40; }
    .hn-bar { background: #ff6600; color: #000000; padding: 12 18; border-radius: 8; margin-bottom: 16; font-weight: bold; }
    .story { background: #ffffff; border: 1px solid #e2e0d4; border-radius: 10; padding: 14 18; margin-bottom: 10; }
    a { color: #c2410c; }
  </style>
</head>
<body>
  <div class="hn-bar">Y  Hacker News — Offline Snapshot</div>
  <div class="story"><h3>1. Ladybird Browser: Building an Independent Web Engine From Scratch</h3><a href="about:ladybird">about:ladybird</a></div>
  <div class="story"><h3>2. Show XR: Spatial 3D DOM Layer Inspection in WebXR</h3><a href="about:architecture">about:architecture</a></div>
  <div class="story"><h3>3. Acid2 Standards Test Suite in LibWeb</h3><a href="about:acid2">about:acid2</a></div>
</body>
</html>`,
    };
  }

  private async fetchGenericExternal(url: string): Promise<FetchPageResult> {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        const text = await res.text();
        if (contentType.includes('text/html') || text.trim().startsWith('<')) {
          return {
            url,
            html: text,
            protocol: 'https',
            secure: url.startsWith('https://'),
            sourceLabel: 'Live HTTPS',
          };
        }
        return {
          url,
          protocol: 'https',
          secure: url.startsWith('https://'),
          sourceLabel: 'Plaintext HTTPS',
          html: `<!DOCTYPE html><html><head><title>${escapeHtml(url)}</title></head><body><h2>${escapeHtml(url)}</h2><pre>${escapeHtml(text.slice(0, 4000))}</pre></body></html>`,
        };
      }
    } catch {
      // Expected for CORS-restricted external domains in browser runtime
    }

    let hostname = url;
    try {
      hostname = new URL(url).hostname;
    } catch {
      // keep raw
    }

    return {
      url,
      protocol: 'https',
      secure: url.startsWith('https://'),
      sourceLabel: 'RequestServer Sandbox',
      html: `<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(hostname)} — RequestServer</title>
  <style>
    body { background: #101522; color: #e8edf7; padding: 34 46; }
    .panel { background: #161f33; border: 1px solid #304163; border-radius: 14; padding: 24 26; }
    .row { display: flex; flex-direction: row; gap: 14; margin-top: 18; }
    .muted { color: #9eb1d2; }
  </style>
</head>
<body>
  <div class="panel">
    <h1>Cross-Origin Policy Notice</h1>
    <p class="muted">Ladybird RequestServer attempted to fetch <code>${escapeHtml(url)}</code> directly from the WebXR sandbox, but the remote origin does not send CORS headers for embedded browser fetch.</p>
    <p class="muted">You can browse live CORS-enabled feeds (Wikipedia articles, Hacker News top stories), load custom HTML via <code>data:text/html,...</code>, or explore Ladybird's built-in engine benchmarks.</p>
    <div class="row">
      <button data-action="nav:https://en.wikipedia.org/wiki/${encodeURIComponent(hostname.replace(/^www\./, ''))}">Search Wikipedia for ${escapeHtml(hostname)}</button>
      <button style="background: #243047;" data-action="nav:about:playground">Open HTML Playground</button>
      <button style="background: #243047;" data-action="nav:about:newtab">New Tab</button>
    </div>
  </div>
</body>
</html>`,
    };
  }
}
