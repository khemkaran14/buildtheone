import { memo, useMemo } from 'react';
import { renderSceneToSvg, type Scene } from '@studio/shared';
import { cn } from '@/lib/utils';

/**
 * Renders a scene as static SVG. Safe to inject: the renderer escapes every string from the scene
 * and only emits a fixed set of SVG elements.
 */
export const ScenePreview = memo(function ScenePreview({ scene, className }: { scene: Scene; className?: string }) {
  const svg = useMemo(() => renderSceneToSvg(scene).replace(/^<svg /, '<svg preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block" '), [scene]);
  return <div className={cn('overflow-hidden', className)} style={{ aspectRatio: `${scene.width} / ${scene.height}` }} dangerouslySetInnerHTML={{ __html: svg }} />;
});
