import { EXERCISES } from '../../data/exercises';
import { getExerciseAnimation, sampleExercisePose } from '../exerciseAnimations';
import { buildFigure, buildMotionTrace, cameraFrame, FigurePalette, groundShadow } from '../figureGeometry';

const palette = new Proxy({}, { get: () => '#123456' }) as FigurePalette;
const keys = [...new Set(EXERCISES.map((e) => e.illustrationKey))];

describe('figureGeometry', () => {
  it.each(keys)('draws %s with finite coordinates and stable shapes all along the loop', (key) => {
    const spec = getExerciseAnimation(key);
    const idsAt = (t: number) => buildFigure(spec, sampleExercisePose(key, t), palette).map((s) => s.id);
    const first = idsAt(0);
    expect(new Set(first).size).toBe(first.length);

    for (let i = 0; i <= 40; i++) {
      const pose = sampleExercisePose(key, i / 40);
      const shapes = buildFigure(spec, pose, palette);
      expect(shapes.map((s) => s.id).sort()).toEqual([...first].sort());
      for (const shape of shapes) {
        expect(shape.d).not.toMatch(/NaN|Infinity|undefined/);
        expect(shape.d.startsWith('M')).toBe(true);
      }
      const shadow = groundShadow(pose, spec.scene.floorY ?? 108);
      expect(Number.isFinite(shadow.cx) && shadow.rx > 0).toBe(true);
      expect(shadow.opacity).toBeGreaterThanOrEqual(0);
      expect(shadow.opacity).toBeLessThanOrEqual(1);
    }
    const [x, y, w, h] = cameraFrame(spec, (t) => sampleExercisePose(key, t)).split(' ').map(Number);
    for (let i = 0; i <= 40; i++) {
      const { head, wristL, wristR, ankleL, ankleR } = sampleExercisePose(key, i / 40);
      for (const [px, py] of [head, wristL, wristR, ankleL, ankleR]) {
        expect(px > x && px < x + w && py > y && py < y + h).toBe(true);
      }
    }
    const trace = buildMotionTrace(spec, (t) => sampleExercisePose(key, t));
    if (trace) expect(trace).not.toMatch(/NaN|undefined/);
  });
});
