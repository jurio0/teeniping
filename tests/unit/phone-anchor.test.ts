import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { phoneAnchorWorld, PHONE_ANCHOR } from '../../src/xr/phoneAnchor';

/** 카메라의 월드 자세(위치·yaw)로 world→view 행렬(=ARRuntime이 넘기는 viewInverse)을 만든다 */
function viewOf(pos: [number, number, number], yawRad = 0, pitchRad = 0): number[] {
  const cam = new THREE.Object3D();
  cam.position.set(...pos);
  cam.rotation.set(pitchRad, yawRad, 0, 'YXZ');
  cam.updateMatrixWorld(true);
  return Array.from(new THREE.Matrix4().copy(cam.matrixWorld).invert().elements);
}
const close = (a: readonly number[], b: readonly number[], d = 1e-6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, -Math.log10(d)));

describe('phoneAnchorWorld', () => {
  test('항등 뷰에서는 (0, -0.2, -0.45)', () => {
    close(phoneAnchorWorld(new THREE.Matrix4().identity().elements), [0, -0.2, -0.45]);
    expect(PHONE_ANCHOR).toEqual({ forwardM: 0.45, downM: 0.2 });
  });
  test('평행이동한 카메라: 카메라 위치에 같은 오프셋이 더해진다', () => {
    close(phoneAnchorWorld(viewOf([1, 1.5, -3])), [1, 1.3, -3.45]);
  });
  test('yaw 90°(왼쪽으로 돌아 -X를 봄): 앞 0.45m는 월드 -X 쪽, 아래 0.2m는 그대로 월드 아래', () => {
    // three 카메라는 -Z를 본다. y축으로 +90° 돌면 -Z가 -X가 된다
    close(phoneAnchorWorld(viewOf([2, 1, 5], Math.PI / 2)), [2 - 0.45, 0.8, 5]);
  });
  test('카메라가 아래를 내려다보면(pitch -30°) 폰은 카메라 앞·아래 방향으로 같이 기운다', () => {
    const pos: [number, number, number] = [0, 1.4, 0];
    const got = phoneAnchorWorld(viewOf(pos, 0, -Math.PI / 6));
    const cam = new THREE.Object3D();
    cam.position.set(...pos);
    cam.rotation.set(-Math.PI / 6, 0, 0, 'YXZ');
    cam.updateMatrixWorld(true);
    const expected = new THREE.Vector3(0, -0.2, -0.45).applyMatrix4(cam.matrixWorld);
    close(got, expected.toArray());
  });
  test('카메라 앞쪽으로 정확히 0.45m, 카메라 위쪽 방향 반대로 0.2m 떨어져 있다 (거리 불변)', () => {
    const pos: [number, number, number] = [3, 1.1, -2];
    const got = phoneAnchorWorld(viewOf(pos, 0.7, -0.3));
    expect(Math.hypot(got[0] - pos[0], got[1] - pos[1], got[2] - pos[2])).toBeCloseTo(Math.hypot(0.45, 0.2), 6);
  });
  test('스케일이 섞인(강체가 아닌) 행렬이나 망가진 입력에서도 유한한 값을 돌려준다', () => {
    const scaled = new THREE.Matrix4().makeScale(2, 2, 2).elements;
    for (const v of phoneAnchorWorld(scaled)) expect(Number.isFinite(v)).toBe(true);
    for (const v of phoneAnchorWorld(new Array(16).fill(NaN))) expect(Number.isFinite(v)).toBe(true);
    for (const v of phoneAnchorWorld([])) expect(Number.isFinite(v)).toBe(true);
  });
});
