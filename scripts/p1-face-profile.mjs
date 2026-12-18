// Exactly the five plastic properties captured by project-composition.js.
const keys=['Material','MaterialWidth','Side','TextureOrientation','Thickness'];
const nonempty=s=>typeof s==='string'&&s.trim().length>0;
export function p1FaceProfile(raw,core,finished) {
 if(!Array.isArray(raw)||raw.length>2||!Number.isFinite(core)||core<=0||
    !Number.isFinite(finished)||finished<=0)return null;
 const sides=new Set(),details=[];
 for(const face of raw){
  if(!face||typeof face!=='object'||Object.keys(face).length!==keys.length||
     keys.some(k=>!Object.hasOwn(face,k))||!nonempty(face.Material)||
     !Number.isFinite(face.MaterialWidth)||(face.MaterialWidth<0&&face.MaterialWidth!==-1)||
     ![0,1].includes(face.Side)||sides.has(face.Side)||
     !Number.isSafeInteger(face.TextureOrientation)||
     !Number.isFinite(face.Thickness)||face.Thickness<=0)return null;
  sides.add(face.Side);
  details.push(Object.fromEntries(keys.map(k=>[k,face[k]])));
 }
 // Native GSize[2] is independently observed, never replaced with an estimate.
 // Only the calibrated flat case with additive full-face thickness is eligible.
 if(Math.abs(core+details.reduce((n,f)=>n+f.Thickness,0)-finished)>.001)return null;
 return details.sort((a,b)=>a.Side-b.Side);
}
