/**
 * 버릴 시험 코드: "방 안을 걸어 다녀도 놓은 물체가 제자리에 있는가"를 폰에서 재기 위한 것.
 * 게임 코드와 무관하며, 결과를 보고 설계에 반영한 뒤 이 폴더는 지운다.
 *
 * 세 가지를 잰다.
 *  1) 기준 표식: 같은 위치를 '고정 좌표'(빨강)와 '앵커'(초록) 두 방식으로 놓는다 → 걷다 오면 둘의 어긋남(cm)
 *  2) 스캔: 보호자가 방을 훑는 동안 화면 중앙이 닿은 바닥/탁자 표면 점을 모은다 (평면 감지 가능하면 평면 수도 센다)
 *  3) 숨기기 두 방식 비교
 *     - 자동: 스캔으로 모은 점 중 서로 떨어진 5곳을 앱이 고른다
 *     - 직접: 보호자가 분홍 고리를 원하는 자리에 맞추고 '여기 숨기기'를 누른다 (5마리)
 *     숨긴 뒤에는 가까이 가면 '짠!' 하고 나타나고, 눌러서 찾는다.
 */
import * as THREE from 'three';

type V3 = [number, number, number];
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const NAMES = ['하츄핑', '차차핑', '바로핑', '라라핑', '부끄핑'];
const COLORS = [0xf58ab5, 0x8fd3b0, 0x9fd8ff, 0xdad0f6, 0xffe49a];

// 멀리서도 시야에 들어오면 보인다. 멀수록 작은 반짝이, 가까울수록 커지며 친구 모습이 된다.
const FAR_VISIBLE_M = 8; // 이보다 멀면 보이지 않는다
const FRIEND_FORM_M = 1.5; // 이 안에서는 반짝이가 아니라 친구 모습으로 보인다
const FAR_SCALE = 0.5; // 멀리서의 크기 배율 (0.09m 구의 절반)
const ARROW_EDGE_PX = 56;
const MIN_SPOT_GAP_M = 0.8; // 숨는 자리 사이 최소 거리
const SCAN_SAMPLE_GAP_M = 0.25; // 스캔 점 간격
const TOUCH_MIN_PX = 64;

const state = {
  session: null as XRSession | null,
  renderer: null as THREE.WebGLRenderer | null,
  hitSource: null as XRHitTestSource | null,
  localSpace: null as XRReferenceSpace | null,
  scanning: false,
  hiding: false, // 직접 숨기기 모드
  useAnchor: true,
  spots: [] as V3[], // 스캔으로 모은 표면 점
  hidden: [] as { id: number; pos: V3; found: boolean; mesh: THREE.Mesh; revealed: boolean }[],
  marker: null as null | { fixed: V3; fixedMesh: THREE.Mesh; anchor?: XRAnchor; anchorMesh: THREE.Mesh; anchorSupported: boolean },
  cam: [0, 0, 0] as V3,
  trackedMs: 0,
  lostCount: 0,
  lastValid: true,
  pathM: 0,
  lastCam: null as V3 | null,
  planes: 0,
  anchorFailed: '' as string,
};

const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ───────── 지원 확인 ─────────
async function checkSupport(): Promise<void> {
  const el = $('support');
  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  if (!window.isSecureContext) return void (el.textContent = '❌ HTTPS가 아니에요 (AR 불가)');
  if (!xr) return void (el.textContent = '❌ 이 브라우저는 WebXR이 없어요');
  const ok = await xr.isSessionSupported('immersive-ar').catch(() => false);
  el.textContent = ok ? '✅ AR 가능' : '❌ 이 기기는 immersive-ar를 지원하지 않아요';
  ($('start') as HTMLButtonElement).disabled = !ok;
}
void checkSupport();

// ───────── 장면 ─────────
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.06, 0.08, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xf58ab5, side: THREE.DoubleSide }),
);
reticle.visible = false;
scene.add(reticle);
const scanDots = new THREE.Group();
scene.add(scanDots);

function marker(color: number, h: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.04, h, 12), new THREE.MeshBasicMaterial({ color }));
  m.geometry.translate(0, h / 2, 0);
  m.visible = false;
  scene.add(m);
  return m;
}
function friendMesh(color: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 16), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }));
  m.geometry.translate(0, 0.09, 0);
  // 멀리서도 눈에 띄도록 같은 색의 후광을 두른다 (깊이 테스트 없이 항상 보임)
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }),
  );
  halo.geometry.translate(0, 0.09, 0);
  halo.name = 'halo';
  m.add(halo);
  m.visible = false;
  scene.add(m);
  return m;
}

// ───────── UI ─────────
function toast(text: string, ms = 1800): void {
  const t = $('toast');
  t.textContent = text;
  t.style.display = 'block';
  setTimeout(() => (t.style.display = 'none'), ms);
}

function renderSlots(): void {
  $('slots').innerHTML = state.hidden.length
    ? state.hidden.map((h) => `<span class="${h.found ? 'on' : ''}">${h.found ? NAMES[h.id]!.slice(0, 1) : '?'}</span>`).join('')
    : '';
}

// ───────── 세션 ─────────
async function start(): Promise<void> {
  const xr = (navigator as Navigator & { xr: XRSystem }).xr;
  $('startmsg').textContent = '';
  try {
    const overlay = $('overlay');
    const session = await xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test', 'dom-overlay'],
      optionalFeatures: ['anchors', 'plane-detection'],
      domOverlay: { root: overlay },
    } as XRSessionInit);
    state.session = session;

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0';
    overlay.prepend(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, xrCompatible: true } as never);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    state.renderer = renderer;
    state.localSpace = renderer.xr.getReferenceSpace() as XRReferenceSpace;
    const viewer = await session.requestReferenceSpace('viewer');
    state.hitSource = (await session.requestHitTestSource?.({ space: viewer })) ?? null;
    if (!state.hitSource) throw new Error('hit-test 소스를 얻지 못했어요');

    overlay.addEventListener('beforexrselect', (e) => e.preventDefault());
    session.addEventListener('end', () => {
      document.body.classList.remove('in-ar');
      renderer.setAnimationLoop(null);
      renderer.dispose();
      canvas.remove();
      state.session = null;
    });
    document.body.classList.add('in-ar');
    renderer.setAnimationLoop(onFrame);
  } catch (e) {
    $('startmsg').textContent = `시작 실패: ${(e as Error).message}`;
  }
}

// ───────── 프레임 ─────────
let lastT = 0;
let lastHit: V3 | null = null;
let lastHitNormalUp = false;

function onFrame(t: number, frame?: XRFrame): void {
  if (!frame || !state.localSpace || !state.renderer) return;
  const dt = lastT ? t - lastT : 0;
  lastT = t;

  const pose = frame.getViewerPose(state.localSpace);
  if (!pose) {
    if (state.lastValid) state.lostCount++;
    state.lastValid = false;
    paintTelemetry(null);
    state.renderer.render(scene, state.renderer.xr.getCamera());
    return;
  }
  state.lastValid = true;
  state.trackedMs += dt;
  const p = pose.transform.position;
  state.cam = [p.x, p.y, p.z];
  if (state.lastCam) state.pathM += dist(state.lastCam, state.cam);
  state.lastCam = state.cam;

  // 화면 중앙 hit-test
  lastHit = null;
  lastHitNormalUp = false;
  if (state.hitSource) {
    for (const r of frame.getHitTestResults(state.hitSource)) {
      const hp = r.getPose(state.localSpace);
      if (!hp) continue;
      const m = hp.transform.matrix;
      const up = m[5]!; // 로컬 +Y의 월드 Y 성분
      if (up > Math.cos((25 * Math.PI) / 180)) {
        lastHit = [m[12]!, m[13]!, m[14]!];
        lastHitNormalUp = true;
        break;
      }
    }
  }
  if (lastHit) {
    reticle.visible = true;
    reticle.position.set(...lastHit);
  } else reticle.visible = false;

  // 스캔: 바닥/탁자 표면 점을 간격을 두고 모은다
  if (state.scanning && lastHit && lastHitNormalUp) {
    const near = state.spots.some((s) => dist(s, lastHit!) < SCAN_SAMPLE_GAP_M);
    const camDist = dist(lastHit, state.cam);
    if (!near && camDist > 0.4 && camDist < 3) {
      state.spots.push(lastHit);
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe49a }));
      d.position.set(lastHit[0], lastHit[1] + 0.005, lastHit[2]);
      scanDots.add(d);
    }
  }
  // 평면 감지 (지원될 때만)
  const planes = (frame as XRFrame & { detectedPlanes?: Set<unknown> }).detectedPlanes;
  state.planes = planes ? planes.size : -1;

  updateAnchor(frame);
  updateHidden();

  // 카메라(XR) 투영을 직접 읽어 터치 판정에 쓴다
  const cam = state.renderer.xr.getCamera();
  camera.copy(cam as unknown as THREE.PerspectiveCamera);
  paintTelemetry(lastHit);
  state.renderer.render(scene, cam);
}

// ───────── 기준 표식: 고정 좌표 vs 앵커 ─────────
async function placeMarker(): Promise<void> {
  if (!lastHit) return toast('바닥을 먼저 비춰 주세요 (분홍 고리가 보이면 OK)');
  const pos = lastHit;
  if (state.marker) {
    state.marker.fixedMesh.removeFromParent();
    state.marker.anchorMesh.removeFromParent();
  }
  const fixedMesh = marker(0xff4466, 0.35); // 빨강: 고정 좌표
  const anchorMesh = marker(0x22cc66, 0.45); // 초록: 앵커
  fixedMesh.position.set(...pos);
  fixedMesh.visible = true;
  state.marker = { fixed: pos, fixedMesh, anchorMesh, anchorSupported: false };
  state.pathM = 0;
  state.anchorFailed = '';
  anchorReq = pos;
  toast('표식을 놓았어요. 방을 한 바퀴 걷고 돌아와 보세요!');
}
let anchorReq: V3 | null = null;

function updateAnchor(frame: XRFrame): void {
  const mk = state.marker;
  if (!mk || !state.localSpace) return;
  if (anchorReq) {
    const pos = anchorReq;
    anchorReq = null;
    const fn = (frame as XRFrame & { createAnchor?: (p: XRRigidTransform, s: XRSpace) => Promise<XRAnchor> }).createAnchor;
    if (!fn) {
      state.anchorFailed = '이 기기/브라우저는 앵커를 지원하지 않아요';
    } else {
      fn.call(frame, new XRRigidTransform({ x: pos[0], y: pos[1], z: pos[2] }), state.localSpace).then(
        (a) => {
          mk.anchor = a;
          mk.anchorSupported = true;
        },
        (e) => (state.anchorFailed = `앵커 생성 실패: ${(e as Error).message}`),
      );
    }
  }
  if (mk.anchor) {
    const ap = frame.getPose(mk.anchor.anchorSpace, state.localSpace);
    if (ap) {
      mk.anchorMesh.visible = state.useAnchor;
      mk.anchorMesh.position.set(ap.transform.position.x, ap.transform.position.y, ap.transform.position.z);
    }
  }
}

// ───────── 직접 숨기기 ─────────
const MAX_HIDDEN = 5;
function hideHere(): void {
  if (!state.hiding) return;
  if (!lastHit) return toast('바닥이나 탁자를 비춰서 분홍 고리가 보이게 해 주세요');
  if (state.hidden.length >= MAX_HIDDEN) return toast('5마리를 모두 숨겼어요! 숨기기 끝을 눌러 주세요');
  if (state.hidden.some((h) => dist(h.pos, lastHit!) < 0.3)) return toast('너무 가까워요. 조금 떨어진 곳에 숨겨 주세요');
  const i = state.hidden.length;
  const mesh = friendMesh(COLORS[i % COLORS.length]!);
  mesh.position.set(...lastHit);
  state.hidden.push({ id: i, pos: lastHit, found: false, mesh, revealed: false });
  renderSlots();
  toast(`${NAMES[i]} 숨김 (${state.hidden.length}/${MAX_HIDDEN})`, 1200);
  if (state.hidden.length >= MAX_HIDDEN) finishHiding();
}

function toggleHiding(): void {
  if (state.hiding) return finishHiding();
  // 새로 시작하면 이전에 숨긴 것을 지운다
  for (const h of state.hidden) h.mesh.removeFromParent();
  state.hidden = [];
  state.scanning = false;
  $('bScan').setAttribute('aria-pressed', 'false');
  $('bScan').textContent = '스캔 시작';
  state.hiding = true;
  $('bManual').setAttribute('aria-pressed', 'true');
  $('bManual').textContent = '숨기기 끝';
  $('bHideHere').style.display = 'block';
  renderSlots();
  toast('아이는 눈을 감아 주세요! 숨길 자리에 고리를 맞추고 [여기 숨기기]', 3000);
}

function finishHiding(): void {
  state.hiding = false;
  $('bManual').setAttribute('aria-pressed', 'false');
  $('bManual').textContent = '내가 숨길래';
  $('bHideHere').style.display = 'none';
  // 숨긴 친구는 찾기 시작 전까지 화면에서 모두 가린다
  for (const h of state.hidden) h.mesh.visible = false;
  toast(state.hidden.length ? `${state.hidden.length}마리가 숨었어요! 이제 찾아보세요` : '아무도 숨기지 않았어요', 2500);
}

// ───────── 자동 숨기기 / 찾기 ─────────
function autoHide(): void {
  if (state.spots.length < 5) return toast(`스캔한 자리가 ${state.spots.length}곳이라 부족해요. 더 훑어 주세요 (5곳 이상)`);
  // 서로 멀리 떨어진 5곳을 고른다 (그리디 최원점)
  const chosen: V3[] = [state.spots[Math.floor(Math.random() * state.spots.length)]!];
  while (chosen.length < 5) {
    let best: V3 | null = null;
    let bestD = -1;
    for (const s of state.spots) {
      const d = Math.min(...chosen.map((c) => dist(c, s)));
      if (d > bestD) {
        bestD = d;
        best = s;
      }
    }
    if (!best || bestD < MIN_SPOT_GAP_M * 0.5) break;
    chosen.push(best);
  }
  for (const h of state.hidden) h.mesh.removeFromParent();
  state.hidden = chosen.map((pos, i) => {
    const mesh = friendMesh(COLORS[i % COLORS.length]!);
    mesh.position.set(...pos);
    return { id: i, pos, found: false, mesh, revealed: false };
  });
  state.scanning = false;
  $('bScan').setAttribute('aria-pressed', 'false');
  $('bScan').textContent = '스캔 시작';
  renderSlots();
  toast(`${state.hidden.length}마리가 숨었어요! 찾아보세요`, 2500);
}

function updateHidden(): void {
  const hint = $('hint');
  if (state.hiding) {
    for (const h of state.hidden) {
      h.mesh.visible = true;
      h.mesh.scale.setScalar(1);
    }
    hideArrows();
    hint.style.display = 'block';
    hint.textContent = `숨기는 중 ${state.hidden.length}/${MAX_HIDDEN}`;
    return;
  }
  let remaining = 0;
  let nearest: (typeof state.hidden)[number] | null = null;
  let nearestD = Infinity;
  for (const h of state.hidden) {
    if (h.found) {
      h.mesh.visible = false;
      continue;
    }
    remaining++;
    const d = dist(h.pos, state.cam);
    if (d < nearestD) {
      nearestD = d;
      nearest = h;
    }
    const inView = isInView(h.pos) && d < FAR_VISIBLE_M;
    h.revealed = inView; // 눌러서 찾을 수 있는 상태
    h.mesh.visible = inView;
    if (inView) {
      // 멀수록 작고, 가까울수록 커진다. 1.5m 안에서는 원래 크기(친구 모습)
      const t = Math.min(1, Math.max(0, (FAR_VISIBLE_M - d) / (FAR_VISIBLE_M - FRIEND_FORM_M)));
      h.mesh.scale.setScalar(FAR_SCALE + (1 - FAR_SCALE) * t);
      const halo = h.mesh.getObjectByName('halo');
      if (halo) halo.visible = d >= FRIEND_FORM_M; // 가까우면 후광 대신 친구 모습만
      h.mesh.position.y = h.pos[1] + Math.sin(performance.now() / 250) * 0.01;
    }
  }
  if (!state.hidden.length) {
    hint.style.display = state.scanning ? 'block' : 'none';
    hint.textContent = state.scanning ? '방을 천천히 훑어 주세요' : '';
    hideArrows();
    return;
  }
  if (remaining === 0) {
    hint.style.display = 'block';
    hint.textContent = '다 찾았어요! 🎉';
    hideArrows();
    return;
  }
  // 문자 힌트 대신: 가장 가까운 친구가 시야 밖이면 가장자리 화살표로 방향을 알려 준다
  hint.style.display = 'none';
  if (nearest && !nearest.revealed) showArrow(nearest.pos, nearestD);
  else hideArrows();
}

// 화면 가장자리 화살표 (시야 밖 친구의 방향)
function arrowEl(): HTMLElement {
  let el = document.getElementById('arrow');
  if (!el) {
    el = document.createElement('div');
    el.id = 'arrow';
    el.style.cssText = 'position:absolute;z-index:3;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;background:rgba(245,138,181,.95);display:none;place-items:center;font-size:30px;color:#fff;pointer-events:none;box-shadow:0 4px 0 rgba(109,70,95,.25)';
    el.innerHTML = '<span id="arrowIcon" style="display:block">➤</span><small id="arrowDist" style="position:absolute;bottom:-18px;font-size:12px;font-weight:800;color:#49354F;background:rgba(255,255,255,.9);border-radius:8px;padding:0 6px"></small>';
    $('hud').appendChild(el);
  }
  return el;
}
function hideArrows(): void {
  arrowEl().style.display = 'none';
}
const arrowTmp = new THREE.Vector3();
function showArrow(p: V3, d: number): void {
  const el = arrowEl();
  arrowTmp.set(...p).project(camera);
  let x = arrowTmp.x;
  let y = arrowTmp.y;
  if (arrowTmp.z > 1) {
    // 카메라 뒤에 있으면 투영이 뒤집힌다 → 반대로 돌려서 "뒤쪽"을 가리키게 한다
    x = -x;
    y = -y;
  }
  const len = Math.hypot(x, y) || 1;
  // 방향만 쓰고 화면 가장자리에 붙인다
  const w = window.innerWidth;
  const h = window.innerHeight;
  const cx = w / 2;
  const cy = h / 2;
  const dx = x / len;
  const dy = -y / len;
  const scale = Math.min((cx - ARROW_EDGE_PX) / Math.abs(dx || 1e-6), (cy - ARROW_EDGE_PX - 120) / Math.abs(dy || 1e-6));
  el.style.left = `${cx + dx * scale}px`;
  el.style.top = `${cy + dy * scale}px`;
  el.style.display = 'grid';
  const icon = document.getElementById('arrowIcon')!;
  icon.style.transform = `rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}deg)`;
  document.getElementById('arrowDist')!.textContent = `${d.toFixed(1)}m`;
}

const proj = new THREE.Vector3();
function isInView(p: V3): boolean {
  proj.set(...p).project(camera);
  return proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05;
}

// 화면 터치 → 보이는 친구 선택 (64px 이상 영역으로 확장)
$('tap').addEventListener('pointerdown', (e) => {
  if (state.hiding) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  let hit: (typeof state.hidden)[number] | null = null;
  let hitD = Infinity;
  for (const f of state.hidden) {
    if (f.found || !f.revealed) continue;
    proj.set(f.pos[0], f.pos[1] + 0.09, f.pos[2]).project(camera);
    const sx = ((proj.x + 1) / 2) * w;
    const sy = ((1 - proj.y) / 2) * h;
    const d = Math.hypot(e.clientX - sx, e.clientY - sy);
    if (d <= Math.max(TOUCH_MIN_PX / 2, 40) && d < hitD) {
      hit = f;
      hitD = d;
    }
  }
  if (hit) {
    hit.found = true;
    hit.mesh.visible = false;
    renderSlots();
    toast(`${NAMES[hit.id]} 찾았다! 🎉 (${state.hidden.filter((x) => x.found).length}/${state.hidden.length})`, 2200);
  }
});

// ───────── 텔레메트리 ─────────
function paintTelemetry(hit: V3 | null): void {
  const mk = state.marker;
  let drift = '—';
  if (mk && mk.anchor && state.localSpace) {
    // 빨강(고정 좌표)과 초록(앵커)의 거리 = 걷는 동안 쌓인 어긋남
    const a = mk.anchorMesh.position;
    drift = `${(Math.hypot(a.x - mk.fixed[0], a.y - mk.fixed[1], a.z - mk.fixed[2]) * 100).toFixed(1)}cm`;
  }
  const distToMarker = mk ? `${dist(state.cam, mk.fixed).toFixed(1)}m` : '—';
  $('tele').innerHTML = [
    `추적 ${state.lastValid ? '정상' : '<b>끊김</b>'} · 끊긴 횟수 ${state.lostCount}`,
    `걸은 거리 ${state.pathM.toFixed(1)}m · 표식까지 ${distToMarker}`,
    mk ? `<b>어긋남(빨강↔초록) ${drift}</b>` : '표식 없음',
    state.anchorFailed ? `⚠ ${state.anchorFailed}` : mk && !mk.anchorSupported ? '앵커 생성 중…' : '',
    `스캔 점 ${state.spots.length}개 · 평면 ${state.planes < 0 ? '미지원' : state.planes}개`,
    hit ? '표면 인식됨' : '표면 찾는 중',
  ]
    .filter(Boolean)
    .join('<br>');
}

// ───────── 버튼 ─────────
$('start').addEventListener('click', () => void start());
$('bMarker').addEventListener('click', () => void placeMarker());
$('bScan').addEventListener('click', () => {
  state.scanning = !state.scanning;
  $('bScan').setAttribute('aria-pressed', String(state.scanning));
  $('bScan').textContent = state.scanning ? '스캔 끝' : '스캔 시작';
  if (state.scanning) toast('방을 천천히 훑어 주세요 (바닥·탁자 위주)', 2500);
});
$('bHide').addEventListener('click', () => {
  if (state.hiding) finishHiding();
  autoHide();
});
$('bManual').addEventListener('click', toggleHiding);
$('bHideHere').addEventListener('click', hideHere);
$('bAnchor').addEventListener('click', () => {
  state.useAnchor = !state.useAnchor;
  $('bAnchor').setAttribute('aria-pressed', String(state.useAnchor));
  $('bAnchor').textContent = state.useAnchor ? '앵커 사용 켜짐' : '앵커 사용 꺼짐';
  if (state.marker) state.marker.anchorMesh.visible = state.useAnchor && !!state.marker.anchor;
});
$('bEnd').addEventListener('click', () => void state.session?.end());
