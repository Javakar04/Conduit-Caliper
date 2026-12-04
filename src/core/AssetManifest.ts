export type AssetCategory =
  | 'ui'
  | 'backgrounds'
  | 'caliper'
  | 'components'
  | 'effects';

export interface AssetEntry {
  id: string;
  label: string;
  category: AssetCategory;
  path: string;
}

export const ASSET_MANIFEST: readonly AssetEntry[] = [
  // UI & Title
  { id: 'logo', label: 'Game Logo Emblem', category: 'ui', path: './assets/ui/logo-conduit-caliper.svg' },
  { id: 'titleBackdrop', label: 'Title Screen Backdrop', category: 'ui', path: './assets/ui/title-backdrop.svg' },

  // 5-Level Backgrounds
  { id: 'bgLevel1', label: 'L1: Calibration Trench', category: 'backgrounds', path: './assets/backgrounds/bg-level1-trench.svg' },
  { id: 'bgLevel2', label: 'L2: Dual-Bus Relay', category: 'backgrounds', path: './assets/backgrounds/bg-level2-dualbus.svg' },
  { id: 'bgLevel3', label: 'L3: Surge Harmonics', category: 'backgrounds', path: './assets/backgrounds/bg-level3-harmonics.svg' },
  { id: 'bgLevel4', label: 'L4: Shielded Trench', category: 'backgrounds', path: './assets/backgrounds/bg-level4-shielded.svg' },
  { id: 'bgLevel5', label: 'L5: Mainframe Core Coupler', category: 'backgrounds', path: './assets/backgrounds/bg-level5-mainframe.svg' },

  // Plasma-Conduit Caliper Parts
  { id: 'caliperBeam', label: 'Caliper Main Scale Beam', category: 'caliper', path: './assets/caliper/caliper-beam.svg' },
  { id: 'caliperJawFixed', label: 'Caliper Fixed Jaw', category: 'caliper', path: './assets/caliper/caliper-jaw-fixed.svg' },
  { id: 'caliperJawMovable', label: 'Caliper Vernier Jaw', category: 'caliper', path: './assets/caliper/caliper-jaw-movable.svg' },

  // 6 Component Variations
  { id: 'conduitStandard', label: 'Mk-I Standard Plasma Conduit', category: 'components', path: './assets/components/conduit-standard.svg' },
  { id: 'conduitArmored', label: 'Mk-II Titanium Armored Conduit', category: 'components', path: './assets/components/conduit-armored.svg' },
  { id: 'conduitHarmonic', label: 'Mk-III Harmonic Surge Conduit', category: 'components', path: './assets/components/conduit-harmonic.svg' },
  { id: 'conduitCryo', label: 'Mk-IV Cryo Superconductor', category: 'components', path: './assets/components/conduit-cryo.svg' },
  { id: 'conduitCore', label: 'Mk-V Mainframe Core Coupler', category: 'components', path: './assets/components/conduit-core.svg' },
  { id: 'relayJunction', label: 'Substation Relay Junction', category: 'components', path: './assets/components/relay-junction.svg' },

  // Measurement Indicators & Hazards
  { id: 'indicatorTolerance', label: 'Tolerance Bracket Ring', category: 'effects', path: './assets/effects/indicator-tolerance-ring.svg' },
  { id: 'hazardArcPylon', label: 'Energized Arc Pylon', category: 'effects', path: './assets/effects/hazard-arc-pylon.svg' },
  { id: 'effectPlasmaLeak', label: 'Plasma Leak Discharge', category: 'effects', path: './assets/effects/effect-plasma-leak.svg' },
  { id: 'effectArcOverload', label: 'Arc Overload Burst', category: 'effects', path: './assets/effects/effect-arc-overload.svg' },
] as const;
