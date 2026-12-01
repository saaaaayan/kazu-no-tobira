import {View,Text} from 'react-native';
export type ProgressiveWorldMapArtProps={uri:string;width:number;height:number;available:readonly boolean[];startGrade:string;onReady:(ready:boolean)=>void};
// Account adventures currently run on web only. Never reveal the fully labeled map on an unsupported renderer.
export function ProgressiveWorldMapArt({width,height}:ProgressiveWorldMapArtProps){return <View style={{width,height,alignItems:'center',justifyContent:'center'}}><Text>この地図は ブラウザで みられるよ。</Text></View>;}
