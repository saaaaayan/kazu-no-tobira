import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { fixedScreen, readScreenSize, screenViewport, subscribeScreenSize, type ScreenSize } from '../domain/screenSize';

// True only inside the player's frame: the administrator's pages keep the whole window.
const FixedScreen = createContext(false);

export function useScreenSizeChoice(): ScreenSize {
  return useSyncExternalStore(subscribeScreenSize, readScreenSize, () => 'fit');
}
export const useFixedScreen = () => useContext(FixedScreen);
// The room the game has: screens choose their layout by this, not by the window.
export function useGameViewport() {
  return screenViewport(useWindowDimensions(), useFixedScreen());
}

// The same two boxes either way, so changing the size keeps what is on screen.
export default function ScreenSizeFrame({ children }: { children: ReactNode }) {
  const fixed = useScreenSizeChoice() === 'fixed' && Platform.OS === 'web';
  return <FixedScreen.Provider value={fixed}>
    <View style={[styles.fill, fixed && styles.around]}>
      <View testID="screen-size-frame" style={[styles.fill, fixed && styles.phone]}>{children}</View>
    </View>
  </FixedScreen.Provider>;
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  around: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#050d1c' },
  phone: { width: '100%', maxWidth: fixedScreen.width, maxHeight: fixedScreen.height, overflow: 'hidden' },
});
