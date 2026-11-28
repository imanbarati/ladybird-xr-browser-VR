import * as xb from 'xrblocks';

import {LadybirdBrowserScene} from './ui/LadybirdBrowserScene.ts';

document.addEventListener('DOMContentLoaded', () => {
  const options = new xb.Options();
  options.setAppTitle('Ladybird XR');
  options.setAppDescription(
    'Spatial port of the Ladybird Browser powered by LibWeb, LibGfx, LibJS, and 3D DOM inspection.',
  );
  options.enableReticles();

  xb.add(new LadybirdBrowserScene());
  void xb.init(options);
});
