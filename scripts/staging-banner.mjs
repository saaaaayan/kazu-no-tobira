// Staging only: the outer browser document owns the single environment marker.
// No parent DOM access or cross-frame messaging is necessary.
export const stagingBannerScript="if(window.self!==window.top)document.getElementById('kazu-staging-banner')?.remove();\n";
export function stagingBannerAssets(commit){
 if(!/^[0-9a-f]{8,40}$/.test(commit))throw Error('Invalid staging marker build identifier');
 return {link:'<link rel="stylesheet" href="/staging-environment.css?build='+commit+'">',script:'<script src="/staging-environment.js?build='+commit+'"></script>'};
}
