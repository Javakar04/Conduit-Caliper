export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Circle {
  x: number;
  y: number;
  radius: number;
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function rectCircleIntersects(rect: Rect, circle: Circle): boolean {
  const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  return dx * dx + dy * dy <= circle.radius * circle.radius;
}

export function resolveTrenchMovement(
  currentBox: Rect,
  dx: number,
  dy: number,
  walls: readonly Rect[],
  bounds: Rect
): { dx: number; dy: number; collided: boolean } {
  let finalDx = dx;
  let finalDy = dy;
  let collided = false;

  const tryX: Rect = {
    x: currentBox.x + finalDx,
    y: currentBox.y,
    width: currentBox.width,
    height: currentBox.height,
  };

  if (tryX.x < bounds.x) {
    finalDx = bounds.x - currentBox.x;
    collided = true;
  } else if (tryX.x + tryX.width > bounds.x + bounds.width) {
    finalDx = bounds.x + bounds.width - currentBox.width - currentBox.x;
    collided = true;
  }

  for (const wall of walls) {
    const testX: Rect = {
      x: currentBox.x + finalDx,
      y: currentBox.y,
      width: currentBox.width,
      height: currentBox.height,
    };
    if (rectsIntersect(testX, wall)) {
      finalDx = 0;
      collided = true;
      break;
    }
  }

  const tryY: Rect = {
    x: currentBox.x + finalDx,
    y: currentBox.y + finalDy,
    width: currentBox.width,
    height: currentBox.height,
  };

  if (tryY.y < bounds.y) {
    finalDy = bounds.y - currentBox.y;
    collided = true;
  } else if (tryY.y + tryY.height > bounds.y + bounds.height) {
    finalDy = bounds.y + bounds.height - currentBox.height - currentBox.y;
    collided = true;
  }

  for (const wall of walls) {
    const testY: Rect = {
      x: currentBox.x + finalDx,
      y: currentBox.y + finalDy,
      width: currentBox.width,
      height: currentBox.height,
    };
    if (rectsIntersect(testY, wall)) {
      finalDy = 0;
      collided = true;
      break;
    }
  }

  return { dx: finalDx, dy: finalDy, collided };
}

export interface SeatingCheck {
  isAligned: boolean;
  centerOffsetPx: number;
}

export function checkJawConduitSeating(
  jawGapCenter: { x: number; y: number },
  conduitCenter: { x: number; y: number },
  maxOffsetPx = 36
): SeatingCheck {
  const dx = jawGapCenter.x - conduitCenter.x;
  const dy = jawGapCenter.y - conduitCenter.y;
  const dist = Math.hypot(dx, dy);
  return {
    isAligned: dist <= maxOffsetPx,
    centerOffsetPx: Math.round(dist * 10) / 10,
  };
}
