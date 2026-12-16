import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {reconcileSectionXmlRows as reconcile} from '../scripts/section-xml-match.mjs';
const edge={material:'synthetic PVC',thickness:1,width:16,clipPanel:true,allowance:0,overhung:0,sign:'E1',elemIndex:0,cutIndex:-1,lengthMm:600};
function fixture(){
 const profile={size:[600,430,16],material:'synthetic MDF\rTEST',thickness:16,texture:0,face:0,veneers:0,edges:[edge],
  contour:[[0,0],[600,0],[600,430],[0,430]].map((a,i,points)=>({index:i,a,b:points[(i+1)%4]}))};
 const panels=['shelf-a','shelf-b'].map((id,i)=>({id,name:id,articlePosition:i?'8':'9',size:profile.size.slice(),
  material:profile.material,thickness:16,bands:1,veneers:0,manufacturingProfile:structuredClone(profile)}));
 const nativeHoles=[[0,72,8],[0,296,8],[600,72,8],[600,296,8]].map((localEntry,i)=>({
  localEntry,localDirection:[i<2?1:-1,0,0],diameterMm:8,depthMm:22,drillMode:2}));
 const holes=panels.flatMap(p=>nativeHoles.map(h=>({...structuredClone(h),panelId:p.id})));
 const row={Name:'shelf-a',Designation:'',Position:'20',Quantity:2,Material:'synthetic MDF',MaterialCode:'TEST',CoreThicknessMm:16,
  FinishedLengthMm:600,FinishedWidthMm:430,TotalThicknessMm:16,EdgeCountPerPanel:1,VeneerCountPerPanel:0,nativeHoles};
 return {panels,holes,rows:[row]};
}
const run=f=>reconcile(f.panels,f.holes,f.rows);
test('native XML renumbers 8+9 to 20 quantity two only for equivalent complete model profiles and matching machining',()=>{
 const f=fixture(),before=structuredClone(f),r=run(f);
 assert.deepEqual(r,{ok:true,issues:[],rows:[{ids:['shelf-a','shelf-b'],modelArticlePositions:['9','8']}]});
 assert.deepEqual(f,before);
 for(const change of [
  f=>{f.holes.at(-1).depthMm=23;},
  f=>{f.holes.at(-1).localEntry[1]+=1;},
  f=>{f.holes.at(-1).localDirection[0]=1;},
  f=>{f.holes.pop();},
  f=>{f.panels[1].manufacturingProfile.edges[0].material='different PVC';},
  f=>{f.panels[1].manufacturingProfile.edges[0].elemIndex=1;},
  f=>{f.panels[1].manufacturingProfile.contour[1].b[1]++;},
  f=>{f.panels[1].manufacturingProfile.texture=1;},
  f=>{f.panels[1].manufacturingProfile.face=1;},
  f=>{f.rows[0].EdgeCountPerPanel=0;},
  f=>{f.rows[0].MaterialCode='wrong';},
  f=>{f.rows[0].FinishedLengthMm++;},
  f=>{f.rows[0].nativeHoles[0].depthMm++;},
  f=>{f.rows[0].Quantity=1;},
  f=>{f.rows[0].Quantity=3;}
 ]){const bad=fixture();change(bad);assert.equal(run(bad).ok,false);}
 const missing=fixture();delete missing.panels[1].manufacturingProfile;assert.throws(()=>run(missing),/profile/);
});
test('XML allocation reserves unique representatives and rejects ambiguous or reused assignments',()=>{
 const f=fixture();
 for(const id of ['shelf-c','shelf-d']){
  f.panels.push({...structuredClone(f.panels[1]),id,name:id,articlePosition:id});
  f.holes.push(...f.holes.filter(h=>h.panelId==='shelf-a').map(h=>({...structuredClone(h),panelId:id})));
 }
 f.rows.push({...structuredClone(f.rows[0]),Name:'shelf-c',Position:'21'});
 assert.equal(run(f).ok,false);assert.match(run(f).issues[0],/Ambiguous allocation/);
 f.rows[1].Name='shelf-a';assert.equal(run(f).ok,false);assert.match(run(f).issues[0],/reused/);
 f.rows[1].Name='shelf-c';f.rows[1].Quantity=1;f.rows.push({...structuredClone(f.rows[1]),Name:'shelf-d',Position:'22'});
 assert.equal(run(f).ok,true);assert.deepEqual(run(f).rows[0].ids,['shelf-a','shelf-b']);
 f.panels[1].name='shelf-a';assert.equal(run(f).ok,false);assert.match(run(f).issues[0],/ambiguous XML representative/);
});
test('property: XML numbering and row order never select or reuse model identities',()=>{
 property('xml-renumber-allocation',64,r=>{
  const f=fixture(),n=r.int(2,8);
  for(let i=2;i<n;i++){
   const id='shelf-'+i;f.panels.push({...structuredClone(f.panels[1]),id,name:id,articlePosition:String(i+100)});
   f.holes.push(...f.holes.filter(h=>h.panelId==='shelf-a').map(h=>({...structuredClone(h),panelId:id})));
   f.rows.push({...structuredClone(f.rows[0]),Name:id,Quantity:1,Position:String(i+200)});
  }
  f.rows[0].Position=String(r.int(1000,2000));
  f.rows=r.shuffle(f.rows);f.panels=r.shuffle(f.panels);f.holes=r.shuffle(f.holes);
  const out=run(f);assert.equal(out.ok,true);
  assert.equal(new Set(out.rows.flatMap(x=>x.ids)).size,n);
  const i=f.rows.findIndex(x=>x.Quantity===2);assert.deepEqual(new Set(out.rows[i].ids),new Set(['shelf-a','shelf-b']));
 });
});
