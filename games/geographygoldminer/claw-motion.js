(() => {
  'use strict';

  function point(pivot, angle, distance) {
    return { x: pivot.x + Math.sin(angle) * distance, y: pivot.y + Math.cos(angle) * distance };
  }

  function limit(pivot, angle, width, height, margin = 28) {
    const side = Math.sin(angle);
    const edge = side > 0 ? width - margin : margin;
    const horizontal = side === 0 ? Infinity : (edge - pivot.x) / side;
    return Math.min(horizontal, (height - pivot.y - margin) / Math.cos(angle));
  }

  function contact(pivot, direction, find, radius, from) {
    const dx = find.x - pivot.x, dy = find.y - pivot.y;
    const offset = Math.abs(dx * direction.y - dy * direction.x);
    if (offset >= radius) return Infinity;
    const center = dx * direction.x + dy * direction.y;
    const chord = Math.sqrt(radius * radius - offset * offset);
    return center + chord < from ? Infinity : Math.max(from, center - chord);
  }

  window.clawMotion = { point, limit, contact };
})();
