// An error while drawing would leave the whole screen white (C75). The game says so instead,
// and starts again from the title.
import { Component, createElement, type ComponentType, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

class Guard extends Component<{ children: ReactNode }, { failed: boolean; run: number }> {
  state = { failed: false, run: 0 };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return createElement(View, { key: this.state.run, style: styles.full }, this.props.children);
    return createElement(View, { style: [styles.full, styles.notice] },
      createElement(Text, { style: styles.text }, 'うまく ひらけなかったよ。\nアプリを あたらしくしてね。'),
      createElement(Pressable, { accessibilityRole: 'button', style: styles.button,
        onPress: () => this.setState(({ run }) => ({ failed: false, run: run + 1 })) },
        createElement(Text, { style: styles.label }, 'はじめに もどる')));
  }
}

export const guarded = (Screen: ComponentType) => function Guarded() {
  return createElement(Guard, null, createElement(Screen));
};

const styles = StyleSheet.create({
  full: { flex: 1 },
  notice: { alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24, backgroundColor: '#f0edf6' },
  text: { color: '#232b56', fontSize: 20, fontWeight: '800', textAlign: 'center', lineHeight: 30 },
  button: { minHeight: 48, borderRadius: 12, backgroundColor: '#36488c', justifyContent: 'center', paddingHorizontal: 24 },
  label: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
