import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

// Who is playing, shown in the free middle of each screen's top row. There is no bar around the
// game any more (owner, 2027-01-02). The title screen has its own line with the name.
const PlayerName = createContext('');

export function PlayerNameProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState('');
  useEffect(() => {
    // Only a signed-in player's game, inside the account page, has a name to show.
    const signedIn = Platform.OS === 'web' && process.env.EXPO_PUBLIC_KAZU_LEARNER_AUTH === '1' && typeof window !== 'undefined'
      && window.location.origin === 'https://game.kazu-no-tobira.com' && window.parent !== window;
    if (!signedIn) return;
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.channel !== 'kazu-learner-account-v1' || event.data.action !== 'player-info') return;
      if (typeof event.data.nickname === 'string') setName(event.data.nickname);
    };
    window.addEventListener('message', receive);
    window.parent.postMessage({ channel: 'kazu-learner-account-v1', action: 'player-info' }, window.location.origin);
    return () => window.removeEventListener('message', receive);
  }, []);
  return <PlayerName.Provider value={name}>{children}</PlayerName.Provider>;
}

// Takes the room its neighbours leave, on two small lines where that is narrow. A longer name is
// cut short; the row does not get taller.
export function PlayerNameTag() {
  const name = useContext(PlayerName);
  return <View style={styles.slot}>
    {!!name && <Text testID="player-name-tag" numberOfLines={2} style={styles.name}>{name} の ぼうけん</Text>}
  </View>;
}

const styles = StyleSheet.create({
  slot: { flex: 1, minWidth: 64, alignSelf: 'center' },
  name: { color: '#344454', fontSize: 12, lineHeight: 15, fontWeight: '800', textAlign: 'center' },
});
