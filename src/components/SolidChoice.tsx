import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

// Answers that name a solid get its picture (owner, 2027-01-01, e1.n37:019). The shapes match
// solid() in scripts/dev-draft-figures.mjs, so they look like the ones in the question figures.
const INK = '#29345d';
const edge = `stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;
const poly = (points: string, fill: string) => `<polygon points="${points}" fill="${fill}" ${edge}/>`;
const cube = poly('12,24 28,10 70,10 54,24', '#cfe0f8') + poly('54,24 70,10 70,46 54,60', '#6f98d0') + poly('12,24 54,24 54,60 12,60', '#8fb8ee');
const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4" fill="#fff"/>`;
const SHAPES: Record<string, string> = {
  'はこの かたち': cube,
  'サイコロ': cube + dot(23, 33) + dot(33, 42) + dot(43, 51),
  'つつの かたち': `<path d="M18 16v40a22 9 0 0 0 44 0v-40" fill="#a9d99a" ${edge}/><ellipse cx="40" cy="16" rx="22" ry="9" fill="#d5efcd" ${edge}/>`,
  'ボールの かたち': `<circle cx="40" cy="36" r="28" fill="#8fb8ee" ${edge}/><ellipse cx="31" cy="25" rx="9" ry="6" fill="#fff" opacity="0.8"/>`,
};

export const isSolidChoices = (choices?: readonly string[]) => Boolean(choices?.length && choices.every(choice => choice in SHAPES));

export default function SolidChoice({ name }: { name: string }) {
  return <View accessible={false} style={{ width: 72, height: 63 }}>
    <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 70">${SHAPES[name]}</svg>`} width="100%" height="100%"/>
  </View>;
}
