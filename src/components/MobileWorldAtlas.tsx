import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {mobileAtlasSize,mobileAtlasNodeWidth,mobileAtlasNodeHeight,mobileAtlasPositions,mobileAtlasScenes,mobileAtlasRoute,mobileAtlasVisibility} from '../domain/mobileWorldAtlasLayout';
import {approvedWorldMapAreaNames} from '../domain/approvedWorldMap';
import {responsiveWorldMaps,responsiveWorldMapImageUrl,responsiveWorldMapGradeLabels} from '../domain/responsiveWorldMap';
import {worldIslands,type WorldGrade} from '../domain/worldCatalog';

const ink='#59371e';
const colors=['#c37d78','#6d8a38','#6d8a38','#6d8a38','#6d8a38','#6d8a38','#6d8a38','#477eae','#477eae','#477eae','#75637f','#75637f','#75637f','#a66b27','#a7475a','#654c92'];
const source=responsiveWorldMaps.pc,uri=responsiveWorldMapImageUrl(source);
function Scene({index,scale}:{index:number;scale:number}){
 const [x,y,w,h]=mobileAtlasScenes[index];
 const frameW=128*scale,frameH=36*scale,zoom=Math.max(frameW/w,frameH/h);
 return <View pointerEvents="none" accessible={false} style={{width:frameW,height:frameH,overflow:'hidden',borderRadius:9*scale,backgroundColor:'#c7d5d8'}}>
  <Image source={{uri}} resizeMode="stretch" accessible={false} style={{position:'absolute',width:source.width*zoom,height:source.height*zoom,left:-x*zoom+(frameW-w*zoom)/2,top:-y*zoom+(frameH-h*zoom)/2}}/>
 </View>;
}
export function MobileWorldAtlas({width,available,progressive,onGrade,islandAction}:{
 width:number;available:readonly boolean[];progressive:boolean;
 onGrade:(grade:WorldGrade)=>void;islandAction:(grade:WorldGrade,index:number)=>string;
}){
 const scale=width/mobileAtlasSize.width,height=Math.round(width*mobileAtlasSize.height/mobileAtlasSize.width);
 const {labels,paths}=mobileAtlasVisibility(available,progressive);
 const font=Math.min(19,Math.max(9,13*scale));
 return <View testID="portrait-world-map" style={[styles.map,{width,height}]}>
  <Svg width="100%" height="100%" viewBox="0 0 360 640" accessible={false} style={StyleSheet.absoluteFill}>
   <Defs><LinearGradient id="mobileParchment" x1="0%" y1="0%" x2="100%" y2="100%">
    <Stop offset="0" stopColor="#e7c392"/><Stop offset=".28" stopColor="#fff1d4"/><Stop offset=".72" stopColor="#fae7c4"/><Stop offset="1" stopColor="#e4bd87"/>
   </LinearGradient></Defs>
   <Rect width={360} height={640} fill="url(#mobileParchment)" rx={13}/>
   <Rect x={5} y={5} width={350} height={630} rx={11} fill="none" stroke="#ac7950" strokeWidth={1.6}/>
   <Rect x={9} y={9} width={342} height={622} rx={9} fill="none" stroke="#ca9e69" strokeWidth={.7}/>
   {Array.from({length:36},(_,i)=>{
    const x=18+(i*83)%324,y=60+(i*127)%550;
    return <Path key={i} d={`M${x} ${y}q8-3 16 0m-10 5q5-2 11 0`} stroke="#b8a58b" strokeWidth={.7} opacity={.28} fill="none"/>;
   })}
   <Circle cx={30} cy={30} r={15} stroke="#98734c" fill="none" strokeWidth={.8}/>
   <Path d="M30 10L34 26L50 30L34 34L30 50L26 34L10 30L26 26Z" fill="#a67a4d" stroke="#765137" strokeWidth={.6}/>
   <Path d="M30 10V50M10 30H50" stroke="#f8e4c2" strokeWidth={.8}/>
   {paths.map((visible,index)=>visible?<Path key={index} d={mobileAtlasRoute(index)} stroke="#ae7951" strokeWidth={3.5} strokeLinecap="round" fill="none"/>:null)}
   {paths.map((visible,index)=>visible?<Path key={index} d={mobileAtlasRoute(index)} stroke="#f7deac" strokeWidth={2} strokeDasharray="3 3" strokeLinecap="round" fill="none"/>:null)}
  </Svg>
  <View pointerEvents="none" style={[styles.heading,{left:56*scale,right:14*scale,top:12*scale}]}>
   <Text numberOfLines={1} style={[styles.title,{fontSize:20*scale}]}>数のトビラ 世界地図</Text>
   <Text style={[styles.subtitle,{fontSize:11*scale}]}>— World Map —</Text>
  </View>
  {worldIslands.map((grade,index)=>{
   const p=mobileAtlasPositions[index],visible=labels[index],scene=<Scene index={index} scale={scale}/>;
   const position={left:(p.x-mobileAtlasNodeWidth/2)*scale,top:p.y*scale,width:mobileAtlasNodeWidth*scale,height:mobileAtlasNodeHeight*scale};
   if(!visible)return <View key={grade.id} testID={'portrait-undiscovered-'+grade.id} accessible={false} pointerEvents="none" style={[styles.node,position]}>{scene}</View>;
   const label=String(index+1).padStart(2,'0')+' '+responsiveWorldMapGradeLabels[index]+' '+approvedWorldMapAreaNames[index]+'、'+islandAction(grade,index);
   return <Pressable key={grade.id} testID={'approved-world-island-'+grade.id} accessibilityRole="button" accessibilityLabel={label}
    onPress={()=>onGrade(grade)} style={({pressed})=>[styles.node,position,pressed&&styles.pressed]}>
    {scene}
    <View style={[styles.plaque,{height:18*scale,width:144*scale,borderRadius:8*scale}]}>
     <View style={[styles.number,{width:17*scale,height:17*scale,borderRadius:9*scale}]}>
      <Text style={[styles.numberText,{fontSize:11*scale}]}>{index+1}</Text>
     </View>
     <Text numberOfLines={1} style={[styles.name,{fontSize:font}]}>{approvedWorldMapAreaNames[index]}</Text>
    </View>
    <View style={[styles.grade,{backgroundColor:colors[index],height:12*scale,paddingHorizontal:6*scale}]}>
     <Text numberOfLines={1} style={{color:'#fff8e8',fontSize:10*scale,fontWeight:'800',lineHeight:11*scale}}>{responsiveWorldMapGradeLabels[index]}</Text>
    </View>
   </Pressable>;
  })}
 </View>;
}
const styles=StyleSheet.create({
 map:{alignSelf:'center',position:'relative',overflow:'hidden',borderRadius:12,backgroundColor:'#f5e0b9'},
 heading:{position:'absolute',alignItems:'center'},
 title:{fontWeight:'900',color:ink,letterSpacing:.25},subtitle:{color:'#865d37',fontWeight:'700',fontStyle:'italic'},
 node:{position:'absolute',alignItems:'center',justifyContent:'flex-start'},
 plaque:{flexDirection:'row',alignItems:'center',backgroundColor:'#fff1cc',borderWidth:1,borderColor:'#9f7045',gap:2},
 number:{alignItems:'center',justifyContent:'center',backgroundColor:'#e8bf85'},numberText:{fontWeight:'900',color:ink},
 name:{color:ink,fontWeight:'900',flex:1},grade:{borderRadius:6,alignItems:'center',justifyContent:'center'},pressed:{opacity:.65},
});
