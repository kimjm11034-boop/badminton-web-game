// Normalized positions are saved per screen orientation. The editor and court share pixel geometry.
// 12-06 (user): the touch dash button became a jump button (dash = the joystick pushed the same way twice).
export const touchLabels={stick:'이동',jump:'점프',lift:'올리기',place:'놓기',attack:'공격'};
export const orientationKey=(w,h)=>w<h?'portrait':'landscape';
export function touchPositions(w,h,saved={},insets={}){
 const k=Math.min(1,Math.max(.55,Math.min(w,h)/420));
 const right=w-12-(insets.right||0),bottom=h-18-(insets.bottom||0);
 const presets={stick:[12+(insets.left||0)+59*k,bottom-59*k,118],attack:[right-48*k,bottom-48*k,96],
  place:[right-142*k,bottom-45*k,78],lift:[right-48*k,bottom-146*k,78],jump:[right-128*k,bottom-122*k,60]};
 const layout=saved?.[orientationKey(w,h)]||{};
 return Object.fromEntries(Object.entries(presets).map(([key,[cx,cy,size]])=>{
  const d=Math.round(size*k),pad=d/2+3,p=layout[key];
  const x=Number.isFinite(p?.x)?p.x*w:cx,y=Number.isFinite(p?.y)?p.y*h:cy;
  return [key,{x:Math.max(pad+(insets.left||0),Math.min(w-pad-(insets.right||0),x)),
   y:Math.max(pad+(insets.top||0),Math.min(h-pad-(insets.bottom||0),y)),size:d}];
 }));
}
