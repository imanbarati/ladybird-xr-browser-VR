# Ladybird XR — Spatial Web Browser

Experimental spatial browser demo built with XR Blocks and Three.js. `metadata.json` describes it as a "Spatial port of the Ladybird Browser with a custom LibWeb HTML/CSS layout engine, LibGfx rasterizer, LibJS sandbox, multi-tab WebContent processes, and 3D DOM inspector in XR Blocks." `src/index.ts` creates an `xb.Options` instance, enables reticles and adds `LadybirdBrowserScene` to the XR scene.

## Modules in the source tree

- `src/engine/LibWeb.ts` — HTML tokenizing, CSS rule parsing/selector matching and layout into `DOMNode` / `LayoutBox` structures.
- `src/engine/LibGfx.ts` — `LibGfxPainter`, a canvas-2D painter with a fixed 1280 x 760 viewport.
- `src/engine/LibJS.ts` — `LibJSRuntime` console with sandboxed `document`, `window`, `navigator` and `console` bindings.
- `src/engine/RequestServer.ts` — URL normalization and page sources: built-in pages, Wikipedia, Hacker News and generic external HTTPS fetches.
- `src/ui/` — `LadybirdBrowserScene.ts`, `BrowserViewport.ts`, `DevToolsCard.ts`.
- `src/scene/` — `DomLayerVisualizer.ts` (3D layered DOM boxes) and `LadybirdMascot.ts`.

## Stack

TypeScript (strict mode in `tsconfig.json`), Vite 8, Three.js ~0.186, `xrblocks` ~0.24, `@pmndrs/uikit`, Rapier3D, `lit` and `troika-three-text`. `package.json` is named `xrblocks-example`, private, version 0.0.0. No lockfile is committed in the tree.

## Build and run

```sh
npm install
npm run dev      # vite --port=3000 --host=0.0.0.0
npm run build
npm run preview
npm run lint     # tsc --noEmit
```

## Configuration and status

There is no `.env.example` and no CI workflow in the tree. Configuration lives in `metadata.json` and `tsconfig.json` (module path aliases for rapier3d and troika-three-text). Default branch: `main`. Not a fork and not archived. No tests or `LICENSE` file were present in the tree as of 2026-11-30; an MIT `LICENSE` has been added.
