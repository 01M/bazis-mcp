// Synthetic API 9 objects. The controller tests supply their own file I/O and history.
import assert from 'node:assert/strict';

const point=(x,y,z)=>({x,y,z});
const list=Items=>({Items,get Count(){return Items.length;}});
const empty=()=>({Objects:[],get Count(){return this.Objects.length;}});
function mesh(triangles) {
  const Triangles=triangles.map(([Vertex1,Vertex2,Vertex3])=>({Vertex1,Vertex2,Vertex3}));
  return {TriCount:()=>Triangles.length,TriListsCount:1,TriLists:[{Count:Triangles.length,Triangles}]};
}
const bore=(Position,Direction,Diameter,Depth,DrillMode=2)=>({Position,Direction,Diameter,Depth,DrillMode});
export function nativeContext(bench,cards) {
  let serial=0,active={name:'Original',thickness:18,width:0};
  const events=[],currentFileData={filename:'start.b3d',model:empty()};
  function object(type,owner) {
    const o={type,UID:++serial,List:false,props:new Map(),Position:point(0,0,0),
      Orient(z,y){
        const x=point(y.y*z.z-y.z*z.y,y.z*z.x-y.x*z.z,y.x*z.y-y.y*z.x);
        this.axes=[x,y,z];
      },
      ObjectToLocal(p){
        const coord=k=>this.Position[k]+this.axes[0][k]*p.x+this.axes[1][k]*p.y+this.axes[2][k]*p.z;
        return point(coord('x'),coord('y'),coord('z'));
      },
      ToGlobal(p){return this.ObjectToLocal(p);},
      bounds(points){
        const vertices=points.map(v=>this.ToGlobal(v));
        const limit=fn=>point(...['x','y','z'].map(k=>fn(...vertices.map(q=>q[k]))));
        this.GabMin=limit(Math.min);this.GabMax=limit(Math.max);
      }};
    o.Orient(point(0,0,1),point(0,1,0));
    owner.Objects.push(o);
    return o;
  }
  function NewPanel(w,h,orientation,owner) {
    assert.equal(owner,currentFileData.model);assert.equal(orientation,1);
    const corners=[point(0,0,0),point(w,0,0),point(w,h,0),point(0,h,0)];
    const Objects=corners.map((Pos1,i)=>({IsLine:()=>true,AsLine:()=>({Pos1,Pos2:corners[(i+1)%4]})}));
    return Object.assign(object('panel',owner),{
      MaterialName:active.name,Thickness:active.thickness,Cuts:list([]),Butts:list([]),Plastics:list([]),Bent:false,
      Contour:{Count:4,Objects},Build(){this.bounds(corners.flatMap(v=>[v,{...v,z:this.Thickness}]));},
      ...mesh([corners.slice(0,3),[corners[0],corners[2],corners[3]]])
    });
  }
  const fastenerOperations={
    PARAM_FASTENER_FILTER_ALL:new Set([1,2,3]),DATUM_MODE_FILTER_ALL:new Set([3,4]),datumMode:{faceButt:3},
    paramFastType:{screw:1,pin:3},
    CreateFurnitureInfo(FileName=''){
      const kind=FileName?(/dowel/i.test(FileName)?'dowel':'connector'):null;
      return {kind,FileName,Params:null,FindDatumMode(){return this.kind?3:0;}};
    },
    ChooseFurnitureInfo(info,p,d){
      assert.equal(p,this.PARAM_FASTENER_FILTER_ALL);assert.equal(d,this.DATUM_MODE_FILTER_ALL);
      assert.equal(info.Params,null);assert.equal(info.FileName,'');
      const kind=events.includes('choose:connector')?'dowel':'connector';
      events.push('choose:'+kind);
      info.kind=kind;
      info.Params={Name:cards[kind].label,FastType:kind==='connector'?1:3,DatumMode:kind==='connector'?3:0};
      return true;
    },
    MountFurniture(info,{panel1,panel2,position,furnOwner}){
      assert.equal(furnOwner,currentFileData.model);
      assert.ok(furnOwner.Objects.includes(panel1)&&furnOwner.Objects.includes(panel2));
      const site=bench.sites.find(s=>s.seam.every((v,i)=>v===position[['x','y','z'][i]]));
      assert.equal(site.kind,info.kind);
      const [side,butt]=site.panelIds;
      assert.deepEqual([panel1.Name,panel2.Name],[butt,side],'faceButt panel order '+site.id);
      events.push('mount:'+site.id);
      const dx=panel2.GabMin.x<panel1.GabMin.x?1:-1,screw=info.kind==='connector';
      const defs=screw?
        [bore(point(-dx*16,0,0),point(dx,0,0),8,16,1),bore(point(0,0,0),point(dx,0,0),5,35)]:
        [bore(point(0,0,0),point(-dx,0,0),8,10),bore(point(0,0,0),point(dx,0,0),8,cards.dowel.endDepthMm??22)];
      const triangle=[point(0,0,0),point(1,0,0),point(0,1,0)];
      const f=Object.assign(object('fastener',furnOwner),{Position:position,Name:cards[info.kind].nativeName,
        DatumMode:3,Holes:list(defs),panels:[panel2,panel1],...mesh([triangle])});
      f.bounds(triangle);
      return f;
    },
    FindConnectedFasteners(a,b){
      return currentFileData.model.Objects.filter(o=>o.panels?.[0]===a&&o.panels[1]===b);
    },
    NewHoleDrilling(){
      const panels=new Set(),fasteners=[],results=new Map();
      return {AddBody:p=>panels.add(p),AddFastener:f=>fasteners.push(f),
        DrillHoles(){
          for(const f of fasteners)for(const [i,h] of f.Holes.Items.entries()){
            const body=f.panels[i];assert.ok(panels.has(body));
            if(!results.has(body))results.set(body,[]);
            results.get(body).push({...h,Body:body,Fastener:f,Position:f.ToGlobal(h.Position)});
          }
        },
        Bodies:{FindBodyInfo:p=>results.has(p)?{Holes:list(results.get(p))}:null}
      };
    }
  };
  return {events,currentFileData,fastenerOperations,
    apiVersion:{GetRealScriptApiVersion:()=>9},
    geometry3d:{VectorMake:point},objects3d:{NewPanel,PanelOrientation:{front:1}},
    objectTypeChecker:{ObjectIsPanel:o=>o.type==='panel',ObjectIsFastener:o=>o.type==='fastener'},
    objectData:{GetObjectUserProperties:o=>o.props,AddObjectUserProperties:(o,props)=>{o.props=new Map(props);}},
    materialData:{GetActiveMaterial:()=>({...active}),SetupActiveMaterial(name,thickness,width){
      events.push('material:'+name);active={name,thickness,width};
    }}
  };
}
