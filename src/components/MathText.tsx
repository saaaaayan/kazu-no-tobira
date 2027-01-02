import { hasRuby, rubyReading } from '../domain/ruby';
import { ruby } from './Ruby';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { displayMathParts, shapeSvg } from '../domain/mathDisplayParts';
import { renderMathSvg } from '../domain/mathSvg';
import { followsSquare, plainArithmetic, plainLine, signBesideFigure } from '../domain/plainArithmetic';
import { glue } from '../domain/glue';
import { formulaSegments, hasFormula, isFormulaLine, isLeadLine, questionLines, textEm } from '../domain/questionLines';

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

// headline: a question's text. Wherever it has an expression, the expression is large, gold and bold and
// the words are smaller and pale blue (owner, 2027-01-01: told apart at a glance, in every question).
type MathTextProps = { value: string; style?: StyleProp<TextStyle>; prefix?: string; format?: boolean; headline?: boolean; formulaSize?: number };

export function MathText({ value, style, prefix = '', format = true, headline = false }: MathTextProps) {
  const lines = questionLines(value);
  const marked = headline && hasFormula(value);
  if (!marked && lines.length < 2) return <MathLine value={value} style={style} prefix={prefix} format={format}/>;
  // A question written one step or condition to a line: numbered lines share their left edge, and
  // many lines are set a little smaller so that they stay on a low screen (owner, 2027-01-01).
  const many = headline && lines.length > 3 && !lines.some(line => /^[①-⑳]/.test(line)) && textEm(value) > 70;
  const listed = headline && lines.some(line => /^[①-⑳]/.test(line));
  const size = Math.round((StyleSheet.flatten(style)?.fontSize ?? 16) * (many ? 0.85 : 1));
  if (many) style = [style, { fontSize: size, lineHeight: Math.round(size * 1.35) }];
  const smaller = Math.max(many ? 16 : 18, Math.round(size * 0.75));
  const inline = Math.round(size * 1.05);
  // Equations under one another share a left edge, so that their ＝ signs line up.
  const leads = marked ? lines.filter(isLeadLine) : [];
  const together = leads.length > 1;
  // Three or more are set a little smaller, so that the question stays on a low screen.
  const leadScale = leads.length > 2 ? 1.1 : 1.4;
  const togetherWidth = together ? Math.ceil((Math.max(...leads.map(textEm)) + 1.5) * Math.round(size * leadScale)) : 0;
  const rows = lines.map((line, index) => {
      const lead = marked && isLeadLine(line);
      return <MathLine key={index} value={line} prefix={index ? '' : prefix} format={format}
        formulaSize={marked && !lead ? inline : undefined}
        style={!marked ? [style, listed && /^[①-⑳]/.test(line) && styles.aligned] : [style, listed && /^[①-⑳]/.test(line) && styles.aligned, lead
          ? [styles.formulaLead, { fontSize: Math.round(size * leadScale), lineHeight: Math.round(size * leadScale * 1.25) }, together && styles.aligned]
          : [styles.sentence, { fontSize: smaller, lineHeight: Math.round(inline * (many ? 1.25 : 1.4)) },
            listed && /^[①-⑳]/.test(line) && styles.aligned]]}/>;
    });
  return <View style={[styles.lines, marked && styles.markedLines, leads.length > 2 && styles.manyLines, many && styles.manyLines]}>
    {together ? <>
      <View style={[styles.equations, { width: togetherWidth }]}>{rows.filter((_, i) => isLeadLine(lines[i]))}</View>
      {rows.filter((_, i) => !isLeadLine(lines[i]))}
    </> : rows}
  </View>;
}

function MathLine({ value, style, prefix = '', format = true, formulaSize }: MathTextProps) {
  // Text written with spaces between words breaks only at those spaces (web).
  if (/[ 　]/.test(prefix+value)) style=[style,{wordBreak:'keep-all',overflowWrap:'anywhere'} as TextStyle];
  // Leave room for the readings above the line.
  if (hasRuby(value)) style=[style,{lineHeight:Math.round((StyleSheet.flatten(style)?.fontSize??16)*1.9)}];
  const [width, setWidth] = useState(Infinity);
  const { color, fontSize: wanted = 16, marginTop, marginBottom, ...textStyle } = StyleSheet.flatten(style) ?? {};
  const segments=formulaSize ? formulaSegments(value) : [{ text: value, formula: false }];
  const marked=segments.some(segment=>segment.formula);
  const pieces=segments.map(segment=>({ ...segment, parts: displayMathParts(segment.text,format) }));
  const parts=pieces.flatMap(piece=>piece.parts);
  const inFormula=pieces.flatMap(piece=>piece.parts.map(()=>piece.formula));
  // A formula on its own stays on one line: it is set smaller when it would not fit.
  const formula=isFormulaLine(value);
  const fitPlain = (text: string) => {
    const glued = glue(text);
    const widest = Math.max(0, ...glued.split(/[ 　、。・：]/).filter(run => /[＋−×÷]/.test(run) && /[＝=]/.test(run)).map(textEm));
    const fitted = widest > 0 && Number.isFinite(width) && widest * wanted > width
      ? Math.max(12, Math.floor((width - 4) / (widest + 0.6))) : wanted;
    const sized = fitted < wanted
      ? [style, { fontSize: fitted, lineHeight: Math.round(fitted * (hasRuby(text) ? 1.9 : 1.45)) }] : style;
    return <Text style={sized} onLayout={widest > 14 ? ({ nativeEvent }) => {
      if (nativeEvent.layout.width > 0 && nativeEvent.layout.width !== width) setWidth(nativeEvent.layout.width);
    } : undefined}>{prefix}{ruby(text)}</Text>;
  };
  if (!marked && !formula && !parts.some(part => part.kind !== 'text')) return fitPlain(value);
  const line=marked ? undefined : plainLine(parts);
  // Only prose and plain arithmetic: one ordinary text wraps like a sentence and
  // keeps the caller's font and alignment.
  // An equation such as 9 − 3 ＝ 6 does not break in the middle.
  if (!formula && line!==undefined) return fitPlain(line.replace(/ ([−＋×÷＝]) /g,'\u00a0$1\u00a0'));
  // Words and plain arithmetic: one text, with each expression marked and kept in one piece.
  if (marked && pieces.every(piece=>plainLine(piece.parts)!==undefined)) return <Text style={style}>{prefix}{pieces.map((piece,index)=>{
    const text=plainLine(piece.parts)!;
    return piece.formula
      ? <Text key={index} style={[styles.formulaInline,{fontSize:formulaSize}]}>{ruby(text.replace(/ /g,'\u00a0'))}</Text>
      : <Text key={index}>{ruby(text)}</Text>;
  })}</Text>;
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
    const strong=inFormula[index];
    const partSize=strong ? formulaSize! : fontSize;
    const partColor=strong ? styles.formulaInline.color : color;
    const side=strong ? partSize : squareSide;
    const look=[styles.prose,textStyle,{color,fontSize},strong && [styles.formulaInline,{fontSize:partSize}]];
    if (part.kind==='square') add(<View key={index} testID="math-empty-square" accessible={false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{width:side,height:side,borderWidth:squareBorder,
        borderColor:partColor??'#29345d',borderRadius:2,
        alignSelf:'center',marginHorizontal:2,flexShrink:0}}/>, 1.2);
    else if (part.kind==='shape') add(<View key={index} testID="math-shape" accessible={false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{alignSelf:'center',marginHorizontal:2,flexShrink:0}}>
      <SvgXml xml={shapeSvg(part.text)} width={side} height={side} color={partColor??'#29345d'}/>
    </View>, 1.2);
    // One item per word, so the sentence continues beside a square or formula.
    else if (part.kind==='text') glue(part.text).split(/(?<=[ 　])/).forEach((word,i)=>{
      if (!word) return;
      add(<Text key={index+'-'+i} accessible={false} style={look}>{ruby(word)}</Text>, textEm(word));
      // An expression is not cut at its own spaces.
      // 「□ に」: the particle stays with the square before it.
      // 「8 × 4 から」「＝ 42 だよ」「5 こに」: nor what goes with an expression.
      const held=!word.trim() && (parts[index-1]?.kind==='square' && /^[ 　]*に/.test(part.text)
        || parts[index-1] !== undefined && parts[index-1].kind!=='text' && /^[ 　]*(?:から|だよ|こ[にだ。、])/.test(part.text));
      if (!strong && /[ 　]$/.test(word) && !held) space();
    });
    else {
      const sign=signBesideFigure(parts,index) ?? plainArithmetic(part.latex,followsSquare(parts,index));
      if (sign) add(<Text key={index} accessible={false} style={look}>{ruby(sign)}</Text>, textEm(sign));
      else add(<View key={index} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Formula latex={part.latex} fallback={part.text} fontSize={partSize} color={partColor} maxWidth={width}/>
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
  markedLines: { gap: 12, marginBottom: 6 },
  formulaLead: { color: '#ffd866', textAlign: 'center' },
  equations: { alignSelf: 'center', maxWidth: '100%', gap: 4 },
  manyLines: { gap: 6, marginBottom: 0 },
  aligned: { textAlign: 'left' },
  formulaInline: { color: '#ffd866', fontWeight: '900' },
  sentence: { color: '#cfe0ff', fontWeight: '700', textAlign: 'center' },
  formula: { flexWrap: 'nowrap' },
  group: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, maxWidth: '100%' },
  groupWraps: { flexWrap: 'wrap', flexShrink: 1 },
  prose: { maxWidth: '100%', flexShrink: 1 },
  equation: { fontSize: 19, fontWeight: '800', color: '#233859' },
  display: { alignSelf: 'stretch', minWidth: 0, paddingVertical: 3 },
});
