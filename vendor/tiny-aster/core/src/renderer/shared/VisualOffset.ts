/**
 * VisualOffset component utilities.
 * Offsets use the same world-space units as the associated Transform. A camera
 * VisualOffset is part of the camera origin and is magnified by camera zoom.
 * Scale values are dimensionless and compose multiplicatively with Juice.
 */

import { VisualOffsetComponent } from "../../ecs/CoreComponents";

export interface ComputedVisualOffset {
  voX: number;
  voY: number;
  visualScaleX: number;
  visualScaleY: number;
}

/**
 * Computes the resolved visual offset and scale from a VisualOffset component.
 * Combines base scale with juice (hit-stop/squash-stretch) scale.
 */
export function computeVisualOffset(
  visualOffset: VisualOffsetComponent | undefined
): ComputedVisualOffset {
  if (!visualOffset) {
    return { voX: 0, voY: 0, visualScaleX: 1, visualScaleY: 1 };
  }

  return {
    voX: visualOffset.offsetX ?? 0,
    voY: visualOffset.offsetY ?? 0,
    visualScaleX: (visualOffset.scaleX ?? 1) * (visualOffset.juiceScaleX ?? 1),
    visualScaleY: (visualOffset.scaleY ?? 1) * (visualOffset.juiceScaleY ?? 1),
  };
}