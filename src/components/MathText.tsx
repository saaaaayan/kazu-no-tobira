import { hasRuby, rubyReading } from '../domain/ruby';
import { ruby } from './Ruby';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { displayMathParts, shapeSvg } from '../domain/mathDisplayParts';
import { renderMathSvg } from '../domain/mathSvg';
import { followsSquare, plainArithmetic, plainLine, signBesideFigure } from '../domain/plainArithmetic';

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

export function MathText({ value, style, prefix = '', format = true }: {
  value: string; style?: StyleProp<TextStyle>; prefix?: string; format?: boolean;
}) {
  // Text written with spaces between words breaks only at those spaces (web).
  if (value.includes(' ')) style=[style,{wordBreak:'keep-all',overflowWrap:'anywhere'} as TextStyle];
  // Leave room for the readings above the line.
  if (hasRuby(value)) style=[style,{lineHeight:Math.round((StyleSheet.flatten(style)?.fontSize??16)*1.9)}];
  const [width, setWidth] = useState(Infinity);
  const { color, fontSize = 16, marginTop, marginBottom, ...textStyle } = StyleSheet.flatten(style) ?? {};
  const parts=displayMathParts(value,format);
  if (!parts.some(part => part.kind !== 'text')) return <Text style={style}>{prefix}{ruby(value)}</Text>;
  const line=plainLine(parts);
  // Only prose and plain arithmetic: one ordinary text wraps like a sentence and
  // keeps the caller's font and alignment.
  // An equation such as 9 − 3 ＝ 6 does not break in the middle.
  if (line!==undefined) return <Text style={style}>{prefix}{ruby(line.replace(/ ([−＋×÷＝]) /g,'\u00a0$1\u00a0'))}</Text>;
  const centered=textStyle.textAlign==='center';
  const squareSide=Math.max(19,Math.round(fontSize));
  const squareBorder=Math.max(2,Math.round(fontSize/10));

  return <View accessible accessibilityLabel={prefix + rubyReading(value)}
    onLayout={({ nativeEvent }) => { if (nativeEvent.layout.width > 0) setWidth(nativeEvent.layout.width); }}
    style={[styles.line, centered && styles.centered, { marginTop, marginBottom }]}>
    {prefix ? <Text accessible={false} style={{ ...textStyle, color, fontSize }}>{prefix}</Text> : null}
    {parts.map((part,index)=>part.kind==='square'
      ? <View key={index} testID="math-empty-square" accessible={false}
          accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{width:squareSide,height:squareSide,borderWidth:squareBorder,
            borderColor:color??'#29345d',borderRadius:2,
            alignSelf:'center',marginHorizontal:2,flexShrink:0}}/>
      : part.kind==='shape'
      ? <View key={index} testID="math-shape" accessible={false}
          accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{alignSelf:'center',marginHorizontal:2,flexShrink:0}}>
          <SvgXml xml={shapeSvg(part.text)} width={squareSide} height={squareSide} color={color??'#29345d'}/>
        </View>
      : part.kind==='text'
      // One item per word, so the sentence continues beside a square or formula.
      ? part.text.split(/(?<=[ 　])/).map((word,i)=><Text key={index+'-'+i} accessible={false} style={[styles.prose,textStyle,{color,fontSize}]}>{ruby(word)}</Text>)
      : signBesideFigure(parts,index) ?? plainArithmetic(part.latex,followsSquare(parts,index))
      ? <Text key={index} accessible={false} style={[styles.prose,textStyle,{color,fontSize}]}>{signBesideFigure(parts,index) ?? plainArithmetic(part.latex,followsSquare(parts,index))}</Text>
      : <View key={index} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Formula latex={part.latex} fallback={part.text} fontSize={fontSize} color={color} maxWidth={width}/>
        </View>)}
  </View>;
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', rowGap: 4, alignSelf: 'stretch', minWidth: 0 },
  centered: { justifyContent: 'center' },
  prose: { maxWidth: '100%', flexShrink: 1 },
  equation: { fontSize: 19, fontWeight: '800', color: '#233859' },
  display: { alignSelf: 'stretch', minWidth: 0, paddingVertical: 3 },
});
