import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { noticesOn } from '../domain/appSettings';
import { useAppSettings } from '../domain/appSettingsLoad';

// Shown only while there is a notice. Words only: nothing here leads out of the game.
export default function NoticeButton() {
  const notices = noticesOn(useAppSettings());
  const [open, setOpen] = useState(false);
  if (!notices.length) return null;
  return (<>
    <Pressable testID="notice-open" accessibilityRole="button" onPress={() => setOpen(true)} style={styles.button}>
      <Text style={styles.buttonText}>おしらせ {notices.length}</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.shade}>
        <View style={styles.panel}>
          <ScrollView>
            {notices.map(notice => <View key={notice.id} style={styles.notice}>
              <Text style={styles.title}>{notice.title}</Text>
              <Text style={styles.body}>{notice.body}</Text>
            </View>)}
          </ScrollView>
          <Pressable testID="notice-close" accessibilityRole="button" onPress={() => setOpen(false)} style={styles.close}>
            <Text style={styles.closeText}>とじる</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  </>);
}

const styles = StyleSheet.create({
  button: { backgroundColor: '#f2d48a', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, minHeight: 32, justifyContent: 'center' },
  buttonText: { color: '#283653', fontSize: 13, fontWeight: '800' },
  shade: { flex: 1, backgroundColor: 'rgba(8,16,36,0.7)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  panel: { backgroundColor: '#fff', borderRadius: 16, padding: 16, width: '100%', maxWidth: 420, maxHeight: '80%', gap: 12 },
  notice: { gap: 6, marginBottom: 16 },
  title: { color: '#27335c', fontSize: 18, fontWeight: '800' },
  body: { color: '#27335c', fontSize: 16, lineHeight: 26 },
  close: { alignSelf: 'center', backgroundColor: '#27335c', borderRadius: 10, paddingHorizontal: 28, minHeight: 44, justifyContent: 'center' },
  closeText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
