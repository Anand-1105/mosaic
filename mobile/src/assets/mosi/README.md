# Mosi Mascot Rive Asset Slot

This directory holds the Rive runtime asset slot for **Mosi**, the Mosaic SmartCare AI wellness companion (organic water droplet + leaf silhouette).

## Current Status

- **Placeholder Active**: No binary `mosi.riv` file is bundled yet. `<Mosi />` explicitly uses `MosiVectorFallback` (Reanimated + `react-native-svg`) for all 10 interactive states.

## Replacement Path

1. Export the production Rive file to `mobile/src/assets/mosi/mosi.riv` with:
   - Artboard: `Mosi`
   - State Machine: `MosiStateMachine`
   - Number input `stateIndex` (0–9) or Trigger inputs matching `MosiState`:
     `idle`, `greeting`, `waving`, `thinking`, `listening`, `responding`, `celebrating`, `scanning`, `confused`, `encouraging`.
2. Install the native Rive runtime in a custom Expo Dev Client build:
   ```bash
   npx expo install rive-react-native
   ```
3. Update `MOSI_RIVE_ASSET_CONFIG.hasBundledRiveAsset` to `true` and pass `riveSource: require('./mosi.riv')` in `mosiPlaceholderAsset.ts`.
4. `<Mosi />` will automatically mount the Rive runtime while keeping `MosiVectorFallback` as an error/Expo-Go fallback.
