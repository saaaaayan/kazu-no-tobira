import { hasRuby, rubyReading } from '../domain/ruby';
import { ruby } from './Ruby';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { displayMathParts, shapeSvg } from '../domain/mathDisplayParts';
import { renderMathSvg } from '../domain/mathSvg';
import { followsSquare, plainArithmetic, plainLine, signBesideFigure } from '../domain/plainArithmetic';
import { isFormulaLine, questionLines, textEm } from '../domain/questionLines';

function Formula({ latex, fallback, fontSize, color, maxWidth }: {
  latex: string; fallback: string; fontSize: number; color?: TextStyle['color']; maxWidth: number;
}) {
  try {
    const drawing = renderMathSvg(latex);
    const naturalWidth = Math.ceil(drawing.width * fontSize);
    const fittedSize = Math.max(fontSize * 0.8, Math.min(fontSize, fontSize * maxWidth / naturalWidth));
    const width = Math.ceil(drawing.width * fittedSize);
    const height = Math.ceil(drawing.height * fittedSize);
    const svg = <SvgXml xml={drawing.xml} width={width} height={height} color={color} />;
    return width > maxWidth && Number.isFinite(maxWidth)
      ? <ScrollView horizontal style={{ maxWidth }} keyboardShouldPersistTaps="handled">{svg}</ScrollView>
      : svg;
  } catch {
    return <Text style={{ fontSize, color, maxWidth }}>{fallback}</Text>;
  }
}

export function MathDisplay({ latex }: { latex: string }) {
  const [width, setWidth] = useState<number | null>(null);
  const plain = plainArithmetic(latex);
  if (plain) return <View style={styles.display}><Text style={styles.equation}>{plain}</Text></View>;
  return <View style={styles.display}
    onLayout={({ nativeEvent }) => {
      if (nativeEvent.layout.width > 0) setWidth(nativeEvent.layout.width);
    }}>
    {width !== null && <Formula latex={latex} fallback={latex} fontSize={19} color="#233859" maxWidth={width} />}
  </View>;
}

// headline: a question's text. When it is a formula and then a sentence, the formula is the big one.
type MathTextProps = { value: string; style?: StyleProp<TextStyle>; prefix?: string; format?: boolean; headline?: boolean };

export function MathText({ value, style, prefix = '', format = true, headline = false }: MathTextProps) {
  const lines = questionLines(value);
  if (lines.length < 2) return <MathLine value={value} style={style} prefix={prefix} format={format}/>;
  const lead = headline && isFormulaLine(lines[0]);
  const size = StyleSheet.flatten(style)?.fontSize ?? 16;
  const smaller = Math.max(18, Math.round(size * 0.72));
  // The formula is large, gold and centred; the sentence under it is smaller, pale blue and lighter
  // (owner, 2027-01-01: the two must be told apart at a glance).
  return <View style={[styles.lines, lead && styles.leadLines]}>
    {lines.map((line, index) => <MathLine key={index} value={line} prefix={index ? '' : prefix} format={format}
      style={!lead ? style : [style, index ? [styles.sentence, { fontSize: smaller, lineHeight: Math.round(smaller * 1.5) }]
        : [styles.formulaLead, { fontSize: Math.round(size * 1.3), lineHeight: Math.round(size * 1.7) }]]}/>)}
  </View>;
}

function MathLine({ value, style, prefix = '', format = true }: MathTextProps) {
  // Text written with spaces between words breaks only at those spaces (web).
  if (/[ 　]/.test(value)) style=[style,{wordBreak:'keep-all',overflowWrap:'anywhere'} as TextStyle];
  // Leave room for the readings above the line.
  if (hasRuby(value)) style=[style,{lineHeight:Math.round((StyleSheet.flatten(style)?.fontSize??16)*1.9)}];
  const [width, setWidth] = useState(Infinity);
  const { color, fontSize: wanted = 16, marginTop, marginBottom, ...textStyle } = StyleSheet.flatten(style) ?? {};
  const parts=displayMathParts(value,format);
  // A formula on its own stays on one line: it is set smaller when it would not fit.
  const formula=isFormulaLine(value);
  if (!formula && !parts.some(part => part.kind !== 'text')) return <Text style={style}>{prefix}{ruby(value)}</Text>;
  const line=plainLine(parts);
  // Only prose and plain arithmetic: one ordinary text wraps like a sentence and
  // keeps the caller's font and alignment.
  // An equation such as 9 − 3 ＝ 6 does not break in the middle.
  if (!formula && line!==undefined) return <Text style={style}>{prefix}{ruby(line.replace(/ ([−＋×÷＝]) /g,'\u00a0$1\u00a0'))}</Text>;
  const centered=textStyle.textAlign==='center';
  const fontSize=formula && Number.isFinite(width)
    ? Math.max(Math.round(wanted*0.55), Math.min(wanted, Math.floor(width/(textEm(prefix+value)+1))))
    : wanted;
  if (fontSize<wanted) textStyle.lineHeight=Math.round(fontSize*1.45);
  let squareSide=Math.max(19,Math.round(fontSize));
  if (formula && fontSize<19) squareSide=Math.max(12,fontSize);
  const squareBorder=Math.max(2,Math.round(fontSize/10));

  // What stands together without a space, such as 「□は？」, is one group and is not cut.
  const groups: { nodes: ReactNode[]; em: number }[] = [{ nodes: [], em: 0 }];
  const last = () => groups[groups.length-1];
  const add = (node: ReactNode, em: number) => { last().nodes.push(node); last().em+=em; };
  const space = () => { if (!formula && last().nodes.length) groups.push({ nodes: [], em: 0 }); };
  parts.forEach((part,index)=>{
    if (part.kind==='square') add(<View key={index} testID="math-empty-square" accessible={false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{width:squareSide,height:squareSide,borderWidth:squareBorder,
        borderColor:color??'#29345d',borderRadius:2,
        alignSelf:'center',marginHorizontal:2,flexShrink:0}}/>, 1.2);
    else if (part.kind==='shape') add(<View key={index} testID="math-shape" accessible={false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{alignSelf:'center',marginHorizontal:2,flexShrink:0}}>
      <SvgXml xml={shapeSvg(part.text)} width={squareSide} height={squareSide} color={color??'#29345d'}/>
    </View>, 1.2);
    // One item per word, so the sentence continues beside a square or formula.
    else if (part.kind==='text') part.text.split(/(?<=[ 　])/).forEach((word,i)=>{
      if (!word) return;
      add(<Text key={index+'-'+i} accessible={false} style={[styles.prose,textStyle,{color,fontSize}]}>{ruby(word)}</Text>, textEm(word));
      if (/[ 　]$/.test(word)) space();
    });
    else {
      const sign=signBesideFigure(parts,index) ?? plainArithmetic(part.latex,followsSquare(parts,index));
      if (sign) add(<Text key={index} accessible={false} style={[styles.prose,textStyle,{color,fontSize}]}>{sign}</Text>, textEm(sign));
      else add(<View key={index} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Formula latex={part.latex} fallback={part.text} fontSize={fontSize} color={color} maxWidth={width}/>
      </View>, textEm(part.text));
    }
  });

  return <View accessible accessibilityLabel={prefix + rubyReading(value)}
    onLayout={({ nativeEvent }) => { if (nativeEvent.layout.width > 0) setWidth(nativeEvent.layout.width); }}
    style={[styles.line, centered && styles.centered, formula && styles.formula, { marginTop, marginBottom }]}>
    {prefix ? <Text accessible={false} style={{ ...textStyle, color, fontSize }}>{prefix}</Text> : null}
    {groups.map((group,index)=>group.nodes.length<2 ? group.nodes
      // A group wider than the screen may still wrap, so nothing is pushed off it.
      : <View key={'group-'+index} style={[styles.group, !formula && group.em*fontSize>width && styles.groupWraps]}>{group.nodes}</View>)}
  </View>;
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', rowGap: 4, alignSelf: 'stretch', minWidth: 0 },
  centered: { justifyContent: 'center' },
  lines: { alignSelf: 'stretch', minWidth: 0, gap: 4 },
  leadLines: { gap: 12, marginBottom: 6 },
  formulaLead: { color: '#ffd866', textAlign: 'center' },
  sentence: { color: '#cfe0ff', fontWeight: '700', textAlign: 'center' },
  formula: { flexWrap: 'nowrap' },
  group: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, maxWidth: '100%' },
  groupWraps: { flexWrap: 'wrap', flexShrink: 1 },
  prose: { maxWidth: '100%', flexShrink: 1 },
  equation: { fontSize: 19, fontWeight: '800', color: '#233859' },
  display: { alignSelf: 'stretch', minWidth: 0, paddingVertical: 3 },
});
