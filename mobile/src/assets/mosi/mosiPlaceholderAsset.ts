import type { MosiState } from '../../types/mosi';

export const MOSI_STATE_INDEX: Record<MosiState, number> = {
  idle: 0,
  greeting: 1,
  waving: 2,
  thinking: 3,
  listening: 4,
  responding: 5,
  celebrating: 6,
  scanning: 7,
  confused: 8,
  encouraging: 9,
};

export interface MosiRiveAssetContract {
  hasBundledRiveAsset: boolean;
  artboardName: string;
  stateMachineName: string;
  stateInputName: string;
  placeholderNote: string;
}

/**
 * Explicit placeholder asset contract for Mosi.
 * Replace `hasBundledRiveAsset` and wire `require('./mosi.riv')` once the .riv asset is exported.
 */
export const MOSI_RIVE_ASSET_CONFIG: MosiRiveAssetContract = {
  hasBundledRiveAsset: false,
  artboardName: 'Mosi',
  stateMachineName: 'MosiStateMachine',
  stateInputName: 'stateIndex',
  placeholderNote: 'Using Reanimated + SVG vector implementation until production mosi.riv is supplied.',
};
