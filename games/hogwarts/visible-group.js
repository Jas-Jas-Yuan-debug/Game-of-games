import { THREE } from './vendor.js';

// These groups own complete views or demonstrations. The renderer already
// omits invisible branches. A visible Group refreshes its full child pose.
export class VisibleGroup extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}
