import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MATERIALS_DATABASE } from '../data/materialsDatabase';
import {
  AircraftWingSpec,
  ComponentTreeNode,
  FlightLoadParams,
  RibDesignParams,
  SkinStringerParams,
  SparDesignParams,
  SurfaceOverlayMode,
  VisualizationMode,
  WingAnalysisResult,
  WingGeometryParams,
} from '../types/engineering';
import {
  evaluateSupercriticalAirfoil,
  getWingStationFrame,
  sampleEngineeringHeatmap,
  sampleStationOverlayNormalized,
} from './wingGeometryMath';

export type CameraPreset = 'iso' | 'top' | 'front' | 'root' | 'tip';

export interface WingSceneState {
  aircraft: AircraftWingSpec;
  geometry: WingGeometryParams;
  spar: SparDesignParams;
  rib: RibDesignParams;
  skinStringer: SkinStringerParams;
  loads: FlightLoadParams;
  analysis: WingAnalysisResult;
  vizMode: VisualizationMode;
  overlayMode: SurfaceOverlayMode;
  explodedAmount: number; // 0 to 1
  deformationScale: number; // 0 to 10
  showUndeformedGhost: boolean;
  showLiftVectors: boolean;
  showAnnotations: boolean;
  selectedStationEta: number; // 0 to 1
  selectedComponentId: string | null;
  highlightedRibIndex: number | null;
  componentTree: ComponentTreeNode[];
  cameraMode: 'perspective' | 'orthographic';
}

export interface WingSceneCallbacks {
  onSelectComponent: (componentId: string | null, ribIndex: number | null) => void;
  onSelectSpanEta: (eta: number) => void;
}

const _tmpColor = new THREE.Color();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpTargetPos = new THREE.Vector3();
const _tmpTargetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates procedural aluminum/composite brushed bump texture with zero external files.
 */
function createMetallicMicroTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle spanwise panel lines & brushed grain
  ctx.strokeStyle = 'rgba(105,105,105,0.45)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(155,155,155,0.25)';
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let i = 0; i < 600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, 18, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

export class WingSceneManager {
  private container: HTMLElement;
  private callbacks: WingSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private perspCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  // Groups
  private rootGroup = new THREE.Group();
  private wingGroup = new THREE.Group();
  private overlaysGroup = new THREE.Group();
  private stationMarkerGroup = new THREE.Group();
  private annotationsGroup = new THREE.Group();
  private componentGroups = new Map<string, THREE.Group>();
  private interactableMeshes: THREE.Object3D[] = [];
  private ribMeshes: THREE.Mesh[] = [];

  // Shared procedural texture & materials
  private bumpTex: THREE.CanvasTexture;
  private sharedMaterials: THREE.Material[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];

  // Render loop & damping state
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private lastState: WingSceneState | null = null;
  private currentExplode = 0;
  private targetExplode = 0;
  private cameraAnimating = false;
  private desiredCamPos = new THREE.Vector3();
  private desiredCamTarget = new THREE.Vector3();
  private resizeObserver: ResizeObserver;
  private lastWidth = 0;
  private lastHeight = 0;

  constructor(container: HTMLElement, callbacks: WingSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(300, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.lastWidth = width;
    this.lastHeight = height;
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c121e');
    this.scene.fog = new THREE.Fog('#0c121e', 75, 220);

    // Mandatory studio environment map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Cameras
    const aspect = width / height;
    this.perspCamera = new THREE.PerspectiveCamera(42, aspect, 0.1, 400);
    this.perspCamera.position.set(16, 10, 22);

    const frustum = 18;
    this.orthoCamera = new THREE.OrthographicCamera(
      (-frustum * aspect) / 2,
      (frustum * aspect) / 2,
      frustum / 2,
      -frustum / 2,
      0.1,
      400
    );
    this.orthoCamera.position.copy(this.perspCamera.position);
    this.activeCamera = this.perspCamera;

    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 140;
    this.controls.target.set(8.5, 0.8, 2.5);
    this.controls.update();

    this.controls.addEventListener('change', () => this.requestRender());
    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });

    // Studio 3-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.85);
    keyLight.position.set(22, 34, 24);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 110;
    const d = 32;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    rimLight.position.set(-20, 12, -26);
    this.scene.add(rimLight);

    // Grounded engineering floor reference grid
    const grid = new THREE.GridHelper(120, 48, 0x26354d, 0x162032);
    grid.position.set(14, -5.5, 3);
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.55;
    this.scene.add(grid);

    // Subtle ground contact disc beneath wing root
    const shadowGeo = new THREE.CircleGeometry(18, 48);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x05080f,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(10, -5.48, 2.5);
    this.scene.add(shadowDisc);

    this.bumpTex = createMetallicMicroTexture();
    this.bumpTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.rootGroup.add(this.wingGroup);
    this.rootGroup.add(this.overlaysGroup);
    this.rootGroup.add(this.stationMarkerGroup);
    this.rootGroup.add(this.annotationsGroup);
    this.scene.add(this.rootGroup);

    // Raycast click handler
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.activeCamera);
    }
  }

  private pointerDownPos = new THREE.Vector2();

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 5) return; // Ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.activeCamera);
    const hits = this.raycaster.intersectObjects(this.interactableMeshes, false);
    if (hits.length > 0) {
      const hit = hits[0];
      const compId = hit.object.userData.componentId ?? null;
      const ribIdx = hit.object.userData.ribIndex ?? null;
      this.callbacks.onSelectComponent(compId, ribIdx);
      if (this.lastState) {
        const semiSpan = this.lastState.geometry.wingspanM / 2;
        const eta = Math.max(0, Math.min(1, hit.point.x / Math.max(1e-6, semiSpan)));
        this.callbacks.onSelectSpanEta(eta);
      }
    } else {
      this.callbacks.onSelectComponent(null, null);
    }
  };

  public handleResize() {
    if (this.disposed) return;
    const width = Math.max(200, this.container.clientWidth);
    const height = Math.max(200, this.container.clientHeight);
    if (width === this.lastWidth && height === this.lastHeight) return;
    this.lastWidth = width;
    this.lastHeight = height;
    const aspect = width / height;

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    const frustum = this.lastState ? this.lastState.geometry.wingspanM * 0.55 : 18;
    this.orthoCamera.left = (-frustum * aspect) / 2;
    this.orthoCamera.right = (frustum * aspect) / 2;
    this.orthoCamera.top = frustum / 2;
    this.orthoCamera.bottom = -frustum / 2;
    this.orthoCamera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.requestRender();
  }

  public setCameraPreset(preset: CameraPreset) {
    if (!this.lastState) return;
    const semiSpan = this.lastState.geometry.wingspanM / 2;
    const midX = semiSpan * 0.48;
    const midZ = this.lastState.geometry.rootChordM * 0.45 + Math.tan(THREE.MathUtils.degToRad(this.lastState.geometry.sweepDeg)) * midX * 0.5;

    switch (preset) {
      case 'iso':
        this.desiredCamPos.set(semiSpan * 0.92, semiSpan * 0.48, semiSpan * 1.15);
        this.desiredCamTarget.set(midX, 0.7, midZ);
        break;
      case 'top':
        this.desiredCamPos.set(midX, semiSpan * 1.55, midZ + 0.01);
        this.desiredCamTarget.set(midX, 0, midZ);
        break;
      case 'front':
        this.desiredCamPos.set(midX, 1.5, -semiSpan * 1.35);
        this.desiredCamTarget.set(midX, 0.8, midZ);
        break;
      case 'root':
        this.desiredCamPos.set(-semiSpan * 0.32, 2.2, -semiSpan * 0.28);
        this.desiredCamTarget.set(semiSpan * 0.16, 0.3, this.lastState.geometry.rootChordM * 0.45);
        break;
      case 'tip':
        this.desiredCamPos.set(semiSpan * 1.25, 3.6, midZ + semiSpan * 0.45);
        this.desiredCamTarget.set(semiSpan * 0.85, 1.5, midZ + 2.5);
        break;
    }

    if (this.isSoftwareGl) {
      this.activeCamera.position.copy(this.desiredCamPos);
      this.controls.target.copy(this.desiredCamTarget);
      this.controls.update();
      this.requestRender();
    } else {
      this.cameraAnimating = true;
      this.requestRender();
    }
  }

  public captureSnapshotDataUrl(): string {
    this.renderer.render(this.scene, this.activeCamera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private clearGroupResources() {
    for (const g of this.disposableGeometries) g.dispose();
    for (const m of this.sharedMaterials) m.dispose();
    this.disposableGeometries = [];
    this.sharedMaterials = [];
    this.interactableMeshes = [];
    this.ribMeshes = [];
    this.componentGroups.clear();

    while (this.wingGroup.children.length > 0) this.wingGroup.remove(this.wingGroup.children[0]);
    while (this.overlaysGroup.children.length > 0) this.overlaysGroup.remove(this.overlaysGroup.children[0]);
    while (this.stationMarkerGroup.children.length > 0)
      this.stationMarkerGroup.remove(this.stationMarkerGroup.children[0]);
    while (this.annotationsGroup.children.length > 0)
      this.annotationsGroup.remove(this.annotationsGroup.children[0]);
  }

  private getComponentGroup(id: string): THREE.Group {
    let g = this.componentGroups.get(id);
    if (!g) {
      g = new THREE.Group();
      g.name = id;
      this.componentGroups.set(id, g);
      this.wingGroup.add(g);
    }
    return g;
  }

  private sampleDeflectionAtEta(eta: number, state: WingSceneState): number {
    const sts = state.analysis.stations;
    if (sts.length === 0) return 0;
    const fIdx = Math.max(0, Math.min(sts.length - 1, eta * (sts.length - 1)));
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(sts.length - 1, i0 + 1);
    const frac = fIdx - i0;
    const raw = sts[i0].deflectionM + (sts[i1].deflectionM - sts[i0].deflectionM) * frac;
    return raw * state.deformationScale;
  }

  /**
   * Rebuilds the complete 3D wing assembly & engineering overlays for the current state.
   */
  public updateState(state: WingSceneState, resetCamera = false) {
    const prevCameraMode = this.lastState?.cameraMode;
    this.lastState = state;
    this.targetExplode = state.explodedAmount;

    if (prevCameraMode !== state.cameraMode) {
      const prevPos = this.activeCamera.position.clone();
      const prevTarget = this.controls.target.clone();
      this.activeCamera =
        state.cameraMode === 'orthographic' ? this.orthoCamera : this.perspCamera;
      this.activeCamera.position.copy(prevPos);
      this.controls.object = this.activeCamera;
      this.controls.target.copy(prevTarget);
      this.handleResize();
    }

    this.clearGroupResources();
    this.buildWingGeometry(state);
    this.applyVisibilityAndTransparency(state);
    this.applyExplodedOffsets(this.isSoftwareGl ? state.explodedAmount : this.currentExplode);
    this.buildStationMarker(state);

    if (resetCamera) {
      const semiSpan = state.geometry.wingspanM / 2;
      const midX = semiSpan * 0.45;
      const midZ = state.geometry.rootChordM * 0.45 + Math.tan(THREE.MathUtils.degToRad(state.geometry.sweepDeg)) * midX * 0.5;
      this.activeCamera.position.set(semiSpan * 0.92, semiSpan * 0.48, semiSpan * 1.15);
      this.controls.target.set(midX, 0.7, midZ);
      this.controls.update();
    }

    this.requestRender();
  }

  /**
   * Fast update for station marker without full geometry rebuild.
   */
  public updateStationMarkerOnly(state: WingSceneState) {
    this.lastState = state;
    while (this.stationMarkerGroup.children.length > 0) {
      this.stationMarkerGroup.remove(this.stationMarkerGroup.children[0]);
    }
    this.buildStationMarker(state);
    this.requestRender();
  }

  private buildWingGeometry(state: WingSceneState) {
    const { aircraft, geometry, spar, rib, skinStringer, loads, analysis } = state;
    const semiSpan = geometry.wingspanM / 2;
    const spanSegs = 40;
    const chordSegs = 28;
    const isWireframe = state.vizMode === 'wireframe';

    const maxVM = Math.max(10, analysis.maxVonMisesMPa);
    const maxShear = Math.max(5, analysis.maxShearStressMPa);
    const maxLift = Math.max(
      100,
      ...analysis.stations.map((s) => Math.abs(s.liftIntensityNpm))
    );

    const useHeatmap = state.overlayMode !== 'material' && !isWireframe;

    const upMatSpec = MATERIALS_DATABASE[skinStringer.upperSkinMaterialId];
    const loMatSpec = MATERIALS_DATABASE[skinStringer.lowerSkinMaterialId];
    const sparMatSpec = MATERIALS_DATABASE[spar.materialId];
    const ribMatSpec = MATERIALS_DATABASE[rib.materialId];
    const strMatSpec = MATERIALS_DATABASE[skinStringer.stringerMaterialId];

    // Helper to build a lofted airfoil surface patch between chord fractions [xc0, xc1]
    const buildAirfoilPatch = (
      side: 'upper' | 'lower' | 'both',
      xc0: number,
      xc1: number,
      yStartFrac: number,
      yEndFrac: number,
      baseColor: number,
      roughness: number,
      metalness: number,
      componentId: string,
      applyHeat: boolean
    ) => {
      const nSpan = Math.max(6, Math.round(spanSegs * (yEndFrac - yStartFrac)));
      const nChord = Math.max(6, Math.round(chordSegs * (xc1 - xc0)));
      const positions: number[] = [];
      const colors: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      const buildShell = (isUpper: boolean, baseVertOffset: number) => {
        for (let i = 0; i <= nSpan; i++) {
          const vFrac = i / nSpan;
          const eta = yStartFrac + (yEndFrac - yStartFrac) * vFrac;
          const yM = eta * semiSpan;
          const defl = this.sampleDeflectionAtEta(eta, state);
          const frame = getWingStationFrame(yM, semiSpan, geometry, defl);
          const tc = frame.thicknessM / Math.max(0.1, frame.chordM);

          const heatVal = applyHeat
            ? sampleStationOverlayNormalized(eta, analysis.stations, state.overlayMode, maxVM, maxShear, maxLift)
            : 0;
          if (applyHeat) {
            sampleEngineeringHeatmap(heatVal, _tmpColor);
          } else {
            _tmpColor.setHex(baseColor);
          }

          for (let j = 0; j <= nChord; j++) {
            const uFrac = j / nChord;
            const xc = xc0 + (xc1 - xc0) * uFrac;
            const af = evaluateSupercriticalAirfoil(xc, tc);
            const yLocal = (isUpper ? af.yUpper : af.yLower) * frame.chordM;
            const zLocal = (xc - 0.25) * frame.chordM;

            // Apply aerodynamic washout twist about quarter-chord
            const cosT = Math.cos(frame.twistRad);
            const sinT = Math.sin(frame.twistRad);
            const zRot = zLocal * cosT - yLocal * sinT;
            const yRot = zLocal * sinT + yLocal * cosT;

            positions.push(
              frame.xSpan,
              frame.yVertical + yRot,
              frame.zLeadingEdge + 0.25 * frame.chordM + zRot
            );
            uvs.push(eta, xc);
            colors.push(_tmpColor.r, _tmpColor.g, _tmpColor.b);
          }
        }

        const stride = nChord + 1;
        for (let i = 0; i < nSpan; i++) {
          for (let j = 0; j < nChord; j++) {
            const a = baseVertOffset + i * stride + j;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            if (isUpper) {
              indices.push(a, b, d, a, d, c);
            } else {
              indices.push(a, d, b, a, c, d);
            }
          }
        }
      };

      if (side === 'upper' || side === 'both') {
        buildShell(true, 0);
      }
      if (side === 'lower' || side === 'both') {
        buildShell(false, positions.length / 3);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      this.disposableGeometries.push(geo);

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness,
        metalness,
        bumpMap: this.bumpTex,
        bumpScale: 0.008,
        side: THREE.DoubleSide,
        wireframe: isWireframe,
      });
      this.sharedMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      mesh.userData.componentId = componentId;
      this.interactableMeshes.push(mesh);
      this.getComponentGroup(componentId).add(mesh);
    };

    const xcFront = Math.min(spar.frontSparChordFrac, spar.rearSparChordFrac);
    const xcRear = Math.max(spar.frontSparChordFrac, spar.rearSparChordFrac);

    // 1. Upper & Lower Skins (wing box panels + trailing/leading blends)
    buildAirfoilPatch(
      'upper',
      xcFront,
      xcRear,
      0,
      1,
      useHeatmap ? 0xffffff : parseInt(upMatSpec.colorHex.replace('#', ''), 16) || 0xdbe3ee,
      upMatSpec.constitutiveModel === 'orthotropic' ? 0.35 : 0.42,
      upMatSpec.constitutiveModel === 'orthotropic' ? 0.25 : 0.72,
      'upper-skin',
      useHeatmap
    );

    buildAirfoilPatch(
      'lower',
      xcFront,
      xcRear,
      0,
      1,
      useHeatmap ? 0xffffff : parseInt(loMatSpec.colorHex.replace('#', ''), 16) || 0xb6c4d6,
      loMatSpec.constitutiveModel === 'orthotropic' ? 0.38 : 0.46,
      loMatSpec.constitutiveModel === 'orthotropic' ? 0.25 : 0.7,
      'lower-skin',
      useHeatmap
    );

    // 2. Leading Edge D-Nose & Slats
    buildAirfoilPatch('both', 0.0, xcFront, 0, 1, 0xcbd5e1, 0.32, 0.78, 'leading-edge', false);

    // 3. Trailing Edge, Flaps & Ailerons (inboard flaps 0.12-0.66, outboard ailerons 0.68-0.97)
    buildAirfoilPatch('both', xcRear, 1.0, 0, 0.67, 0x94a3b8, 0.52, 0.55, 'trailing-edge', false);
    buildAirfoilPatch('both', xcRear, 1.0, 0.67, 1.0, 0x64748b, 0.48, 0.6, 'trailing-edge', false);

    // 4. Wingtip Device (Winglet / Raked / Sharklet / Fence / Scimitar)
    {
      const tipDefl = this.sampleDeflectionAtEta(1.0, state);
      const tipFrame = getWingStationFrame(semiSpan, semiSpan, geometry, tipDefl);
      const wingletGroup = this.getComponentGroup('winglet');
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        roughness: 0.28,
        metalness: 0.45,
        wireframe: isWireframe,
      });
      this.sharedMaterials.push(tipMat);

      const wingletHeight = Math.max(0.9, geometry.tipChordM * 1.45);
      const shape = new THREE.Shape();
      if (aircraft.wingtipType === 'raked-wingtip') {
        shape.moveTo(0, 0);
        shape.lineTo(geometry.tipChordM, 0);
        shape.lineTo(geometry.tipChordM * 1.65, wingletHeight * 0.45);
        shape.lineTo(geometry.tipChordM * 1.15, wingletHeight * 0.48);
        shape.closePath();
      } else {
        shape.moveTo(0, 0);
        shape.lineTo(geometry.tipChordM * 0.92, 0);
        shape.lineTo(geometry.tipChordM * 1.18, wingletHeight);
        shape.lineTo(geometry.tipChordM * 0.58, wingletHeight);
        shape.closePath();
      }
      const wGeo = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.05, geometry.tipChordM * 0.06),
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      this.disposableGeometries.push(wGeo);

      const wMesh = new THREE.Mesh(wGeo, tipMat);
      wMesh.rotation.y = -Math.PI / 2;
      if (aircraft.wingtipType === 'raked-wingtip') {
        wMesh.rotation.z = THREE.MathUtils.degToRad(-68);
      } else {
        wMesh.rotation.z = THREE.MathUtils.degToRad(-14);
      }
      wMesh.position.set(tipFrame.xSpan, tipFrame.yVertical, tipFrame.zLeadingEdge);
      wMesh.userData.componentId = 'winglet';
      this.interactableMeshes.push(wMesh);
      wingletGroup.add(wMesh);

      if (aircraft.wingtipType === 'wingtip-fence' || aircraft.wingtipType === 'split-scimitar') {
        const lowerStrake = wMesh.clone();
        lowerStrake.scale.set(0.65, -0.45, 0.8);
        wingletGroup.add(lowerStrake);
      }
    }

    // 5. Main & Intermediate Spars (Web + Upper/Lower Caps)
    const buildSparMesh = (chordFrac: number, componentId: string, spanMaxFrac: number, colorHex: number) => {
      const sparGroup = this.getComponentGroup(componentId);
      const nS = Math.round(spanSegs * spanMaxFrac);
      const sparColor = parseInt(sparMatSpec.colorHex.replace('#', ''), 16) || colorHex;
      const sparMat = new THREE.MeshStandardMaterial({
        color: useHeatmap ? 0xffffff : sparColor,
        vertexColors: useHeatmap,
        roughness: 0.35,
        metalness: 0.78,
        wireframe: isWireframe,
        side: THREE.DoubleSide,
      });
      this.sharedMaterials.push(sparMat);

      const buildWebOrCap = (mode: 'web' | 'top-cap' | 'bot-cap') => {
        const positions: number[] = [];
        const colors: number[] = [];
        const indices: number[] = [];

        for (let i = 0; i <= nS; i++) {
          const eta = (i / nS) * spanMaxFrac;
          const yM = eta * semiSpan;
          const defl = this.sampleDeflectionAtEta(eta, state);
          const frame = getWingStationFrame(yM, semiSpan, geometry, defl);
          const tc = frame.thicknessM / Math.max(0.1, frame.chordM);
          const af = evaluateSupercriticalAirfoil(chordFrac, tc);

          const hBox = (af.yUpper - af.yLower) * frame.chordM * spar.webHeightScale;
          const yMid = 0.5 * (af.yUpper + af.yLower) * frame.chordM;
          const zCenter = frame.zLeadingEdge + chordFrac * frame.chordM;

          const heatVal = sampleStationOverlayNormalized(
            eta,
            analysis.stations,
            state.overlayMode,
            maxVM,
            maxShear,
            maxLift
          );
          if (useHeatmap) sampleEngineeringHeatmap(heatVal, _tmpColor);
          else _tmpColor.setHex(colorHex);

          const capW =
            mode === 'top-cap'
              ? Math.max(0.08, (spar.upperCapWidthMm / 1000) * 1.4)
              : Math.max(0.08, (spar.lowerCapWidthMm / 1000) * 1.4);

          if (mode === 'web') {
            positions.push(frame.xSpan, frame.yVertical + yMid - hBox / 2, zCenter);
            positions.push(frame.xSpan, frame.yVertical + yMid + hBox / 2, zCenter);
          } else if (mode === 'top-cap') {
            const yTop = frame.yVertical + yMid + hBox / 2;
            positions.push(frame.xSpan, yTop, zCenter - capW / 2);
            positions.push(frame.xSpan, yTop, zCenter + capW / 2);
          } else {
            const yBot = frame.yVertical + yMid - hBox / 2;
            positions.push(frame.xSpan, yBot, zCenter - capW / 2);
            positions.push(frame.xSpan, yBot, zCenter + capW / 2);
          }
          colors.push(_tmpColor.r, _tmpColor.g, _tmpColor.b, _tmpColor.r, _tmpColor.g, _tmpColor.b);
        }

        for (let i = 0; i < nS; i++) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, b, d, a, d, c);
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        this.disposableGeometries.push(geo);

        const mesh = new THREE.Mesh(geo, sparMat);
        mesh.userData.componentId = componentId;
        this.interactableMeshes.push(mesh);
        sparGroup.add(mesh);
      };

      buildWebOrCap('web');
      buildWebOrCap('top-cap');
      buildWebOrCap('bot-cap');
    };

    buildSparMesh(xcFront, 'front-spar', 0.99, 0xf59e0b);
    buildSparMesh(xcRear, 'rear-spar', 0.99, 0xf59e0b);
    if (spar.sparCount === 3) {
      buildSparMesh(spar.intermediateSparChordFrac, 'mid-spar', 0.66, 0x38bdf8);
    }

    // 6. Wing Ribs (individual airfoil-profile structural ribs with lightening holes)
    {
      const ribGroup = this.getComponentGroup('ribs');
      const ribColor = parseInt(ribMatSpec.colorHex.replace('#', ''), 16) || 0x38bdf8;
      const ribBaseMat = new THREE.MeshStandardMaterial({
        color: ribColor,
        roughness: 0.45,
        metalness: 0.65,
        wireframe: isWireframe,
      });
      const ribHighlightMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0x713f12,
        roughness: 0.3,
        metalness: 0.5,
      });
      this.sharedMaterials.push(ribBaseMat, ribHighlightMat);

      const nR = Math.max(4, rib.ribCount);
      for (let r = 0; r < nR; r++) {
        const eta = r / Math.max(1, nR - 1);
        const yM = eta * semiSpan;
        const defl = this.sampleDeflectionAtEta(eta, state);
        const frame = getWingStationFrame(yM, semiSpan, geometry, defl);
        const tc = frame.thicknessM / Math.max(0.1, frame.chordM);

        // Airfoil contour between xcFront and xcRear
        const ribShape = new THREE.Shape();
        const steps = 10;
        for (let k = 0; k <= steps; k++) {
          const xc = xcFront + (xcRear - xcFront) * (k / steps);
          const af = evaluateSupercriticalAirfoil(xc, tc);
          const z = (xc - xcFront) * frame.chordM;
          const y = af.yUpper * frame.chordM * rib.ribHeightScale;
          if (k === 0) ribShape.moveTo(z, y);
          else ribShape.lineTo(z, y);
        }
        for (let k = steps; k >= 0; k--) {
          const xc = xcFront + (xcRear - xcFront) * (k / steps);
          const af = evaluateSupercriticalAirfoil(xc, tc);
          const z = (xc - xcFront) * frame.chordM;
          const y = af.yLower * frame.chordM * rib.ribHeightScale;
          ribShape.lineTo(z, y);
        }
        ribShape.closePath();

        // Lightening holes for truss rib profile
        if (rib.ribProfile === 'lightened-truss') {
          const boxLen = (xcRear - xcFront) * frame.chordM;
          const holeR = Math.min(frame.thicknessM * 0.24, boxLen * 0.08);
          if (holeR > 0.025) {
            for (const hFrac of [0.28, 0.52, 0.76]) {
              const hole = new THREE.Path();
              hole.absarc(boxLen * hFrac, 0, holeR, 0, Math.PI * 2, true);
              ribShape.holes.push(hole);
            }
          }
        }

        const ribDepth = Math.max(0.018, (rib.ribThicknessMm / 1000) * 3.5);
        const ribGeo = new THREE.ExtrudeGeometry(ribShape, {
          depth: ribDepth,
          bevelEnabled: false,
        });
        this.disposableGeometries.push(ribGeo);

        const isHighlighted = state.highlightedRibIndex === r + 1;
        const ribMesh = new THREE.Mesh(ribGeo, isHighlighted ? ribHighlightMat : ribBaseMat);
        ribMesh.rotation.y = -Math.PI / 2;
        ribMesh.position.set(
          frame.xSpan + ribDepth / 2,
          frame.yVertical,
          frame.zLeadingEdge + xcFront * frame.chordM
        );
        ribMesh.userData.componentId = 'ribs';
        ribMesh.userData.ribIndex = r + 1;
        this.interactableMeshes.push(ribMesh);
        this.ribMeshes.push(ribMesh);
        ribGroup.add(ribMesh);
      }
    }

    // 7. Spanwise Stringers (upper & lower stiffeners inside wing box)
    {
      const strGroup = this.getComponentGroup('stringers');
      const strColor = parseInt(strMatSpec.colorHex.replace('#', ''), 16) || 0x94a3b8;
      const strMat = new THREE.MeshStandardMaterial({
        color: strColor,
        roughness: 0.35,
        metalness: 0.8,
        wireframe: isWireframe,
      });
      this.sharedMaterials.push(strMat);

      const nPerSurface = Math.max(2, Math.floor(skinStringer.stringerCount / 2));
      for (const isTop of [true, false]) {
        for (let s = 1; s <= nPerSurface; s++) {
          const xc = xcFront + ((xcRear - xcFront) * s) / (nPerSurface + 1);
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 18; i++) {
            const eta = (i / 18) * 0.96;
            const yM = eta * semiSpan;
            const defl = this.sampleDeflectionAtEta(eta, state);
            const frame = getWingStationFrame(yM, semiSpan, geometry, defl);
            const tc = frame.thicknessM / Math.max(0.1, frame.chordM);
            const af = evaluateSupercriticalAirfoil(xc, tc);
            const yOffset = (isTop ? af.yUpper * 0.9 : af.yLower * 0.9) * frame.chordM;
            pts.push(
              new THREE.Vector3(
                frame.xSpan,
                frame.yVertical + yOffset,
                frame.zLeadingEdge + xc * frame.chordM
              )
            );
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.022, 5, false);
          this.disposableGeometries.push(tubeGeo);
          const strMesh = new THREE.Mesh(tubeGeo, strMat);
          strMesh.userData.componentId = 'stringers';
          this.interactableMeshes.push(strMesh);
          strGroup.add(strMesh);
        }
      }
    }

    // 8. Fuselage-Side Wing-to-Body Attachment & Fairing Stub
    {
      const fuseGroup = this.getComponentGroup('fuselage-root');
      const fR = geometry.fuselageHalfWidthM;
      const fuseGeo = new THREE.CylinderGeometry(
        fR,
        fR,
        geometry.rootChordM * 1.9,
        28,
        1,
        false,
        0,
        Math.PI
      );
      this.disposableGeometries.push(fuseGeo);
      const fuseMat = new THREE.MeshPhysicalMaterial({
        color: 0x64748b,
        roughness: 0.45,
        metalness: 0.3,
        transparent: true,
        opacity: state.vizMode === 'transparent-fuselage' ? 0.25 : 0.65,
        depthWrite: false,
        wireframe: isWireframe,
      });
      this.sharedMaterials.push(fuseMat);
      const fuseMesh = new THREE.Mesh(fuseGeo, fuseMat);
      fuseMesh.rotation.x = Math.PI / 2;
      fuseMesh.position.set(0, 0.35, geometry.rootChordM * 0.45);
      fuseMesh.userData.componentId = 'fuselage-root';
      fuseGroup.add(fuseMesh);

      // Titanium root attachment lugs
      const lugMat = new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        roughness: 0.3,
        metalness: 0.85,
      });
      this.sharedMaterials.push(lugMat);
      for (const xc of [xcFront, xcRear]) {
        const lugGeo = new THREE.BoxGeometry(0.45, geometry.rootChordM * geometry.thicknessToChordRoot * 0.72, 0.35);
        this.disposableGeometries.push(lugGeo);
        const lug = new THREE.Mesh(lugGeo, lugMat);
        lug.position.set(0.1, 0, xc * geometry.rootChordM);
        lug.userData.componentId = 'fuselage-root';
        fuseGroup.add(lug);
      }
    }

    // 9. Integral Fuel Tank Bay
    {
      const fuelGroup = this.getComponentGroup('fuel-tank');
      const eta0 = Math.max(0.05, Math.min(0.85, loads.fuelTankStartFrac));
      const eta1 = Math.max(eta0 + 0.08, Math.min(0.95, loads.fuelTankEndFrac));
      const fMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        roughness: 0.25,
        metalness: 0.1,
        transparent: true,
        opacity: 0.32 * Math.max(0.25, loads.fuelLoadFraction),
        depthWrite: false,
      });
      this.sharedMaterials.push(fMat);

      const nSeg = 10;
      const positions: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= nSeg; i++) {
        const eta = eta0 + (eta1 - eta0) * (i / nSeg);
        const yM = eta * semiSpan;
        const defl = this.sampleDeflectionAtEta(eta, state);
        const frame = getWingStationFrame(yM, semiSpan, geometry, defl);
        const hBox = frame.thicknessM * 0.58 * Math.max(0.2, loads.fuelLoadFraction);
        const zF = frame.zLeadingEdge + (xcFront + 0.03) * frame.chordM;
        const zR = frame.zLeadingEdge + (xcRear - 0.03) * frame.chordM;
        positions.push(
          frame.xSpan, frame.yVertical - hBox * 0.45, zF,
          frame.xSpan, frame.yVertical + hBox * 0.55, zF,
          frame.xSpan, frame.yVertical + hBox * 0.55, zR,
          frame.xSpan, frame.yVertical - hBox * 0.45, zR
        );
      }
      for (let i = 0; i < nSeg; i++) {
        const b = i * 4;
        const n = (i + 1) * 4;
        for (let k = 0; k < 4; k++) {
          const k2 = (k + 1) % 4;
          indices.push(b + k, b + k2, n + k2, b + k, n + k2, n + k);
        }
      }
      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      fGeo.setIndex(indices);
      fGeo.computeVertexNormals();
      this.disposableGeometries.push(fGeo);
      const fMesh = new THREE.Mesh(fGeo, fMat);
      fMesh.userData.componentId = 'fuel-tank';
      fuelGroup.add(fMesh);
    }

    // 10. Engine Nacelles & Pylons
    {
      const engGroup = this.getComponentGroup('engine-pylon');
      const nacelleMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.32,
        metalness: 0.65,
        wireframe: isWireframe,
      });
      const intakeMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.65,
        metalness: 0.4,
      });
      const pylonMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.45,
        metalness: 0.72,
      });
      this.sharedMaterials.push(nacelleMat, intakeMat, pylonMat);

      const buildEngineAtEta = (eta: number) => {
        if (loads.engineMassKg <= 0) return;
        const yM = eta * semiSpan;
        const defl = this.sampleDeflectionAtEta(eta, state);
        const frame = getWingStationFrame(yM, semiSpan, geometry, defl);
        const radius = Math.max(0.45, frame.chordM * 0.24);
        const length = radius * 3.1;

        const pod = new THREE.Group();
        pod.position.set(
          frame.xSpan,
          frame.yVertical - radius * 1.35,
          frame.zLeadingEdge - radius * 0.55
        );

        const cowlGeo = new THREE.CylinderGeometry(radius * 0.92, radius, length, 24);
        const inletGeo = new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, 0.25, 24);
        const coneGeo = new THREE.ConeGeometry(radius * 0.45, radius * 0.9, 20);
        const pylonGeo = new THREE.BoxGeometry(radius * 0.35, radius * 1.1, length * 0.65);
        this.disposableGeometries.push(cowlGeo, inletGeo, coneGeo, pylonGeo);

        const cowl = new THREE.Mesh(cowlGeo, nacelleMat);
        cowl.rotation.x = Math.PI / 2;
        cowl.userData.componentId = 'engine-pylon';

        const inlet = new THREE.Mesh(inletGeo, intakeMat);
        inlet.rotation.x = Math.PI / 2;
        inlet.position.z = -length / 2 + 0.08;

        const exhaust = new THREE.Mesh(coneGeo, intakeMat);
        exhaust.rotation.x = Math.PI / 2;
        exhaust.position.z = length / 2 + radius * 0.35;

        const pylon = new THREE.Mesh(pylonGeo, pylonMat);
        pylon.position.set(0, radius * 0.75, length * 0.32);

        pod.add(cowl, inlet, exhaust, pylon);
        this.interactableMeshes.push(cowl);
        engGroup.add(pod);
      };

      buildEngineAtEta(loads.engineSpanFrac);
      if (loads.includeSecondEngine) {
        buildEngineAtEta(loads.secondEngineSpanFrac);
      }
    }

    // 11. Undeformed Ghost Reference Wireframe
    if (state.showUndeformedGhost && Math.abs(state.deformationScale) > 0.01) {
      const ghostPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 24; i++) {
        const eta = i / 24;
        const f = getWingStationFrame(eta * semiSpan, semiSpan, geometry, 0);
        ghostPts.push(new THREE.Vector3(f.xSpan, f.yVertical, f.zLeadingEdge));
      }
      for (let i = 24; i >= 0; i--) {
        const eta = i / 24;
        const f = getWingStationFrame(eta * semiSpan, semiSpan, geometry, 0);
        ghostPts.push(new THREE.Vector3(f.xSpan, f.yVertical, f.zLeadingEdge + f.chordM));
      }
      ghostPts.push(ghostPts[0].clone());
      const ghostGeo = new THREE.BufferGeometry().setFromPoints(ghostPts);
      const ghostMat = new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 0.4,
        gapSize: 0.25,
        transparent: true,
        opacity: 0.55,
      });
      this.disposableGeometries.push(ghostGeo);
      this.sharedMaterials.push(ghostMat);
      const ghostLine = new THREE.Line(ghostGeo, ghostMat);
      ghostLine.computeLineDistances();
      this.overlaysGroup.add(ghostLine);
    }

    // 12. 3D Spanwise Aerodynamic Lift Vectors
    if (state.showLiftVectors) {
      const nVec = 18;
      const arrowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      this.sharedMaterials.push(arrowMat);
      for (let i = 0; i < nVec; i++) {
        const eta = (i + 0.5) / nVec;
        const yM = eta * semiSpan;
        const defl = this.sampleDeflectionAtEta(eta, state);
        const f = getWingStationFrame(yM, semiSpan, geometry, defl);
        const stIdx = Math.min(analysis.stations.length - 1, Math.round(eta * (analysis.stations.length - 1)));
        const liftVal = analysis.stations[stIdx].liftIntensityNpm;
        const norm = Math.abs(liftVal) / Math.max(1, maxLift);
        const arrowLen = Math.max(0.35, norm * (semiSpan * 0.22));
        const dir = liftVal >= 0 ? 1 : -1;

        sampleEngineeringHeatmap(norm, _tmpColor);
        const mat = new THREE.MeshBasicMaterial({ color: _tmpColor.clone() });
        this.sharedMaterials.push(mat);

        const shaftGeo = new THREE.CylinderGeometry(0.035, 0.035, arrowLen, 8);
        const headGeo = new THREE.ConeGeometry(0.11, 0.28, 10);
        this.disposableGeometries.push(shaftGeo, headGeo);

        const zPos = f.zLeadingEdge + 0.35 * f.chordM;
        const yBase = f.yVertical + (dir > 0 ? 0.35 : -0.35);

        const shaft = new THREE.Mesh(shaftGeo, mat);
        shaft.position.set(f.xSpan, yBase + dir * (arrowLen / 2), zPos);
        const head = new THREE.Mesh(headGeo, mat);
        head.position.set(f.xSpan, yBase + dir * (arrowLen + 0.12), zPos);
        if (dir < 0) head.rotation.x = Math.PI;

        this.overlaysGroup.add(shaft, head);
      }

      // Connect lift envelope curve
      const envPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 30; i++) {
        const eta = i / 30;
        const yM = eta * semiSpan;
        const defl = this.sampleDeflectionAtEta(eta, state);
        const f = getWingStationFrame(yM, semiSpan, geometry, defl);
        const stIdx = Math.min(analysis.stations.length - 1, Math.round(eta * (analysis.stations.length - 1)));
        const liftVal = analysis.stations[stIdx].liftIntensityNpm;
        const norm = Math.abs(liftVal) / Math.max(1, maxLift);
        const dir = liftVal >= 0 ? 1 : -1;
        envPts.push(
          new THREE.Vector3(
            f.xSpan,
            f.yVertical + dir * (0.47 + Math.max(0.35, norm * (semiSpan * 0.22))),
            f.zLeadingEdge + 0.35 * f.chordM
          )
        );
      }
      const envGeo = new THREE.BufferGeometry().setFromPoints(envPts);
      const envMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 });
      this.disposableGeometries.push(envGeo);
      this.sharedMaterials.push(envMat);
      this.overlaysGroup.add(new THREE.Line(envGeo, envMat));
    }

    // 13. Engineering Dimension Lines
    if (state.showAnnotations) {
      const dimMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.75 });
      this.sharedMaterials.push(dimMat);
      const yDim = -1.6;
      const spanPts = [
        new THREE.Vector3(0, yDim, geometry.rootChordM + 2.2),
        new THREE.Vector3(semiSpan, yDim, geometry.rootChordM + 2.2),
        new THREE.Vector3(0, yDim - 0.35, geometry.rootChordM + 2.2),
        new THREE.Vector3(0, yDim + 0.35, geometry.rootChordM + 2.2),
        new THREE.Vector3(semiSpan, yDim - 0.35, geometry.rootChordM + 2.2),
        new THREE.Vector3(semiSpan, yDim + 0.35, geometry.rootChordM + 2.2),
      ];
      const spanGeo = new THREE.BufferGeometry().setFromPoints(spanPts);
      this.disposableGeometries.push(spanGeo);
      this.annotationsGroup.add(new THREE.LineSegments(spanGeo, dimMat));
    }
  }

  private buildStationMarker(state: WingSceneState) {
    const semiSpan = state.geometry.wingspanM / 2;
    const eta = state.selectedStationEta;
    const yM = eta * semiSpan;
    const defl = this.sampleDeflectionAtEta(eta, state);
    const frame = getWingStationFrame(yM, semiSpan, state.geometry, defl);

    const planeH = Math.max(1.4, frame.thicknessM * 2.4);
    const planeW = frame.chordM * 1.25;
    const sliceGeo = new THREE.PlaneGeometry(planeW, planeH);
    const sliceMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const edgeGeo = new THREE.EdgesGeometry(sliceGeo);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    this.disposableGeometries.push(sliceGeo, edgeGeo);
    this.sharedMaterials.push(sliceMat, edgeMat);

    const sliceMesh = new THREE.Mesh(sliceGeo, sliceMat);
    sliceMesh.rotation.y = Math.PI / 2;
    sliceMesh.position.set(
      frame.xSpan,
      frame.yVertical,
      frame.zLeadingEdge + frame.chordM * 0.5
    );
    const outline = new THREE.LineSegments(edgeGeo, edgeMat);
    outline.rotation.copy(sliceMesh.rotation);
    outline.position.copy(sliceMesh.position);

    this.stationMarkerGroup.add(sliceMesh, outline);
  }

  private applyVisibilityAndTransparency(state: WingSceneState) {
    const treeMap = new Map(state.componentTree.map((n) => [n.id, n]));
    const mode = state.vizMode;

    this.componentGroups.forEach((group, id) => {
      const node = treeMap.get(id);
      let visible = node ? node.visible : true;
      let opacity = node ? node.opacity : 1.0;

      if (mode === 'external') {
        if (['front-spar', 'rear-spar', 'mid-spar', 'ribs', 'stringers', 'fuel-tank'].includes(id)) {
          visible = false;
        }
      } else if (mode === 'internal') {
        if (['upper-skin', 'lower-skin', 'leading-edge', 'trailing-edge'].includes(id)) {
          visible = false;
        }
      } else if (mode === 'transparent-fuselage') {
        if (id === 'upper-skin' || id === 'lower-skin') {
          opacity = Math.min(opacity, 0.22);
        }
        if (id === 'fuselage-root') {
          visible = true;
          opacity = 0.22;
        }
      } else if (mode === 'component-inspection' && state.selectedComponentId) {
        if (id !== state.selectedComponentId) {
          opacity = Math.min(opacity, 0.14);
        }
      }

      group.visible = visible;
      group.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) {
          const mat = child.material as THREE.MeshStandardMaterial;
          if (opacity < 0.99) {
            mat.transparent = true;
            mat.opacity = opacity;
            mat.depthWrite = opacity > 0.6;
          } else if (id !== 'fuel-tank' && id !== 'fuselage-root') {
            mat.transparent = false;
            mat.opacity = 1.0;
            mat.depthWrite = true;
          }
        }
      });
    });
  }

  private applyExplodedOffsets(amount: number) {
    const mapOffset: Record<string, [number, number, number]> = {
      'upper-skin': [0, 3.2 * amount, 0],
      'lower-skin': [0, -3.2 * amount, 0],
      'leading-edge': [0, 0, -2.8 * amount],
      'trailing-edge': [0, 0, 2.8 * amount],
      winglet: [2.6 * amount, 0.6 * amount, 0],
      'front-spar': [0, 0, -1.0 * amount],
      'rear-spar': [0, 0, 1.0 * amount],
      'mid-spar': [0, 0.8 * amount, 0],
      ribs: [0, 0, 0],
      stringers: [0, 1.7 * amount, 0],
      'fuselage-root': [-2.4 * amount, 0, 0],
      'engine-pylon': [0, -2.5 * amount, -1.2 * amount],
    };
    this.componentGroups.forEach((group, id) => {
      const off = mapOffset[id] ?? [0, 0, 0];
      group.position.set(off[0], off[1], off[2]);
    });
  }

  private requestRender() {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      this.renderDirty = false;
      if (this.disposed) return;

      let needsFollowUp = false;
      if (!this.isSoftwareGl) {
        if (Math.abs(this.currentExplode - this.targetExplode) > 0.002) {
          this.currentExplode = THREE.MathUtils.damp(this.currentExplode, this.targetExplode, 9, 0.016);
          this.applyExplodedOffsets(this.currentExplode);
          needsFollowUp = true;
        }
        if (this.cameraAnimating) {
          this.activeCamera.position.lerp(this.desiredCamPos, 0.14);
          this.controls.target.lerp(this.desiredCamTarget, 0.14);
          if (
            this.activeCamera.position.distanceTo(this.desiredCamPos) < 0.05 &&
            this.controls.target.distanceTo(this.desiredCamTarget) < 0.05
          ) {
            this.activeCamera.position.copy(this.desiredCamPos);
            this.controls.target.copy(this.desiredCamTarget);
            this.cameraAnimating = false;
          } else {
            needsFollowUp = true;
          }
        }
      } else {
        this.currentExplode = this.targetExplode;
      }

      this.controls.update();
      this.renderer.render(this.scene, this.activeCamera);

      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty || needsFollowUp) this.requestRender();
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.controls.dispose();
    this.clearGroupResources();
    this.bumpTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
