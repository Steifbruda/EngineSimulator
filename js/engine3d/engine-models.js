// Detailmodelle: ein GLB je Preset, jedes Motorteil ist ein eigener Knoten.
// Die Teile bewegen sich nicht über fertige Clips, sondern werden hier aus dem
// Kurbelwinkel der Simulation berechnet (Kinematikdaten stehen in den GLB-extras).
import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/three/meshopt_decoder.module.js';
import { disposeObjectTree } from './materials.js?v=20261227p';
import { buildBoltOn } from './bolt-ons.js?v=20270102e';
import { exhaustOutlets, bySuffix, boxOf, centerOf, sizeOf } from './bolt-on-core.js?v=20270102e';
import { buildSimsonEngineModel } from './simson-engine.js?v=20261227p';
import { refineEngine } from './engine-refinement.js?v=20270102e';

// Preset-ID -> Anzahl Einzelteile
export const ENGINE_MODELS = {
  'i4-sport': 204,
  'i6-classic': 295,
  'v8-crossplane': 287,
  'v8-flatplane': 364,
  'v10-supercar': 437,
  'v12-exotic': 510,
  'v6-tt': 323,
  'boxer-4': 231,
  'wankel-13b': 90,
  'single-450': 89,
  'radial-5': 183,
  'i4-diesel': 216,
  '2t-250-single': 60,
  '2t-500-twin': 101,
  '2t-750-triple': 142,
  'v6-tdi': 299,
  'v8-diesel-hd': 370,
  'r6-truck-diesel': 290,
  'i5-turbo': 257,
  'boxer-6': 291,
  '2t-50-moped': 53,
  'simson-s51-m541': 58,
  'simson-schwalbe-kr51': 58,
  'simson-bb130': 58,
  'trabant-601': 101,
  '2t-125-kart': 53,
  'i3-10-turbo': 181,
  'i4-16-vtec': 204,
  'i4-20-wrc': 219,
  'v6-32-busso': 291,
  'v8-40-biturbo': 396,
  'v10-84-viper': 344,
  'w12-60-tt': 554,
  'w16-80-quad': 718,
  'wankel-26b': 144,
  'radial-7': 243,
  'i4-1000-superbike': 214,
  'v2-90-ltwin': 138,
  'i6-32-na-itb': 298,
  'boxer-6-turbo': 323,
  'v8-62-supercharged': 370,
  'v10-30-f1': 471,
  'v12-35-f1': 552,
  'wankel-20b-3rotor': 132,
  '2t-500-v4-gp': 183,
  'r6-30-triturbo-diesel': 314,
  'tdi-19-pd': 216,
  'radial-9': 303,
  'airsal-88-minarelli': 53,
  'toyota-2jz-gte': 312,
  'bmw-s65b40': 390,
  'honda-k20a2': 204,
  'subaru-ej257': 231,
  'vw-19-tdi-alh': 216,
  'vw-20-tdi-ea288': 216,
  'nissan-rb26dett': 312,
  'mitsubishi-4g63t': 219,
  'bmw-s54b32': 298,
  'bmw-b58b30': 295,
  'audi-25-tfsi-daza': 257,
  'vw-vr6-28-aaa': 286,
  'vw-20-tfsi-ea888': 219,
  'honda-f20c': 204,
  'mercedes-m156-62': 364,
  'porsche-991-gt3-40': 291,
  'cummins-59-6bt': 290,
  'ferrari-f140-63-v12': 510
};

const MODEL_BASE = './assets/models/engines/';
const RAD = Math.PI / 180;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const axTmp = new THREE.Vector3();
const cTmp = new THREE.Vector3();
const axisFromK = (k, fallback) => (k && Array.isArray(k.ax) ? axTmp.set(k.ax[0], k.ax[1], k.ax[2]).normalize() : fallback);

let loader = null;
export function loadGlb(path) {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader.loadAsync(path);
}

export const SIMSON_PROCEDURAL_IDS = new Set([
  'simson-s51-m541',
  'simson-schwalbe-kr51',
  'simson-bb130'
]);

export const MODEL_FILE_ALIASES = {
  'trabant-601': '2t-500-twin'
};

export function loadEngineModel(id) {
  if (SIMSON_PROCEDURAL_IDS.has(id)) {
    return Promise.resolve(buildSimsonEngineModel(id));
  }
  const fileId = MODEL_FILE_ALIASES[id] || id;
  return loadGlb(`${MODEL_BASE}${encodeURIComponent(fileId)}.glb`);
}

// Krümmerausführungen aus der Werkstatt: [Farbe, Metall, Rauheit]
const FINISHES = {
  cast: [0x4b4744, 0.6, 0.75],
  steel: [0xc9ced4, 1, 0.22],
  inconel: [0xa8794a, 1, 0.3],
  titanium: [0x7f8fc4, 1, 0.28]
};
// Teile, die bei „ohne Ladeluftkühler“, „ohne Kat“ und „Sternmotor ohne Lader“ entfallen
const HIDDEN = { intercooler: /^intercooler_/, downpipe: /^catalyst/, superCharger: /^blower_impeller$/ };

// Teile des Ventiltriebs im Zylinderkopf (bleiben bei jedem Umbau erhalten)
const VALVETRAIN = /^(intake|exhaust)_(valve|valve_spring|spring_retainer|tappet|lifter|pushrod|rocker|camshaft|cam_cap|cam_sprocket|cam_gear)(_\d+)*$/;

// Werkstoff je Werkstatt-Option: Liste aus [Teile, Farbe, Metall, Rauheit].
// Die Muster decken auch Zweitakt (Kurbelgehäuse, Magnetrad), Wankel (Läufer, Gehäuse) und Sternmotor ab.
const PISTON = /^(piston|rotor)(_\d+)*$/;
const ROD = /^(conrod|conrod_cap|master_rod|link_rod)(_\d+)*$/;
const SPRING = /valve_spring/;
const RETAINER = /spring_retainer/;
const FLY = /^(flywheel|magneto_rotor|propeller_hub)$/;
const PLATE = /^(pressure_plate|clutch_basket|clutch_drum)$/;
const DISC = /^(clutch_disc|clutch_plate(_\d+)?|clutch_shoes)$/;
const BLOCK = /^(engine_block|crankcase|crankcase_left|crankcase_right|rotor_housing(_\d+)?|side_housing_[a-z]+(_\d+)?)$/;
const MANIFOLD = /^(intake_manifold|intake_runner)(_\d+)?$/;
const THROTTLE = /^throttle_body(_\d+)?$/;
const OILPAN = /^(oil_pan|oil_pan_adapter)$/;
const DOWNPIPE = /^downpipe(_\d+)?$/;
const INJ = /^fuel_injector(_\d+)*$/;
const RAIL = /^fuel_rail(_\d+)?$/;
const COIL = /^(ignition_coil|ignition_coil_leading|ignition_coil_trailing|spark_plug_cap|magneto)(_\d+)*$/;
const PLUG = /^(spark_plug|spark_plug_body|spark_plug_insulator|spark_plug_leading|spark_plug_trailing)(_\d+)*$/;
const CAM = /^((intake|exhaust)_camshaft|camshaft|cam_ring_[a-z]+)(_\d+)*$/;
const COVER = /^valve_cover(_\d+)?$/;
const PETALS = /^reed_petals(_\d+)?$/;
const CAGE = /^reed_cage(_\d+)?$/;
const BARREL = /^cylinder(_\d+)?$/;
const SIDE = /^side_housing_[a-z]+(_\d+)?$/;
const APEX = /^(apex_seal|corner_seal|side_seal)(_\d+)*$/;
const OPTION_TINTS = {
  pistonsRods: {
    pr_cast: [[PISTON, 0xbcc1c7, 0.6, 0.55]],
    pr_hypereutectic: [[PISTON, 0xcdd2d8, 0.75, 0.38]],
    pr_forged: [[PISTON, 0xdde2e7, 0.85, 0.28], [ROD, 0x8b939c, 0.95, 0.3]],
    pr_billet: [[PISTON, 0xe4e8ec, 0.9, 0.2], [ROD, 0xc4cad1, 1, 0.15]],
    // Kolbenboden mit Keramik-Wärmeschutz, Pleuel aus Titan
    pr_titanium: [[PISTON, 0x41464d, 0.35, 0.5], [ROD, 0x8f8ba3, 0.95, 0.28]]
  },
  valvesprings: {
    vs_stock: [[SPRING, 0x9aa3ad, 0.9, 0.32]],
    vs_sport: [[SPRING, 0x2f5bd3, 0.6, 0.35]],
    vs_heavy: [[SPRING, 0x7c3aed, 0.6, 0.35]],
    vs_titanium: [[SPRING, 0x23272d, 0.6, 0.4], [RETAINER, 0x8f8ba3, 0.95, 0.28]],
    vs_pneumatic: [[SPRING, 0x434a54, 0.7, 0.4], [RETAINER, 0x8f8ba3, 0.95, 0.28]]
  },
  flywheel: {
    fw_dual: [[FLY, 0x5b6168, 0.8, 0.5]],
    fw_stock: [[FLY, 0x8a9098, 0.9, 0.35]],
    fw_chromoly: [[FLY, 0xb4bbc3, 1, 0.24]],
    fw_light: [[FLY, 0xc6ccd2, 1, 0.2]],
    fw_ultralight: [[FLY, 0xdde2e7, 0.9, 0.28]]
  },
  clutch: {
    cl_stock: [[PLATE, 0x2b2f35, 0.7, 0.45], [DISC, 0x8a6d3b, 0.6, 0.5]],
    cl_sport: [[PLATE, 0xea580c, 0.55, 0.35], [DISC, 0x6b4f3a, 0.3, 0.7]],
    cl_twin: [[PLATE, 0x1f2329, 0.7, 0.4], [DISC, 0xa16207, 0.8, 0.4]],
    cl_triple: [[PLATE, 0x9ca3af, 0.9, 0.25], [DISC, 0x15171a, 0.35, 0.35]]
  },
  blockMaterial: {
    blk_cast_iron: [[BLOCK, 0x50555b, 0.55, 0.75]],
    blk_alu_open: [[BLOCK, 0xb8bec5, 0.75, 0.45]],
    blk_alu_closed: [[BLOCK, 0xc3c8ce, 0.8, 0.4]],
    blk_alusil: [[BLOCK, 0xcfd3d8, 0.8, 0.35]],
    // Magnesium mit gelblicher Chromatierung
    blk_magnesium: [[BLOCK, 0x9a9271, 0.7, 0.45]],
    blk_billet: [[BLOCK, 0xe5e8ec, 0.95, 0.18]]
  },
  intakeManifold: {
    stock: [[MANIFOLD, 0xa9afb6, 0.7, 0.5]],
    long_runner: [[MANIFOLD, 0x9ea5ad, 0.7, 0.5]],
    disa_variable: [[MANIFOLD, 0x2b2f35, 0.35, 0.55]],
    ported_runners: [[MANIFOLD, 0xd2d8de, 0.9, 0.2]],
    alu_highflow: [[MANIFOLD, 0xc0c6cc, 0.9, 0.3]],
    short_race_ram: [[MANIFOLD, 0xd9dee3, 0.95, 0.18]],
    dual_plenum_race: [[MANIFOLD, 0xdfe3e8, 0.95, 0.2]],
    carbon_plenum: [[MANIFOLD, 0x1c1f24, 0.4, 0.3]]
  },
  throttleBody: {
    stock: [[THROTTLE, 0xb8bec5, 0.85, 0.3]],
    ported_oem: [[THROTTLE, 0xcdd2d8, 0.9, 0.22]],
    bored_15: [[THROTTLE, 0xdfe3e8, 0.95, 0.16]],
    dbw_82mm: [[THROTTLE, 0x1f2329, 0.6, 0.35]],
    dual_plenum: [[THROTTLE, 0xe5e7eb, 0.95, 0.15]]
  },
  oilSystem: {
    oil_stock: [[OILPAN, 0x2b2f35, 0.7, 0.45]],
    oil_baffled: [[OILPAN, 0xc5cad1, 0.85, 0.35]],
    oil_drysump: [[OILPAN, 0x15171a, 0.5, 0.5]]
  },
  downpipe: {
    dp_stock: [[DOWNPIPE, 0x7d7f83, 0.8, 0.5]],
    dp_300cell: [[DOWNPIPE, 0xb9bfc6, 1, 0.25]],
    dp_200cell: [[DOWNPIPE, 0xc3c9cf, 1, 0.22]],
    dp_100cell: [[DOWNPIPE, 0xcfd4da, 1, 0.2]]
  },
  // Einspritzdüsen mit den Kennfarben der Hersteller, ab 1200 cc mit rotem Motorsport-Verteiler
  injectors: {
    inj_120: [[INJ, 0x374151, 0.5, 0.45]],
    inj_180: [[INJ, 0x0f766e, 0.5, 0.4]],
    inj_240: [[INJ, 0x6b7280, 0.5, 0.45]],
    inj_330: [[INJ, 0x4b5563, 0.5, 0.45]],
    inj_550: [[INJ, 0x16a34a, 0.5, 0.4]],
    inj_850: [[INJ, 0x2563eb, 0.55, 0.4]],
    inj_1200: [[INJ, 0x111827, 0.5, 0.35], [RAIL, 0xdc2626, 0.85, 0.22]],
    inj_1700: [[INJ, 0x7c3aed, 0.55, 0.35], [RAIL, 0xdc2626, 0.85, 0.22]],
    inj_2600: [[INJ, 0xd97706, 0.7, 0.3], [RAIL, 0xdc2626, 0.85, 0.22]],
    inj_4000: [[INJ, 0xe11d48, 0.78, 0.25], [RAIL, 0x0ea5e9, 0.88, 0.2]]
  },
  ignitionSystem: {
    ign_stock: [[COIL, 0x1f2937, 0.4, 0.5]],
    ign_dual_mag: [[COIL, 0xb45309, 0.75, 0.35], [PLUG, 0xd4d4d8, 0.9, 0.3]],
    ign_iridium: [[PLUG, 0xc8a24a, 0.9, 0.25], [COIL, 0x27272a, 0.45, 0.45]],
    ign_redtop: [[COIL, 0xdc2626, 0.6, 0.3]],
    ign_cop: [[COIL, 0x2563eb, 0.85, 0.22]],
    ign_cdi: [[COIL, 0xf97316, 0.6, 0.3]],
    ign_magneto: [[COIL, 0xd4d4d8, 0.95, 0.2]]
  },
  // Nockenwellen nach Profil, scharfe Profile mit rotem Rennsport-Ventildeckel
  camshaft: {
    cam_stock: [[CAM, 0x8a9098, 0.85, 0.4]],
    cam_street: [[CAM, 0x6b7280, 0.85, 0.35]],
    cam_sport: [[CAM, 0x334155, 0.85, 0.3]],
    cam_track: [[CAM, 0x1e3a8a, 0.85, 0.28], [COVER, 0xb91c1c, 0.62, 0.3]],
    cam_race: [[CAM, 0x4c1d95, 0.85, 0.28], [COVER, 0xb91c1c, 0.62, 0.3]],
    cam_drag: [[CAM, 0xb45309, 0.9, 0.25], [COVER, 0xb91c1c, 0.62, 0.3]]
  },
  twoStrokeReeds: {
    reed_stock: [[PETALS, 0x9aa3ad, 0.9, 0.3]],
    reed_carbon: [[PETALS, 0x15171a, 0.5, 0.25]],
    reed_vforce: [[PETALS, 0xb45309, 0.4, 0.35], [CAGE, 0x111827, 0.6, 0.4]]
  },
  twoStrokePorting: {
    port_stock: [[BARREL, 0xa9b0b8, 0.75, 0.5]],
    port_enduro: [[BARREL, 0x9ca3af, 0.8, 0.42]],
    port_sport: [[BARREL, 0xcfd4da, 0.85, 0.3]],
    port_mx: [[BARREL, 0x2b2f35, 0.4, 0.5]],
    port_gp: [[BARREL, 0xe5e7eb, 0.95, 0.15]]
  },
  rotaryPorting: {
    rport_stock: [[SIDE, 0x8a9098, 0.75, 0.5]],
    rport_street: [[SIDE, 0xb8bec5, 0.85, 0.35]],
    rport_half_bridge: [[SIDE, 0xcfd4da, 0.9, 0.25]],
    rport_full_bridge: [[SIDE, 0xdde2e7, 0.95, 0.18]],
    rport_peripheral: [[SIDE, 0x9aa3ad, 0.85, 0.3]]
  },
  rotarySeals: {
    apex_stock: [[APEX, 0x6b7280, 0.8, 0.4]],
    apex_carbon: [[APEX, 0x15171a, 0.5, 0.3]],
    apex_inconel: [[APEX, 0xd1d5db, 1, 0.2]],
    apex_ceramic: [[APEX, 0xf5f5f4, 0.1, 0.3]]
  }
};

// Einfärbungen ohne passendes Teil im Modell werden als Anbauteil gebaut (Sternmotor ohne Kupplung,
// Motoren ohne Downpipe bekommen ein Rohr mit Kat am Turbinenauslass)
const TINT_FALLBACK = { clutch: 'clutchPack', downpipe: 'downpipeCat' };
// Ersatzteile für Einfärbungen, wenn das übliche Teil fehlt (gleiche Farbe wie der erste Eintrag)
const TINT_ALT = {
  intakeManifold: /^supercharger_housing$/,
  oilSystem: /^oil_pump$/,
  ignitionSystem: PLUG,
  downpipe: /^turbine_outlet_pipe(_\d+)?$/
};

// Liste der Einfärbungen für einen Slot und die gewählte Option
function tintsFor(slot, option) {
  return (OPTION_TINTS[slot] && OPTION_TINTS[slot][option]) || [];
}

// Passt das Modell noch zum Motor, oder wurde er im Baukasten/in der Werkstatt umgebaut?
export function modelMatches(id, physics) {
  if (!Object.prototype.hasOwnProperty.call(ENGINE_MODELS, id)) return false;
  const stock = ((window.EngineSim && window.EngineSim.PRESETS) || []).find((x) => x.id === id);
  const p = physics.preset;
  if (!stock) return true;
  return ['type', 'cylinders', 'boreMm', 'strokeMm', 'rodLengthMm', 'bankAngleDeg'].every((k) => stock[k] === p[k]);
}

// Höhe des Kolbenbolzens entlang der Zylinderachse (mm) und Pleuelwinkel (rad)
function sliderCrank(c, deg) {
  const th = deg * RAD + (c.rk ? 0 : c.T);
  if (c.rk) {
    // Sternmotor: Nebenpleuel am Hauptpleuel angelenkt
    const ph = Math.asin((c.r * Math.sin(th)) / c.Lm);
    const ky = c.r * Math.sin(th) + c.rk * Math.sin(c.b - ph);
    const kz = c.r * Math.cos(th) + c.rk * Math.cos(c.b - ph);
    const y = ky * Math.cos(c.b) - kz * Math.sin(c.b);
    const z = ky * Math.sin(c.b) + kz * Math.cos(c.b);
    const h = z + Math.sqrt(c.L * c.L - y * y);
    return [h, Math.atan2(y, h - z)];
  }
  const x = c.r * Math.sin(th) - c.y0;
  const z = c.r * Math.cos(th);
  const h = z + Math.sqrt(c.L * c.L - x * x);
  return [h, Math.atan2(x, h - z)];
}

// Ventilhub 0..1; k.p = Kurbelwinkel der Nockenspitze nach Zünd-OT, k.d = Öffnungsdauer (Nockenwinkel)
function valveLift(deg, k, fire) {
  const a = ((((deg - fire - k.p + 360) % 720) + 720) % 720 - 360) / 2;
  return Math.abs(a) < k.d / 2 ? Math.cos((Math.PI * a) / k.d) ** 2 : 0;
}

export class EngineModel {
  constructor(gltf) {
    this.object = gltf.scene;
    this.sectionProfile = refineEngine(this.object);
    this.info = {};
    this.parts = [];
    this.housingMats = [];
    this.hotMats = [];
    this.flames = [];
    this.exhaustFlames = [];
    this.stockExhaustFlames = [];
    this.spin = 0;

    this.transparent = false;
    this.stock = null; // Serienteile, solange ein Umbau aktiv ist
    this.added = [];
    this.scrap = new Set(); // Geometrien und Materialien des Umbaus, werden beim Rückbau freigegeben
    this.finished = [];
    this.housing = new Map();
    this.hot = new Map();
    let root = null;
    this.object.traverse((o) => {
      const d = o.userData || {};
      if (d.meta) {
        this.info = d;
        root = o;
      }
      if (!o.isMesh || !d.partId) return;
      this.parts.push(this._part(o));
    });
    this.root = root;
    this.cyl = (this.info.meta && this.info.meta.cyl) || [];
    this.ref = this.cyl.map((c) => (c.r ? sliderCrank(c, 0) : null));
    this._applyAutoKinematics(this.parts);
    if (root) {
      this._addFlames(root);
      this.stockExhaustFlames = this._buildExhaustFlames(root);
      this.exhaustFlames = this.stockExhaustFlames;
    }
  }

  // Zentriert die Geometrie eines Teils auf einen lokalen Ankerpunkt (damit Rotation/Skalierung exakt am Gelenk sitzt)
  _recenterPartGeometry(part, anchorFn) {
    const geo = part.obj.geometry;
    if (!geo || !geo.attributes || !geo.attributes.position) return false;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const box = geo.boundingBox;
    if (!box || box.isEmpty()) return false;
    const anchor = anchorFn(box, new THREE.Vector3());
    if (anchor.lengthSq() > 1e-10) {
      // Nur verschieben, wenn Geometrie nicht mit anderen Meshes geteilt wird
      const shared = this.parts.some((other) => other !== part && other.obj.geometry === geo);
      if (shared) return false;
      geo.translate(-anchor.x, -anchor.y, -anchor.z);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      cTmp.copy(anchor).multiply(part.scale).applyQuaternion(part.quat);
      part.pos.add(cTmp);
      part.obj.position.copy(part.pos);
    }
    return true;
  }

  // Weist bisher statischen GLB-/Unit-Teilen (Anlasserritzel, VTG-Schaufeln, Vergaser-Schieberfeder) automatisch Kinematik zu
  _applyAutoKinematics(partList) {
    if (!partList || !partList.length) return;
    const fly = this.parts.find((p) => /^(flywheel|ring_gear|magneto_rotor)$/.test(p.obj.userData.partId));
    const flyX = fly ? boxOf([fly]).getCenter(new THREE.Vector3()).x : null;
    for (const part of partList) {
      if (part.k) continue;
      const id = part.obj.userData.partId || '';
      if (/^starter_pinion(_\d+)?$/.test(id)) {
        this._recenterPartGeometry(part, (b, out) => b.getCenter(out));
        const px = boxOf([part]).getCenter(new THREE.Vector3()).x;
        const dirX = flyX !== null && Math.abs(flyX - px) > 1e-4 ? Math.sign(flyX - px) : -1;
        part.k = { t: 'starter', l: 0.015 * dirX, r: 6 };
        part.obj.userData.k = part.k;
      } else if (/^vtg_vanes(_\d+)?$/.test(id)) {
        this._recenterPartGeometry(part, (b, out) => b.getCenter(out));
        part.k = { t: 'vtg' };
        part.obj.userData.k = part.k;
      } else if (/^carb_slide_spring(_\d+)?$/.test(id)) {
        const anchorSpring = (b, out) => {
          b.getCenter(out);
          out.z = b.max.z;
          return out;
        };
        let ok = this._recenterPartGeometry(part, anchorSpring);
        if (!ok && part.obj.geometry && this.parts.some((other) => other !== part && other.obj.geometry === part.obj.geometry)) {
          part.obj.geometry = part.obj.geometry.clone();
          ok = this._recenterPartGeometry(part, anchorSpring);
        }
        if (ok) {
          part.k = { t: 'spr_sl', l: 0.42 };
          part.obj.userData.k = part.k;
        }
      }
    }
  }

  // Knoten als bewegliches Einzelteil erfassen, Gehäuse und heiße Teile bekommen eigene Materialien
  _part(o) {
    const own = (map, list, mat) => {
      if (!map.has(mat)) {
        map.set(mat, mat.clone());
        list.push(map.get(mat));
      }
      return map.get(mat);
    };
    const d = o.userData;
    d.dims = d.group || '';
    const COLD_EXHAUST_PART = /^(muffler|silencer|exhaust_mid|exhaust_valve_flap|stack_rain_flap)/;
    const COLD_EXHAUST_MAT = /^(keramik|kunststoff|gummi|carbon|chrom|alu|alu_glatt|aluguss|silikon_|filter_|schild|dunkel|schwarz|messing|rot|blau|gelb|gruen|orange|weiss|milchig)/;
    const isHotExhaust =
      typeof d.hot === 'boolean'
        ? d.hot
        : (d.group === 'Abgas' || /^turbine_housing(_\d+)?$/.test(d.partId || '')) &&
          !COLD_EXHAUST_PART.test(d.partId || '') &&
          !COLD_EXHAUST_MAT.test((o.material && o.material.name) || '');
    if (d.housing) o.material = own(this.housing, this.housingMats, o.material);
    else if (isHotExhaust) o.material = own(this.hot, this.hotMats, o.material);
    if (d.housing && isHotExhaust && !this.hotMats.includes(o.material)) {
      this.hotMats.push(o.material);
    }
    return {
      obj: o,
      k: d.k || null,
      pos: o.position.clone(),
      quat: o.quaternion.clone(),
      scale: o.scale.clone(),
      explode: new THREE.Vector3().fromArray(d.explode || [0, 0, 0])
    };
  }

  // Baut die Umbauteile aus loadTuning() ein; ersetzt den vorherigen Umbau. Liefert die neuen Teile.
  applyTuning({ plan, kits, units, filter }) {
    this._removeTuning();
    const emptyPlan =
      !(kits && kits.length) &&
      !filter &&
      !plan.finish &&
      !(plan.tints && plan.tints.length) &&
      !(plan.hide && plan.hide.length) &&
      !(plan.boltOns && plan.boltOns.length);
    if (emptyPlan) {
      this.setTransparent(this.transparent);
      return [];
    }
    this.stock = this.parts;
    this.parts = [...this.stock];
    const BOOST_KIT = /^(turbo-|twincharged|sc-)/;
    const BOOST_INTAKE = /^(air_filter|air_filter_cap|air_filter_base|intake_hose)(_\d+)?$/;
    let hasBoostKit = false;
    for (const kit of kits) {
      let kitRoot = null;
      kit.traverse((o) => {
        if (o.userData.kit) kitRoot = o;
      });
      const kitName = kitRoot.userData.kit;
      const nodes = [...kitRoot.children];
      const keepBoostIntake =
        kitName === 'itb' &&
        (hasBoostKit || this.parts.some((p) => /^(compressor_housing|supercharger_housing)(_\d+)?$/.test(p.obj.userData.partId)));
      // Ventiltrieb sitzt im Zylinderkopf und wird von keinem Satz ersetzt; Einspritzdüsen entfallen nur beim Vergaser.
      // Die Sätze nennen diese Teile teils fälschlich in ihrer Ausbauliste, das Modell stünde sonst ohne Ventile da.
      // Beim ITB-Satz aufgeladen bleiben Luftfilter und Ansaugschlauch am Verdichtereintritt erhalten.
      const keep = (partId) =>
        VALVETRAIN.test(partId) ||
        (/^fuel_injector(_\d+)?$/.test(partId) && !/^carb/.test(kitName)) ||
        (keepBoostIntake && BOOST_INTAKE.test(partId));
      const replaced = new Set((kitRoot.userData.hide || []).filter((partId) => !keep(partId)));
      for (const o of nodes) if (o.isMesh) replaced.add(o.userData.partId);
      const stripManifold = kitName === 'itb' || /^carb-(side|down)$/.test(kitName);
      const stripNaIntake = !keepBoostIntake && (kitName === 'itb' || /^carb/.test(kitName));
      this._take(
        (partId) =>
          replaced.has(partId) ||
          (stripManifold && /^intake_manifold(_\d+)?$/.test(partId)) ||
          (stripNaIntake && /^(air_filter|air_filter_cap|air_filter_base|intake_hose)$/.test(partId))
      );
      for (const o of nodes) {
        if (o.isMesh) this._add(o);
        else if (o.userData.unit) this._mount(o, units, plan);
      }
      if (BOOST_KIT.test(kitName)) hasBoostKit = true;
    }
    if (filter) this._replaceFilters(filter);
    for (const slot of plan.hide || []) this._take((partId) => HIDDEN[slot].test(partId));
    // Anbauteile vor dem Einfärben bauen: sie übernehmen die unveränderten Werkstoffe des Modells
    this.boltOnMissing = [];
    this.fallbackBuilt = new Set();
    this.tintOptions = { ...(plan.tintOptions || {}) };
    const baseCtx = { ...(plan.ctx || {}), units: units || {} };
    // Downpipe-Fallback vor der Abgasanlage bauen, damit exhaustOutlets() an downpipe_cat_* anknüpfen kann
    const buildDownpipeFallback = () => {
      if (this.fallbackBuilt.has('downpipe') || !(plan.tints || []).includes('downpipe')) return;
      const tints = tintsFor('downpipe', this.tintOptions.downpipe);
      const hasTarget =
        tints.some(([match]) => this.parts.some((p) => match.test(p.obj.userData.partId))) ||
        (TINT_ALT.downpipe && this.parts.some((p) => TINT_ALT.downpipe.test(p.obj.userData.partId)));
      if (hasTarget) return;
      const built = buildBoltOn(TINT_FALLBACK.downpipe, this.tintOptions.downpipe, this, baseCtx);
      if (built) {
        for (const o of built.meshes) this._add(o);
        this.fallbackBuilt.add('downpipe');
      }
    };
    for (const entry of plan.boltOns || []) {
      const { slot, option } = entry;
      const builder = entry.builder || slot;
      if (builder === 'exhaustSystem' || (entry.order ?? 5) >= 6) buildDownpipeFallback();
      const built = buildBoltOn(builder, option, this, { ...baseCtx, ...(entry.ctx || {}) });
      if (!built) {
        this.boltOnMissing.push(...(entry.slots || [slot]));
        continue;
      }
      if (built.hide) {
        const match = typeof built.hide === 'function' ? built.hide : (partId) => built.hide.test(partId);
        this._take(match);
      }
      for (const o of built.meshes) this._add(o);
    }
    if (plan.finish) this._setFinish(/^exhaust_manifold(_\d+)?$/, ...FINISHES[plan.finish]);
    for (const slot of plan.tints || []) {
      if (this.fallbackBuilt.has(slot)) continue;
      const tints = tintsFor(slot, this.tintOptions[slot]);
      for (const tint of tints) this._setFinish(...tint);
      // Fehlt das übliche Teil: gleiche Farbe auf das Ersatzteil (z. B. Kompressorunterteil statt Saugbrücke)
      if (!this.tinted(slot) && TINT_ALT[slot] && tints.length && this.parts.some((p) => TINT_ALT[slot].test(p.obj.userData.partId))) {
        const [, color, metal, rough] = tints[0];
        this._setFinish(TINT_ALT[slot], color, metal, rough);
        this.fallbackBuilt.add(slot);
      }
      // Kein passendes Teil im Modell: Ersatz-Anbauteil bauen
      if (!this.tinted(slot) && TINT_FALLBACK[slot]) {
        const built = buildBoltOn(TINT_FALLBACK[slot], this.tintOptions[slot], this, baseCtx);
        if (built) {
          for (const o of built.meshes) this._add(o);
          this.fallbackBuilt.add(slot);
        }
      }
    }
    // Geladene Einheiten und Filter wurden geklont und werden nach dem Einbau sofort freigegeben
    for (const unit of Object.values(units || {})) disposeObjectTree(unit);
    if (filter) disposeObjectTree(filter);
    for (const kit of kits || []) {
      kit.traverse((o) => {
        if (o.geometry && !this.scrap.has(o.geometry)) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) if (!this.scrap.has(m)) m.dispose();
        }
      });
    }
    this._applyAutoKinematics(this.added);
    this.setTransparent(this.transparent);
    // Serien-Auspuffflammen nur aushängen (bleiben für Rückbau erhalten), Tuning-Auspuffflammen über this.scrap verfolgen
    for (const f of this.stockExhaustFlames) if (f.group.parent) f.group.parent.remove(f.group);
    const tunedFlames = this._buildExhaustFlames(this.root);
    for (const f of tunedFlames) {
      this.scrap.add(f.outer.geometry).add(f.outer.material).add(f.inner.geometry).add(f.inner.material);
    }
    this.exhaustFlames = tunedFlames;
    return this.added.map((p) => p.obj);
  }

  _removeTuning() {
    for (let i = this.finished.length - 1; i >= 0; i--) {
      const [obj, material] = this.finished[i];
      for (const list of [this.housingMats, this.hotMats]) if (list.includes(obj.material)) list.splice(list.indexOf(obj.material), 1);
      obj.material.dispose();
      obj.material = material;
    }
    this.finished = [];
    if (!this.stock) return;
    if (this.exhaustFlames !== this.stockExhaustFlames) {
      for (const f of this.exhaustFlames) if (f.group.parent) f.group.parent.remove(f.group);
    }
    for (const { obj } of this.added) this.root.remove(obj);
    this.added = [];
    for (const resource of this.scrap) {
      // Schilder tragen eine eigene Canvas-Textur
      if (resource.isMaterial && resource.map && resource.map.isCanvasTexture) resource.map.dispose();
      resource.dispose();
    }
    this.housingMats = this.housingMats.filter((m) => !this.scrap.has(m));
    this.hotMats = this.hotMats.filter((m) => !this.scrap.has(m));
    for (const map of [this.housing, this.hot]) for (const [key, m] of map) if (this.scrap.has(m)) map.delete(key);
    this.scrap.clear();
    this.parts = this.stock;
    this.stock = null;
    for (const { obj } of this.parts) if (obj.parent !== this.root) this.root.add(obj);
    for (const f of this.stockExhaustFlames) if (this.root && f.group.parent !== this.root) this.root.add(f.group);
    this.exhaustFlames = this.stockExhaustFlames;
  }

  // Gibt alles frei, auch gerade ausgebaute Serienteile
  dispose() {
    this._removeTuning();
    for (const f of this.stockExhaustFlames) {
      if (f.group.parent) f.group.parent.remove(f.group);
      f.outer.geometry.dispose();
      f.outer.material.dispose();
      f.inner.geometry.dispose();
      f.inner.material.dispose();
    }
    this.stockExhaustFlames = [];
    this.exhaustFlames = [];
    disposeObjectTree(this.object);
    for (const geometry of this.sectionProfile?.ownedSources || []) geometry.dispose();
    for (const map of [this.housing, this.hot]) {
      for (const orig of map.keys()) orig.dispose();
      map.clear();
    }
  }

  // Teile ausbauen; sie bleiben für den Rückbau erhalten
  _take(match) {
    this.parts = this.parts.filter((p) => {
      if (!match(p.obj.userData.partId)) return true;
      this.root.remove(p.obj);
      const i = this.added.indexOf(p);
      if (i >= 0) this.added.splice(i, 1);
      return false;
    });
  }

  _add(o) {
    const origMat = o.material;
    this.root.add(o);
    const part = this._part(o);
    this.scrap.add(o.geometry).add(o.material);
    if (origMat && origMat !== o.material) this.scrap.add(origMat);
    this.parts.push(part);
    this.added.push(part);
  }

  // Einheit (Lader, Vergaser, Filter) an einer Aufnahme einsetzen
  _place(unit, at, suffix, label, explode) {
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(at.quaternion);
    unit.traverse((src) => {
      if (!src.isMesh) return;
      const o = src.clone();
      o.geometry = src.geometry.clone();
      o.material = Array.isArray(src.material) ? src.material.map((m) => m.clone()) : src.material.clone();
      o.userData = { ...src.userData, partId: src.userData.partId + suffix, label: src.userData.label + label };
      o.position.multiplyScalar(at.scale.x).applyQuaternion(at.quaternion).add(at.position);
      o.quaternion.premultiply(at.quaternion);
      o.scale.multiplyScalar(at.scale.x);
      v.fromArray(src.userData.explode || [0, 0, 0]).applyMatrix4(turn);
      o.userData.explode = [v.x + explode[0], v.y + explode[1], v.z + explode[2]];
      if (src.userData.k && src.userData.k.t === 'sl') o.userData.k = { ...src.userData.k, l: src.userData.k.l * at.scale.x };
      this._add(o);
    });
  }

  _mount(node, units, plan) {
    const { unit, sf, lb, explode, only } = node.userData;
    if (only > plan.carbCount) return;
    const suffix = only && plan.carbCount === 1 ? '' : sf;
    this._place(units[/carb$/.test(unit) ? plan.carb : unit], node, suffix, suffix ? lb : '', explode);
  }

  // Ersetzt prozedurale Basis-Turbolader eines Custom-Motors durch die echten Blender-GLB-Einheiten (units/turbo*.glb).
  // Muss auf dem Basismodell laufen (vor Umbauten); räumt ersetzte Geometrien und ungenutzte Materialien vollständig ab.
  replaceBaseMounts(loadedUnits) {
    if (this.stock || !this.root || !loadedUnits) return false;
    const mounts = this.root.userData && this.root.userData.customUnitMounts;
    if (!Array.isArray(mounts) || !mounts.length) return false;

    let upgraded = false;
    const newParts = [];
    for (const mount of mounts) {
      const unit = loadedUnits[mount.unit];
      if (!unit) continue;
      const replaceSet = new Set(mount.replaceIds || []);
      const removed = [];
      this.parts = this.parts.filter((p) => {
        if (!replaceSet.has(p.obj.userData.partId)) return true;
        this.root.remove(p.obj);
        removed.push(p);
        return false;
      });
      const remainingGeos = new Set(this.parts.map((p) => p.obj.geometry));
      const remainingMats = new Set(this.parts.map((p) => p.obj.material));
      for (const p of removed) {
        const geo = p.obj.geometry;
        if (geo && !remainingGeos.has(geo)) geo.dispose();
        const mat = p.obj.material;
        if (mat && !remainingMats.has(mat)) {
          let inMap = false;
          for (const [map, list] of [[this.housing, this.housingMats], [this.hot, this.hotMats]]) {
            const li = list.indexOf(mat);
            if (li >= 0) list.splice(li, 1);
            for (const [origKey, clonedVal] of [...map.entries()]) {
              if (clonedVal === mat) {
                map.delete(origKey);
                const keyStillUsed =
                  origKey &&
                  origKey !== mat &&
                  !remainingMats.has(origKey) &&
                  !this.housing.has(origKey) &&
                  !this.hot.has(origKey);
                if (keyStillUsed) origKey.dispose();
                inMap = true;
              }
            }
          }
          mat.dispose();
          void inMap;
        }
      }

      const pos = new THREE.Vector3().fromArray(mount.pos || [0, 0, 0]);
      const quat = new THREE.Quaternion().fromArray(mount.quat || [0, 0, 0, 1]);
      const scale = mount.scale || 1;
      const sf = mount.sf || '';
      const lb = mount.lb || '';
      const explode = mount.explode || [0, 0, 0];
      const turn = new THREE.Matrix4().makeRotationFromQuaternion(quat);
      unit.traverse((src) => {
        if (!src.isMesh) return;
        const o = src.clone();
        o.geometry = src.geometry.clone();
        o.material = Array.isArray(src.material) ? src.material.map((m) => m.clone()) : src.material.clone();
        o.userData = {
          ...src.userData,
          partId: (src.userData.partId || src.name) + sf,
          label: (src.userData.label || src.name) + lb
        };
        o.position.multiplyScalar(scale).applyQuaternion(quat).add(pos);
        o.quaternion.premultiply(quat);
        o.scale.multiplyScalar(scale);
        v.fromArray(src.userData.explode || [0, 0, 0]).applyMatrix4(turn);
        o.userData.explode = [v.x + explode[0], v.y + explode[1], v.z + explode[2]];
        if (src.userData.k && src.userData.k.t === 'sl') o.userData.k = { ...src.userData.k, l: src.userData.k.l * scale };
        this.root.add(o);
        const part = this._part(o);
        this.parts.push(part);
        newParts.push(part);
      });
      upgraded = true;
    }

    if (upgraded) {
      this._applyAutoKinematics(newParts);
      this.setTransparent(this.transparent);
      this.root.userData.customUnitMounts = [];
    }
    return upgraded;
  }

  // Jeden Luftfilter gegen den gewählten tauschen: Achse und Größe ergeben sich aus dem vorhandenen Filter
  _replaceFilters(unit) {
    const measure = (part) => new THREE.Box3().setFromBufferAttribute(part.obj.geometry.attributes.position).getCenter(new THREE.Vector3()).multiply(part.scale).applyQuaternion(part.quat).add(part.pos);
    for (const part of [...this.parts]) {
      const [, sf] = /^air_filter((?:_\d+|_supercharger))?$/.exec(part.obj.userData.partId) || [null, null];
      if (sf === null) continue;
      const suffix = sf || '';
      const find = (name) => this.parts.find((p) => p.obj.userData.partId === `${name}${suffix}`);
      const cap = find('air_filter_cap');
      const base = find('air_filter_base');
      if (!cap && !base) continue;
      const center = measure(part);
      const axis = cap ? measure(cap).sub(center) : center.clone().sub(measure(base));
      axis.normalize();
      let foot = Infinity;
      let radius = 0;
      const points = part.obj.geometry.attributes.position;
      const p = new THREE.Vector3();
      for (let i = 0; i < points.count; i++) {
        p.fromBufferAttribute(points, i).multiply(part.scale).applyQuaternion(part.quat).add(part.pos).sub(center);
        const along = p.dot(axis);
        foot = Math.min(foot, along);
        radius = Math.max(radius, Math.sqrt(Math.max(0, p.lengthSq() - along * along)));
      }
      const at = new THREE.Object3D();
      at.position.copy(center).addScaledVector(axis, foot);
      at.quaternion.setFromUnitVectors(v.set(0, 0, 1), axis);
      at.scale.setScalar(radius / 0.062); // Einheiten sind für einen Filterradius von 62 mm gebaut
      const explode = part.explode.toArray();
      this._take((partId) => [`air_filter${suffix}`, `air_filter_cap${suffix}`, `air_filter_base${suffix}`, `air_filter_clamp${suffix}`].includes(partId));
      const labelSuffix = suffix === '_supercharger' ? ' (Kompressor)' : suffix ? ` ${suffix.slice(1)}` : '';
      this._place(unit, at, suffix, labelSuffix, explode);
    }
  }

  // Zeigt das Modell diesen Umbau durch Einfärben (oder ein Ersatz-Anbauteil)?
  tinted(slot) {
    if (this.fallbackBuilt && this.fallbackBuilt.has(slot)) return true;
    const tints = tintsFor(slot, (this.tintOptions || {})[slot]);
    return tints.length > 0 && tints.some(([match]) => this.parts.some((p) => match.test(p.obj.userData.partId)));
  }

  showAll() {
    for (const { obj } of [...this.parts, ...(this.stock || [])]) obj.visible = true;
  }

  _setFinish(match, color, metalness, roughness) {
    for (const { obj } of this.parts) {
      if (!match.test(obj.userData.partId)) continue;
      const original = obj.material;
      this.finished.push([obj, original]);
      obj.material = original.clone();
      // Durchsichtigkeit und Glühen gelten auch für das neue Material
      for (const list of [this.housingMats, this.hotMats]) if (list.includes(original)) list.push(obj.material);
      obj.material.color.setHex(color);
      obj.material.metalness = metalness;
      obj.material.roughness = roughness;
    }
  }

  // Leuchtscheibe im Brennraum über jedem Kolben und an der Zündkerzenseite jedes Wankel-Rotors
  _addFlames(root) {
    for (const part of this.parts) {
      if (!part.k) continue;
      if (part.k.t === 'pis' && /^piston_\d+$/.test(part.obj.userData.partId)) {
        const box = new THREE.Box3().setFromBufferAttribute(part.obj.geometry.attributes.position);
        const r = Math.max(box.max.x, box.max.y) * part.scale.x * 0.94;
        const geo = new THREE.CylinderGeometry(r, r, 0.004, 24).rotateX(Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        const mesh = new THREE.Mesh(geo, mat);
        const c = this.cyl[part.k.c];
        mesh.quaternion.setFromAxisAngle(AXIS_X, -c.b);
        mesh.position
          .set(0, Math.sin(c.b), Math.cos(c.b))
          .multiplyScalar(box.max.z * part.scale.x + 0.003)
          .add(part.pos)
          .addScaledVector(v.set(0, Math.sin(c.b), Math.cos(c.b)), (c.r + c.L + (c.rk || 0) - this.ref[part.k.c][0]) * 0.001);
        mesh.visible = false;
        mesh.raycast = () => {};
        root.add(mesh);
        this.flames.push({ mesh, cyl: part.k.c, fire: typeof c.fire === 'number' ? c.fire : null });
      } else if (part.k.t === 'orb') {
        const m = /^rotor_(\d+)$/.exec(part.obj.userData.partId || '');
        if (!m) continue;
        const idx = Math.max(0, Number(m[1]) - 1);
        const housing = this.parts.filter((p) => p.obj.userData.partId === `rotor_housing_${m[1]}` || p.obj.userData.partId === 'rotor_housing');
        const plug = this.parts.find((p) => new RegExp(`^spark_plug_(leading|trailing)_${m[1]}$`).test(p.obj.userData.partId || ''));
        const hb = housing.length ? boxOf(housing) : boxOf([part]);
        const hc = centerOf(hb);
        const hs = sizeOf(hb);
        const plugDir = plug ? Math.sign(centerOf(boxOf([plug])).y - hc.y) || 1 : 1;
        const ry = Math.max(0.018, hs.y * 0.36);
        const rx = Math.max(0.02, hs.x * 0.42);
        const geo = new THREE.SphereGeometry(1, 14, 10);
        geo.scale(rx, ry * 0.45, Math.max(0.024, hs.z * 0.22));
        const mat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(hc.x, hc.y + plugDir * hs.y * 0.30, hc.z);
        mesh.visible = false;
        mesh.raycast = () => {};
        root.add(mesh);
        const c = this.cyl[idx];
        this.flames.push({ mesh, cyl: idx, fire: c && typeof c.fire === 'number' ? c.fire : null });
      }
    }
  }

  _buildExhaustFlames(root) {
    const out = [];
    if (!root || !this.parts.length) return out;
    let outlets = [];
    // 1. Höchste Priorität: explizit hinterlegte Endrohr-/Turbinen-Outlets (z. B. exhaustSystem, silencer_tune, exhaust_stubs, retroTurbo)
    const explicitParts = this.parts.filter((p) => Array.isArray(p.obj.userData.exhaustOutlets) && p.obj.userData.exhaustOutlets.length);
    if (explicitParts.length) {
      let maxPrio = -Infinity;
      for (const p of explicitParts) {
        for (const o of p.obj.userData.exhaustOutlets) maxPrio = Math.max(maxPrio, o.priority || 0);
      }
      for (const p of explicitParts) {
        for (const o of p.obj.userData.exhaustOutlets) {
          if ((o.priority || 0) !== maxPrio) continue;
          outlets.push({
            p: new THREE.Vector3().fromArray(o.p),
            dir: new THREE.Vector3().fromArray(o.dir).normalize(),
            r: o.r,
            explode: p.explode.clone()
          });
        }
      }
    }
    // 2. Fallback für Serien-2-Takt-Schalldämpfer: Richtung relativ zur eigenen Resonanzbirne
    if (!outlets.length) {
      const silencers = bySuffix(this.parts, 'silencer');
      if (silencers.length) {
        const allChambers = this.parts.filter((p) => /^expansion_chamber(_\d+)?$/.test(p.obj.userData.partId || ''));
        const coreFrom = centerOf(boxOf(this.parts));
        for (const [suffix, parts] of silencers) {
          const ownChamber = this.parts.filter((p) => p.obj.userData.partId === `expansion_chamber${suffix}`);
          const fromParts = ownChamber.length ? ownChamber : allChambers;
          const from = fromParts.length ? centerOf(boxOf(fromParts)) : coreFrom;
          const b = boxOf(parts);
          const c = centerOf(b);
          const sz = sizeOf(b);
          const axes = [[sz.x, AXIS_X], [sz.y, AXIS_Y], [sz.z, AXIS_Z]].sort((a, d) => d[0] - a[0]);
          const dir = axes[0][1].clone();
          if (c.clone().sub(from).dot(dir) < 0) dir.negate();
          const half = Math.max(sz.x, sz.y, sz.z) * 0.5;
          const r = THREE.MathUtils.clamp(Math.min(sz.x, sz.y, sz.z) * 0.35, 0.012, 0.045);
          outlets.push({ p: c.clone().addScaledVector(dir, half), dir, r, explode: parts[0].explode.clone() });
        }
      }
    }
    // 3. Allgemeiner Fallback: exhaustOutlets() (inkl. Sammelring für Sternmotoren)
    if (!outlets.length) {
      try {
        outlets = exhaustOutlets(this);
      } catch (_err) {
        outlets = [];
      }
    }
    for (const o of outlets.slice(0, 12)) {
      if (!o || !o.p || !o.dir) continue;
      const r = THREE.MathUtils.clamp(o.r || 0.025, 0.012, 0.05);
      const len = r * 7.5;
      const outerGeo = new THREE.ConeGeometry(r * 0.95, len, 12, 1, true);
      outerGeo.translate(0, len * 0.5, 0);
      const outerMat = new THREE.MeshBasicMaterial({ color: 0xff8a24, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const outer = new THREE.Mesh(outerGeo, outerMat);
      outer.raycast = () => {};

      const innerGeo = new THREE.ConeGeometry(r * 0.48, len * 0.58, 10, 1, true);
      innerGeo.translate(0, len * 0.29, 0);
      const innerMat = new THREE.MeshBasicMaterial({ color: 0xbfdbfe, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.raycast = () => {};

      const group = new THREE.Group();
      group.position.copy(o.p);
      group.quaternion.setFromUnitVectors(AXIS_Y, o.dir.clone().normalize());
      group.visible = false;
      group.add(outer, inner);
      root.add(group);
      out.push({
        group,
        outer,
        inner,
        basePos: o.p.clone(),
        explode: o.explode ? o.explode.clone() : new THREE.Vector3()
      });
    }
    return out;
  }

  setTransparent(on) {
    this.transparent = on;
    for (const m of this.housingMats) {
      m.transparent = on;
      m.opacity = on ? 0.22 : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    }
  }

  // deg: fortlaufender Kurbelwinkel, explode 0..1, throttle 0..1, spin: Laderwinkel (rad), + Live-Telemetrie für Nebenaggregate/Anbauteile
  pose(deg, {
    explode = 0,
    throttle = 0,
    spin = 0,
    fanAngle = 0,
    driveAngle = 0,
    starter = 0,
    starterAngle = 0,
    boostNorm = 0,
    bovPulse = 0,
    wastegateOpen = 0,
    exhaustValve = 0,
    exhaustFlow = 0,
    fuelPressureNorm = 0
  } = {}) {
    this._lastPoseDeg = deg;
    const cr = deg * RAD;
    for (const { obj, k, pos, quat, scale, explode: ex } of this.parts) {
      obj.position.copy(pos);
      if (k) {
        const c = this.cyl[k.c];
        switch (k.t) {
          case 'rot':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, k.a === 'Y' ? AXIS_Y : AXIS_X), -cr * k.r));
            break;
          case 'pis':
          case 'rod': {
            const [h, ph] = sliderCrank(c, deg);
            const [h0, ph0] = this.ref[k.c];
            const d = (h - h0) * 0.001;
            obj.position.y += Math.sin(c.b) * d;
            obj.position.z += Math.cos(c.b) * d;
            if (k.t === 'rod') obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(AXIS_X, ph - ph0));
            break;
          }
          case 'val':
            obj.position.add(v.set(0, 0, -k.l * valveLift(deg, k, c.fire)).applyQuaternion(quat));
            break;
          case 'spr':
            obj.scale.z = scale.z * (1 - k.l * valveLift(deg, k, c.fire));
            break;
          case 'spr_sl':
            obj.scale.z = scale.z * Math.max(0.35, 1 - (k.l || 0.42) * throttle);
            break;
          case 'rock':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, k.a === 'Y' ? AXIS_Y : AXIS_X), k.l * valveLift(deg, k, c.fire)));
            break;
          case 'orb': {
            // Wankelläufer: Mittelpunkt auf dem Exzenter, Eigendrehung 1/3
            const a = cr + k.T;
            obj.position.y += (Math.sin(a) - Math.sin(k.T)) * k.e;
            obj.position.z += (Math.cos(a) - Math.cos(k.T)) * k.e;
            obj.quaternion.copy(q.setFromAxisAngle(AXIS_X, -cr / 3)).premultiply(quat);
            break;
          }
          case 'thr':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, AXIS_X), throttle * 75 * RAD));
            break;
          case 'sl':
            obj.position.add(v.set(0, 0, k.l * throttle).applyQuaternion(quat));
            break;
          case 'spin':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, AXIS_X), spin));
            break;
          case 'fan':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, AXIS_X), fanAngle * (k.r || 1)));
            break;
          case 'drive':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, AXIS_X), -driveAngle * (k.r || 1)));
            break;
          case 'starter':
            obj.position.x += (k.l || 0.016) * starter;
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(AXIS_X, starterAngle * (k.r || 6)));
            break;
          case 'vtg':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, AXIS_X), (0.25 + 0.55 * boostNorm - 0.2 * throttle) * 0.45));
            break;
          case 'bov':
            obj.position.add(v.set(0, 0, (k.l || 0.008) * bovPulse).applyQuaternion(quat));
            break;
          case 'wg':
            obj.position.add(v.set(0, 0, (k.l || 0.007) * wastegateOpen).applyQuaternion(quat));
            break;
          case 'exv':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(axisFromK(k, AXIS_Z), 0.15 + 1.2 * exhaustValve));
            break;
          case 'flap':
            obj.quaternion.copy(quat).multiply(
              q.setFromAxisAngle(axisFromK(k, AXIS_Y), Math.min(1.25, exhaustFlow * 1.15) + Math.sin(deg * RAD * 2) * 0.04 * exhaustFlow)
            );
            break;
          case 'gauge':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(AXIS_Z, -2.1 + Math.max(0, Math.min(1, fuelPressureNorm)) * 4.2));
            break;
          default:
        }
      }
      if (explode > 0.001) obj.position.addScaledVector(ex, explode);
    }
    for (const f of this.exhaustFlames || []) {
      if (f.basePos && f.explode) f.group.position.copy(f.basePos).addScaledVector(f.explode, explode);
    }
  }

  // Gehäuse einfärben, wenn der Block Schaden genommen hat
  setBlockHealth(hp) {
    for (const m of this.housingMats) {
      if (hp >= 65 && this.hotMats.includes(m)) continue;
      m.emissive.setHex(hp < 30 ? 0xef4444 : 0xf59e0b);
      m.emissiveIntensity = hp < 30 ? 0.32 : hp < 65 ? 0.18 : 0;
    }
  }

  // Zündblitze, Auspuffflammen und glühende Abgasteile
  glow(cylinderStates, headerGlow, showFlames, firingOffsetsDeg = null, exhaustFlame = 0) {
    const cycle = (this.info.meta && this.info.meta.cycle) || 720;
    const angDist = (a, b) => {
      const d = Math.abs((((a - b) % cycle) + cycle) % cycle);
      return Math.min(d, cycle - d);
    };
    const matchState = (f) => {
      if (!Array.isArray(cylinderStates) || !cylinderStates.length) return null;
      if (typeof f.fire === 'number') {
        const hasFireOffsets = cylinderStates.every((s) => s && typeof s.fireOffsetDeg === 'number');
        const hasArgOffsets = Array.isArray(firingOffsetsDeg) && firingOffsetsDeg.length === cylinderStates.length;
        const hasPhase =
          typeof this._lastPoseDeg === 'number' &&
          cylinderStates.every((s) => s && typeof s.phaseDeg === 'number');
        if (hasFireOffsets || hasArgOffsets || hasPhase) {
          const target = hasPhase && !hasFireOffsets && !hasArgOffsets
            ? (((this._lastPoseDeg - f.fire) % cycle) + cycle) % cycle
            : f.fire;
          let bestIdx = -1;
          let bestDist = Infinity;
          for (let i = 0; i < cylinderStates.length; i++) {
            const val = hasFireOffsets
              ? cylinderStates[i].fireOffsetDeg
              : hasArgOffsets
                ? firingOffsetsDeg[i]
                : cylinderStates[i].phaseDeg;
            const d = angDist(val, target);
            if (d < bestDist - 1e-6 || (Math.abs(d - bestDist) <= 1e-6 && i === f.cyl)) {
              bestDist = d;
              bestIdx = i;
            }
          }
          if (bestIdx >= 0) return cylinderStates[bestIdx];
        }
      }
      return cylinderStates[f.cyl] || null;
    };
    for (const f of this.flames) {
      const st = matchState(f);
      const i = showFlames && st ? Math.min(0.95, st.flameIntensity || 0) : 0;
      f.mesh.visible = i > 0.02;
      f.mesh.material.opacity = i;
    }
    const g = Math.max(0, Math.min(1, headerGlow || 0));
    for (const m of this.hotMats) {
      m.emissive.setRGB(g, g * 0.3, g * 0.03);
      m.emissiveIntensity = g * 1.6;
    }
    const ef = showFlames ? Math.max(0, Math.min(1, exhaustFlame || 0)) : 0;
    const flicker = 0.8 + 0.38 * Math.abs(Math.sin((this._lastPoseDeg || 0) * 0.37));
    for (const f of this.exhaustFlames || []) {
      const vis = ef > 0.08;
      f.group.visible = vis;
      if (vis) {
        f.group.scale.set(0.65 + ef * 0.65, (0.55 + ef * 1.1) * flicker, 0.65 + ef * 0.65);
        f.outer.material.opacity = Math.min(0.92, ef * 0.9);
        f.inner.material.opacity = Math.min(0.95, ef * 0.85);
      }
    }
  }
}
