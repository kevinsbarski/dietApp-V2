import { Platform } from 'react-native';

import { LIQUID_GLASS } from './glass';

type SwiftUI = typeof import('@expo/ui/swift-ui');
type Modifiers = typeof import('@expo/ui/swift-ui/modifiers');

/**
 * SwiftUI views (`@expo/ui/swift-ui`) for the controls iOS 26 draws natively in Liquid Glass:
 * `.glass` / `.glassProminent` buttons, the segmented picker, numeric text transitions.
 * Loaded lazily and only on iOS 26+, so other platforms keep the React Native versions.
 */
export const swiftUI: { ui: SwiftUI; m: Modifiers } | null = (() => {
  if (Platform.OS !== 'ios' || !LIQUID_GLASS) return null;
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    return { ui: require('@expo/ui/swift-ui') as SwiftUI, m: require('@expo/ui/swift-ui/modifiers') as Modifiers };
    /* eslint-enable @typescript-eslint/no-require-imports */
  } catch {
    return null;
  }
})();
