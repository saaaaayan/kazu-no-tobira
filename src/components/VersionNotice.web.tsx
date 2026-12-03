import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BUILD_VERSION } from '../buildVersion';
import { RELEASE_VERSION } from '../releaseVersion';

type PublishedVersion = { version?: unknown };

// Prototype builds stamp the commit via the Expo environment; production uses BUILD_VERSION.
const currentVersion = process.env.EXPO_PUBLIC_KAZU_UI_PREVIEW_SHA || BUILD_VERSION;
const isCommit = (value: string) => /^[a-f0-9]{40}$/.test(value);

export default function VersionNotice() {
  const [publishedVersion, setPublishedVersion] = useState<string>();

  useEffect(() => {
    let active = true;
    async function checkForUpdate() {
      if (!isCommit(currentVersion)) return;
      try {
        const endpoint = new URL('version.json', new URL('.', window.location.href));
        endpoint.searchParams.set('check', String(Date.now()));
        const response = await fetch(endpoint.toString(), { cache: 'no-store' });
        if (!response.ok) return;
        const published = await response.json() as PublishedVersion;
        if (active && typeof published.version === 'string' && isCommit(published.version) && published.version !== currentVersion) {
          // Never interrupt an active exercise: this component is only mounted on
          // idle application screens. Guard against infinite reloads if CDN caches lag.
          const fresh = new URL(window.location.href);
          fresh.searchParams.set('release', published.version.slice(0, 12));
          const guard = 'kazu-refreshed-' + published.version;
          try {
            if (window.sessionStorage.getItem(guard) !== '1') {
              window.sessionStorage.setItem(guard, '1');
              window.location.replace(fresh.toString());
              return;
            }
          } catch {
            // In private / restricted browsing, keep the manual refresh button.
          }
          setPublishedVersion(published.version);
        }
      } catch {
        // A transient connection error should never block children's math practice.
      }
    }

    const onFocus = () => { void checkForUpdate(); };
    const onVisible = () => { if (!document.hidden) void checkForUpdate(); };
    void checkForUpdate();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(onFocus, 60_000);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.version} accessibilityLabel={`アプリのバージョン ${RELEASE_VERSION}`}>
        バージョン {RELEASE_VERSION}
      </Text>
      {publishedVersion && (
        <Pressable accessibilityRole="button" accessibilityLabel="新しいバージョンに更新"
          onPress={() => {
            const fresh = new URL(window.location.href);
            fresh.searchParams.set('release', publishedVersion.slice(0, 10));
            window.location.assign(fresh.toString());
          }} style={styles.updateButton}>
          <Text style={styles.updateText}>あたらしい バージョンが あるよ！ こうしんする</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  version: { color: '#d9e4f9', fontSize: 11, fontWeight: '600' },
  updateButton: { backgroundColor: '#f2d48a', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, minHeight: 38, justifyContent: 'center' },
  updateText: { color: '#283653', fontSize: 13, fontWeight: '800' },
});
