// Phone and PC are judged apart: OK, 直し or 未確認, and only the chosen one is coloured.
import type { Device, DeviceResult, DeviceStates } from '../domain/questionChecks';
export type { Device, DeviceResult, DeviceStates };
export const DEVICE_NAMES: Record<Device, string> = { phone: 'スマホ', pc: 'PC' };
const CHOICES = [['ok', 'OK', '#1b7a43'], ['fix', '直し', '#b83224'], ['none', '未確認', '#4a5568']] as const;

export default function DeviceChoices({ state, busy, onPick }: {
  state: DeviceStates; busy: boolean; onPick: (device: Device, result: DeviceResult) => void;
}) {
  return <div style={{ display: 'grid', gap: 6, flex: '1 1 100%' }}>
    {(['phone', 'pc'] as const).map(device => <div key={device} role="radiogroup" aria-label={DEVICE_NAMES[device]} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <strong style={{ width: 56 }}>{DEVICE_NAMES[device]}</strong>
      {CHOICES.map(([value, label, color]) => { const chosen = state[device] === value;
        return <button key={value} type="button" role="radio" aria-checked={chosen} disabled={busy}
          onClick={() => { if (!chosen) onPick(device, value); }}
          style={{ flex: 1, minHeight: 40, borderRadius: 10, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.45 : 1, touchAction: 'manipulation', fontSize: 15, border: '2px solid ' + (chosen ? color : '#aab6cc'),
            background: chosen ? color : '#fff', color: chosen ? '#fff' : '#172846', fontWeight: chosen ? 700 : 400 }}>{chosen ? '✓ ' : ''}{label}</button>; })}
    </div>)}
  </div>;
}
