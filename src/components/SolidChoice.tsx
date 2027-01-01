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
  'つつの かたち': `<path d="M18 16v40a22 9 0 0 0 44 0v-40" fill="#a9d99a" ${edge}/><path d="M47 25v39q9-2 14-7v-40q-5 6-14 8z" fill="#4f8f52" opacity="0.55"/><path d="M24 24v36" stroke="#fff" stroke-width="5" opacity="0.6"/><ellipse cx="40" cy="16" rx="22" ry="9" fill="#d5efcd" ${edge}/>`,
  'ボールの かたち': `<ellipse cx="40" cy="63" rx="24" ry="5" fill="#b9c2d8"/><circle cx="40" cy="36" r="28" fill="#5f86c4" ${edge}/><circle cx="36" cy="32" r="21" fill="#8fb8ee"/><circle cx="33" cy="28" r="13" fill="#b9d6f7"/><ellipse cx="30" cy="24" rx="7" ry="5" fill="#fff"/>`,
};

export const isSolidChoices = (choices?: readonly string[]) => Boolean(choices?.length && choices.every(choice => choice in SHAPES));

export default function SolidChoice({ name }: { name: string }) {
  return <View accessible={false} style={{ width: 72, height: 63 }}>
    <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 70">${SHAPES[name]}</svg>`} width="100%" height="100%"/>
  </View>;
}
