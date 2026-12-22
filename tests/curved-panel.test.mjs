import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {syntheticCurvedPanels,measureBend} from '../scripts/curved-panel.mjs';
import {buildCurvedPanel,inspectCurvedPanel,verifyCurveEvidence} from '../bridge/curved-panel.js';

function panel({widthMm:w,heightMm:h,thicknessMm:t}){
  const pt=(x,y)=>({x,y});
  function contour(){
    return {
      Objects:[],get Count(){return this.Objects.length;},
      Clear(){this.Objects=[];},
      AddLine(x,y,u,v){
        this.Objects.push({IsLine:()=>true,AsLine:()=>({Pos1:pt(x,y),Pos2:pt(u,v)})});
      },
      AddArc(Pos1,Pos2,Center,ArcDir){
        this.Objects.push({IsLine:()=>false,IsArc:()=>true,AsArc:()=>({Pos1,Pos2,Center,ArcDir})});
      }
    };
  }
  const c=contour();
  c.AddLine(w,h,0,h);c.AddLine(0,h,0,0);c.AddLine(w,0,w,h);c.AddLine(0,0,w,0);
  let bent=false;
  return {Thickness:t,Contour:c,get Bent(){return bent;},set Bent(value){
      if(value&&this.BentContour?.Count!==1)throw Error('Bent contour is not assigned');
      bent=value;
    },BentContour:contour(),Butts:{Count:0},
    Cuts:{Count:0},Plastics:{Count:0},Build(){this.built=true;},TriCount(){return this.built?48:0;}};
}

test('bend path must be assigned before enabling native bending',t=>{
  const [spec]=syntheticCurvedPanels();
  globalThis.geometry2d={VectorMake:(x,y)=>({x,y}),NewContour:()=>panel(spec).BentContour};
  t.after(()=>delete globalThis.geometry2d);
  const fresh=panel(spec);
  assert.throws(()=>{fresh.Bent=true;},/Bent contour is not assigned/);
  assert.equal(buildCurvedPanel(fresh,spec).bent,true);
  property('bend-path-before-flag',32,r=>{
    const s={...spec,radiusMm:r.int(200,1800),ccw:r.pick([true,false])};
    const p=panel(s), diagnostic={};
    let path=null, assignments=0;
    const throws=r.pick([true,false]);
    Object.defineProperty(p,'BentContour',{
      get(){if(!path&&throws)throw Error('Bent contour is not assigned');return path;},
      set(value){assert.equal(value.Count,1);assert.equal(p.Bent,false);assignments++;path=value;}
    });
    assert.equal(buildCurvedPanel(p,s,diagnostic).bend.path[0].ccw,s.ccw);
    assert.equal(assignments,1);
    assert.equal(diagnostic.pathSource,'new');
    assert.equal(diagnostic.phase,'inspect-panel');
  });
  const bad=panel(spec), diagnostic={};
  Object.defineProperty(bad,'BentContour',{get:()=>null,set(){}});
  assert.throws(()=>buildCurvedPanel(bad,spec,diagnostic),/not attached/);
  assert.equal(diagnostic.phase,'check-bend-path');
  assert.equal(bad.Bent,false);
  assert.equal(bad.built,undefined);
  const unknown=panel(spec);
  Object.defineProperty(unknown,'BentContour',{get(){throw Error('native read failed');}});
  assert.throws(()=>buildCurvedPanel(unknown,spec,diagnostic),/native read failed/);
  assert.equal(diagnostic.phase,'read-bend-path');
});

test('synthetic API curve probe rejects direction, endpoint and mesh inventory drift',t=>{
  globalThis.geometry2d={VectorMake:(x,y)=>({x,y})};
  t.after(()=>delete globalThis.geometry2d);
  property('curve-probe',32,r=>{
    for(const template of syntheticCurvedPanels()){
      const spec={...template,widthMm:r.int(200,350),heightMm:r.int(150,300)};
      const bent=spec.kind==='bend';
      if(bent){spec.radiusMm=r.int(120,1550);spec.ccw=r.pick([true,false]);}
      else spec.radiusMm=r.int(10,110);
      const p=panel(spec);
      const actual=JSON.parse(JSON.stringify(buildCurvedPanel(p,spec)));
      assert.deepEqual(inspectCurvedPanel(p,spec),actual);
      if(bent)assert.ok(Math.abs(measureBend(actual.bend).lengthMm-spec.widthMm)<1e-8);
      const arc=bent?actual.bend.path[0]:actual.contour[2];
      arc.ccw=!arc.ccw;
      assert.throws(()=>verifyCurveEvidence(spec,actual),/Curve probe/);
      arc.ccw=!arc.ccw;
      arc.end[1]+=1;
      assert.throws(()=>verifyCurveEvidence(spec,actual),/Curve probe/);
      p.TriCount=()=>0;
      assert.throws(()=>inspectCurvedPanel(p,spec),/tessellation/);
    }
  });
  const [spec]=syntheticCurvedPanels();
  const p=panel(spec);
  p.Butts.Count=1;
  assert.throws(()=>buildCurvedPanel(p,spec),/fresh/);
  assert.equal(p.Bent,false);
});

test('reference path preserves major arc direction and detects disconnected lines',()=>{
  const a={type:'arc',start:[0,-10],center:[0,0],end:[10,0],ccw:false};
  const b={type:'line',start:[10,0],end:[10,5]};
  const bend={direction:0,path:[a,b]};
  assert.equal(measureBend(bend).segments[0].sweepDeg,270);
  assert.ok(Math.abs(measureBend(bend).lengthMm-(15*Math.PI+5))<1e-9);
  b.start[0]+=0.5;
  assert.throws(()=>measureBend(bend),/disconnected/);
  b.start[0]=10;
  a.center=[0,-10];
  assert.throws(()=>measureBend(bend),/radius/);
});
