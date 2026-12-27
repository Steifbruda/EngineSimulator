// Katalog aller 3D-Fahrzeuge der Testfahrt inkl. automatischer Zuordnung zum Motor-Preset.

export const VEHICLES = [
  {
    id: 'sportwagen',
    name: 'Sportwagen',
    category: 'Sportwagen',
    file: './assets/models/vehicles/sportwagen.glb',
    fallbackMassKg: 1420,
    wheelRadius: 0.32,
    aeroCdA: 0.44,
    rollingResN: 150,
    tireMu: 1.18,
    downforceK: 0.22,
    isBike: false
  },
  {
    id: 'supersportwagen',
    name: 'Supersportwagen',
    category: 'Supersportwagen',
    file: './assets/models/vehicles/supersportwagen.glb',
    fallbackMassKg: 1360,
    wheelRadius: 0.33,
    aeroCdA: 0.52,
    rollingResN: 145,
    tireMu: 1.32,
    downforceK: 0.52,
    isBike: false
  },
  {
    id: 'musclecar',
    name: 'Muscle Car',
    category: 'Muscle Car',
    file: './assets/models/vehicles/musclecar.glb',
    fallbackMassKg: 1680,
    wheelRadius: 0.34,
    aeroCdA: 0.56,
    rollingResN: 170,
    tireMu: 1.22,
    downforceK: 0.26,
    isBike: false
  },
  {
    id: 'coupe',
    name: 'Sport-Coupé',
    category: 'Coupé',
    file: './assets/models/vehicles/coupe.glb',
    fallbackMassKg: 1480,
    wheelRadius: 0.32,
    aeroCdA: 0.45,
    rollingResN: 152,
    tireMu: 1.18,
    downforceK: 0.22,
    isBike: false
  },
  {
    id: 'kompaktwagen',
    name: 'Kompaktsport',
    category: 'Kompaktklasse',
    file: './assets/models/vehicles/kompaktwagen.glb',
    fallbackMassKg: 1260,
    wheelRadius: 0.31,
    aeroCdA: 0.44,
    rollingResN: 135,
    tireMu: 1.12,
    downforceK: 0.14,
    isBike: false
  },
  {
    id: 'limousine',
    name: 'Sportlimousine',
    category: 'Limousine',
    file: './assets/models/vehicles/limousine.glb',
    fallbackMassKg: 1650,
    wheelRadius: 0.33,
    aeroCdA: 0.50,
    rollingResN: 165,
    tireMu: 1.16,
    downforceK: 0.18,
    isBike: false
  },
  {
    id: 'klassiker',
    name: 'Klassiker GT',
    category: 'Klassiker',
    file: './assets/models/vehicles/klassiker.glb',
    fallbackMassKg: 1220,
    wheelRadius: 0.32,
    aeroCdA: 0.52,
    rollingResN: 135,
    tireMu: 1.08,
    downforceK: 0.10,
    isBike: false
  },
  {
    id: 'suv',
    name: 'Performance-SUV',
    category: 'SUV',
    file: './assets/models/vehicles/suv.glb',
    fallbackMassKg: 2150,
    wheelRadius: 0.38,
    aeroCdA: 0.82,
    rollingResN: 220,
    tireMu: 1.08,
    downforceK: 0.08,
    isBike: false
  },
  {
    id: 'pickup',
    name: 'Heavy-Duty Pickup',
    category: 'Pickup',
    file: './assets/models/vehicles/pickup.glb',
    fallbackMassKg: 2850,
    wheelRadius: 0.42,
    aeroCdA: 1.05,
    rollingResN: 265,
    tireMu: 1.04,
    downforceK: 0.08,
    isBike: false
  },
  {
    id: 'lkw',
    name: 'Schwerlast-LKW',
    category: 'Nutzfahrzeug',
    file: './assets/models/vehicles/lkw.glb',
    fallbackMassKg: 7500,
    wheelRadius: 0.50,
    aeroCdA: 1.55,
    rollingResN: 520,
    tireMu: 0.92,
    downforceK: 0.0,
    isBike: false
  },
  {
    id: 'motorrad',
    name: 'Superbike / Motorrad',
    category: 'Zweirad',
    file: './assets/models/vehicles/motorrad.glb',
    fallbackMassKg: 205,
    wheelRadius: 0.30,
    aeroCdA: 0.22,
    rollingResN: 42,
    tireMu: 1.16,
    downforceK: 0.05,
    isBike: true
  },
  {
    id: 'simson-s51',
    name: 'Simson S51 (Moped)',
    category: 'Zweirad / Moped',
    file: null,
    procedural: true,
    fallbackMassKg: 78,
    wheelRadius: 0.24,
    aeroCdA: 0.34,
    rollingResN: 32,
    tireMu: 0.96,
    downforceK: 0.02,
    isBike: true
  },
  {
    id: 'simson-schwalbe',
    name: 'Simson Schwalbe KR51/2',
    category: 'Zweirad / Roller',
    file: null,
    procedural: true,
    fallbackMassKg: 81,
    wheelRadius: 0.24,
    aeroCdA: 0.36,
    rollingResN: 34,
    tireMu: 0.96,
    downforceK: 0.02,
    isBike: true
  },
  {
    id: 'trabant-601',
    name: 'Trabant 601 (Sachsenring)',
    category: 'Klassiker / DDR',
    file: null,
    procedural: true,
    fallbackMassKg: 615,
    wheelRadius: 0.285,
    aeroCdA: 0.68,
    rollingResN: 105,
    tireMu: 0.96,
    downforceK: 0.04,
    isBike: false
  },
  {
    id: 'bierkasten-moped',
    name: 'Bierkasten-Moped (Fun-Kart)',
    category: 'Fun / Kart',
    file: null,
    procedural: true,
    fallbackMassKg: 65,
    wheelRadius: 0.20,
    aeroCdA: 0.28,
    rollingResN: 24,
    tireMu: 1.05,
    downforceK: 0.02,
    isBike: false
  },
  {
    id: 'monstertruck',
    name: 'Monstertruck (Fun-Truck)',
    category: 'Fun / Offroad',
    file: null,
    procedural: true,
    fallbackMassKg: 3400,
    wheelRadius: 0.62,
    aeroCdA: 1.40,
    rollingResN: 340,
    tireMu: 1.12,
    downforceK: 0.04,
    isBike: false
  },
  {
    id: 'simulator-coupe',
    name: 'Simulator-Coupé (Baugruppen)',
    category: 'Serien-Studie',
    file: './assets/models/car.glb',
    fallbackMassKg: 1420,
    wheelRadius: 0.32,
    aeroCdA: 0.44,
    rollingResN: 150,
    tireMu: 1.15,
    downforceK: 0.18,
    isBike: false
  }
];

export const LEGACY_VEHICLE_ID = 'simulator-coupe';
export const DEFAULT_VEHICLE_ID = 'sportwagen';

const BY_ID = new Map(VEHICLES.map((v) => [v.id, v]));

// Explizite Zuordnung aller Serien-Presets zum optisch passenden Fahrzeug
const PRESET_VEHICLE_MAP = {
  // Motorrad / Zweitakt / Leichtbau
  'single-450': 'motorrad',
  '2t-250-single': 'motorrad',
  '2t-500-twin': 'motorrad',
  '2t-750-triple': 'motorrad',
  '2t-50-moped': 'simson-s51',
  'simson-s51-m541': 'simson-s51',
  'simson-bb130': 'simson-s51',
  'simson-schwalbe-kr51': 'simson-schwalbe',
  'trabant-601': 'trabant-601',
  '2t-125-kart': 'bierkasten-moped',
  '2t-500-v4-gp': 'motorrad',
  'airsal-88-minarelli': 'motorrad',
  'i4-1000-superbike': 'motorrad',
  'v2-90-ltwin': 'motorrad',

  // Schwerlast & Pickup
  'r6-truck-diesel': 'lkw',
  'v8-diesel-hd': 'pickup',
  'cummins-59-6bt': 'pickup',

  // Diesel-Limousine / SUV
  'v6-tdi': 'limousine',
  'r6-30-triturbo-diesel': 'limousine',

  // Kompaktsport
  'i3-10-turbo': 'kompaktwagen',
  'i4-16-vtec': 'kompaktwagen',
  'honda-k20a2': 'kompaktwagen',
  'vw-vr6-28-aaa': 'kompaktwagen',
  'vw-20-tfsi-ea888': 'kompaktwagen',
  'i4-diesel': 'kompaktwagen',
  'tdi-19-pd': 'kompaktwagen',
  'vw-19-tdi-alh': 'kompaktwagen',
  'vw-20-tdi-ea288': 'kompaktwagen',

  // Supersportwagen / Hypercar / Rennwagen
  'v8-flatplane': 'supersportwagen',
  'v10-supercar': 'supersportwagen',
  'v12-exotic': 'supersportwagen',
  'w12-60-tt': 'supersportwagen',
  'w16-80-quad': 'supersportwagen',
  'wankel-26b': 'supersportwagen',
  'v10-30-f1': 'supersportwagen',
  'v12-35-f1': 'supersportwagen',
  'ferrari-f140-63-v12': 'supersportwagen',

  // Muscle Car / Hubraumstarke V8/V10
  'v8-crossplane': 'musclecar',
  'v8-62-supercharged': 'musclecar',
  'v10-84-viper': 'musclecar',
  'v8-40-biturbo': 'musclecar',
  'mercedes-m156-62': 'musclecar',

  // Sport-Coupé
  'i6-classic': 'coupe',
  'i6-32-na-itb': 'coupe',
  'toyota-2jz-gte': 'coupe',
  'nissan-rb26dett': 'coupe',
  'bmw-s54b32': 'coupe',
  'bmw-s65b40': 'coupe',
  'bmw-b58b30': 'coupe',
  'v6-tt': 'coupe',

  // Klassiker / Sternmotoren
  'v6-32-busso': 'klassiker',
  'radial-5': 'klassiker',
  'radial-7': 'klassiker',
  'radial-9': 'klassiker',

  // Sportwagen & Rallye/Boxer/Wankel
  'i4-sport': 'sportwagen',
  'boxer-4': 'sportwagen',
  'boxer-6': 'sportwagen',
  'boxer-6-turbo': 'sportwagen',
  'porsche-991-gt3-40': 'sportwagen',
  'wankel-13b': 'sportwagen',
  'wankel-20b-3rotor': 'sportwagen',
  'honda-f20c': 'sportwagen',
  'subaru-ej257': 'sportwagen',
  'mitsubishi-4g63t': 'sportwagen',
  'i4-20-wrc': 'sportwagen',
  'i5-turbo': 'sportwagen',
  'audi-25-tfsi-daza': 'sportwagen'
};

export function getVehicleById(id) {
  return BY_ID.get(id) || BY_ID.get(DEFAULT_VEHICLE_ID) || BY_ID.get(LEGACY_VEHICLE_ID);
}

// Ordnet ein beliebiges Motor-Preset (inkl. Motorenbauer-Eigenbau) einem Fahrzeug zu
export function vehicleForPreset(preset) {
  if (!preset) return getVehicleById(DEFAULT_VEHICLE_ID);
  const direct = PRESET_VEHICLE_MAP[preset.id];
  if (direct) return getVehicleById(direct);

  const cyl = preset.cylinders || 4;
  const bore = preset.boreMm || 86;
  const stroke = preset.strokeMm || 86;
  const cc = Math.PI * (bore / 20) ** 2 * (stroke / 10) * cyl;

  const isDiesel = preset.fuelType === 'diesel' || preset.combustionMode === 'diesel';
  if (preset.type === 'rotary') return getVehicleById(cyl >= 4 ? 'supersportwagen' : 'sportwagen');
  if ((preset.isTwoStroke && !isDiesel && cc < 1000) || (cc < 1300 && cyl <= 2 && !isDiesel)) return getVehicleById('motorrad');
  if (preset.type === 'radial') return getVehicleById('klassiker');
  if (isDiesel) {
    if (cc > 8000) return getVehicleById('lkw');
    if (cc > 4500) return getVehicleById('pickup');
    if (cyl >= 6) return getVehicleById('limousine');
    return getVehicleById('suv');
  }
  if (cyl >= 10) return getVehicleById('supersportwagen');
  if (preset.type === 'v' && cyl === 8 && cc >= 4800) return getVehicleById('musclecar');
  if (cyl >= 6) return getVehicleById('coupe');
  if (cc < 1800) return getVehicleById('kompaktwagen');
  return getVehicleById('sportwagen');
}
