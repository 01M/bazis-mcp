// Embedded only by the standalone lab controller. Never start a session here.
function joineryProbe(guard,bench) {
  'use strict';
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const api=fastenerOperations,key='bazis-mcp.measured.identity';
  const id=o=>objectData.GetObjectUserProperties(o).get(key);
  const tag=(o,value)=>objectData.AddObjectUserProperties(o,new Map([[key,value]]));
  const vec=a=>geometry3d.VectorMake(...a);
  const axes=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]];
  function xyz(p) {
    const a=[p.x,p.y,p.z];
    check(a.every(Number.isFinite),'Invalid native vector');
    return a;
  }
  function uid(o) {
    const value=o.UID;
    check(Number.isSafeInteger(value)||typeof value==='string'&&value.trim(),'Missing native UID');
    return String(value);
  }
  function rows(n,fn) {
    check(Number.isSafeInteger(n)&&n>=0&&n<=256,'Unexpected native count');
    return Array.from({length:n},(_,i)=>fn(i));
  }
  function document(stage) {
    check(guard.verify(stage)===true,'Missing laboratory authorization');
    const actual=currentFileData.filename,expected=guard.filename;
    check(apiVersion.GetRealScriptApiVersion()===9&&!globalThis[Symbol.for('bazis-mcp.resident-host')]&&
      !globalThis[Symbol.for('bazis-mcp.bridge')]&&typeof actual==='string'&&actual.length>0&&
      typeof expected==='string'&&actual.toLowerCase()===expected.toLowerCase(),'Wrong document or host');
    return currentFileData.model;
  }
  function buildPanels() {
    const model=document('build-panels');
    check(model.Count===0&&bench.panels.length===8&&bench.sites.length===16,'Wrong specimen');
    const material=bench.stock.material+'\r'+bench.stock.code;
    const active=()=>{
      const {name,thickness,width}=materialData.GetActiveMaterial();
      check(typeof name==='string'&&[thickness,width].every(Number.isFinite),'Unreadable active material');
      return [name,thickness,width];
    };
    const prior=active();
    try {
      materialData.SetupActiveMaterial(material,16,0);
      for(const p of bench.panels) {
        const o=objects3d.NewPanel(...p.faceSizeMm,objects3d.PanelOrientation.front,model);
        o.Name=p.identity;
        o.Designation=p.identity;
        o.Orient(vec(p.localZ),vec(p.localY));
        o.Position=vec(p.panelOriginMm);
        o.Build();
        check(o.Thickness===16&&o.MaterialName===material,'Wrong synthetic panel stock');
        tag(o,p.identity);
      }
    } finally {
      materialData.SetupActiveMaterial(...prior);
      check(active().every((v,i)=>v===prior[i]),'Active material restoration failed');
    }
    return snapshot();
  }

  function snapshot() {
    const model=document('read'),tree=[],bores=[],links=[],panels=new Map(),carriers=new Map();
    const observed={tree,bores,links,pilots:[],countersinks:[]};
    const calc=api.NewHoleDrilling();
    const hole=h=>({at:xyz(h.Position),axis:xyz(h.Direction),d:h.Diameter,t:h.Depth,drillMode:h.DrillMode});
    let budget=100000;
    function mesh(o,row) {
      const count=o.TriCount(),surfaces=o.TriListsCount;
      check(Number.isSafeInteger(count)&&count>=0&&count<=budget&&
        Number.isSafeInteger(surfaces)&&surfaces>=0&&surfaces<=10000,'Invalid mesh inventory');
      budget-=count;
      row.triangles=count;
      row.vertices=[];
      for(let i=0;i<surfaces;i++) {
        const list=o.TriLists[i];
        check(Number.isSafeInteger(list.Count)&&list.Count>=0&&row.vertices.length/3+list.Count<=count,
          'Invalid mesh surface');
        for(let j=0;j<list.Count;j++) {
          const t=list.Triangles[j];
          row.vertices.push(xyz(t.Vertex1),xyz(t.Vertex2),xyz(t.Vertex3));
        }
      }
      check(row.vertices.length===3*count,'Incomplete triangle inventory');
    }
    function visit(group,parentUid) {
      rows(group.Count,i=>{
        const o=group.Objects[i],panel=objectTypeChecker.ObjectIsPanel(o),fast=objectTypeChecker.ObjectIsFastener(o);
        const row={uid:uid(o),parentUid,id:id(o)??null,name:o.Name,kind:panel?'panel':fast?'fastener':'other'};
        check(tree.length<128&&tree.every(t=>t.uid!==row.uid),'Invalid native tree');
        tree.push(row);
        row.localFrame=axes.map(v=>xyz(o.ObjectToLocal(vec(v))));
        row.frame=axes.map(v=>xyz(o.ToGlobal(vec(v))));
        row.lo=xyz(o.GabMin);row.hi=xyz(o.GabMax);
        if(panel||fast)mesh(o,row);
        if(panel) {
          Object.assign(row,{material:o.MaterialName,thickness:o.Thickness,designation:o.Designation,
            cuts:o.Cuts.Count,bands:o.Butts.Count,plastics:o.Plastics.Count,bent:o.Bent,
            contour:rows(o.Contour.Count,j=>{
              const segment=o.Contour.Objects[j];check(segment.IsLine(),'Expected rectangular contour');
              const l=segment.AsLine();return [[l.Pos1.x,l.Pos1.y],[l.Pos2.x,l.Pos2.y]];
            })});
          check(row.id&&!panels.has(row.id),'Missing or duplicate panel identity');
          panels.set(row.id,o);
        }
        if(fast) {
          row.datum=o.DatumMode??null;
          row.definitions=rows(o.Holes.Count,j=>hole(o.Holes.Items[j]));
          carriers.set(row.uid,o);
        }
        if(o.List)visit(o,row.uid);
      });
    }
    try {
      visit(model,null);
      for(const p of panels.values())calc.AddBody(p);
      for(const f of carriers.values())calc.AddFastener(f);
      calc.DrillHoles();
      for(const [panelId,p] of panels) {
        // An undrilled body can be absent. The independent checker requires every planned hole.
        const info=calc.Bodies.FindBodyInfo(p);
        if(!info)continue;
        rows(info.Holes.Count,i=>{
          const h=info.Holes.Items[i];
          const bore={...hole(h),panelId,body:uid(h.Body),carrier:uid(h.Fastener)};
          bores.push(bore);
          if(Math.abs(bore.d-5)<.001)observed.pilots.push(bore);
          if(Math.abs(bore.d-10)<.001)observed.countersinks.push(bore);
          check(bore.body===uid(p)&&carriers.has(bore.carrier),'Foreign drilling association');
        });
      }
      for(const joint of bench.recipe.workshopHardware.joints) {
        const pair=[joint.receiverId,joint.identity];
        const targets=pair.map(k=>panels.get(k));
        check(targets.every(Boolean),'Missing connected panel');
        const hits=api.FindConnectedFasteners(...targets);
        links.push({pair,carriers:rows(hits.length,i=>uid(hits[i]))});
      }
      return observed;
    } catch(error) {
      guard.recordSnapshot?.('partial',observed);
      throw error;
    }
  }

  let dialogs=0;
  function select(kind,reference) {
    document('select-'+kind);
    const path=reference?null:guard.checkPinnedFile(kind);
    check(reference||typeof path==='string'&&/\.f3d$/i.test(path),'Unpinned source');
    const info=reference?api.CreateFurnitureInfo():api.CreateFurnitureInfo(path);
    const errors=[];
    function observe(field,get) {
      try {return get()??null;}
      catch(error) {errors.push(field+': '+String(error));return null;}
    }
    const accepted=!reference||observe('ChooseFurnitureInfo',()=>{
      dialogs++;
      return api.ChooseFurnitureInfo(info,api.PARAM_FASTENER_FILTER_ALL,api.DATUM_MODE_FILTER_ALL);
    });
    // Read each API 9 field independently. Preserve even a cancelled or partially unreadable choice.
    const FileName=observe('FileName',()=>info.FileName),p=observe('Params',()=>info.Params);
    const Params=p?{Name:observe('Name',()=>p.Name),FastType:observe('FastType',()=>p.FastType),
      DatumMode:observe('DatumMode',()=>p.DatumMode)}:null;
    const datum=observe('FindDatumMode',()=>info.FindDatumMode());
    const data={accepted,FileName,Params,datum,FindDatumMode:datum,errors};
    guard.recordSelection(kind,data);
    check(accepted===true&&!errors.length,'Cancelled or incomplete selection');
    document('selected-'+kind);
    check(reference||FileName===path&&guard.checkPinnedFile(kind)===path,'File selection changed');
    return {info,data};
  }

  function mount(route) {
    const reference=route==='reference';
    check(reference||route==='f3d','Unsupported probe route');
    const selections={},chosen={},mounts=[];
    const kinds=['connector','dowel'];
    for(const kind of kinds) {
      const {info,data}=select(kind,reference);
      selections[kind]=data;
      chosen[kind]=info;
    }
    const types=api.paramFastType;
    check(types===undefined || (types?.screw===1 && types.pin===3),'Unexpected paramFastType constants');
    for(const kind of kinds) {
      const data=selections[kind];
      check(api.datumMode.faceButt===3&&data.datum===3&&guard.confirmArticle(kind,data)===true,
        'Unsupported article or datum: '+kind);
    }
    const before=snapshot();
    check(guard.confirmBefore(before)===true,'Unverified panel tree');
    for(const site of bench.sites) {
      const model=document('mount-'+site.id);
      const roots=rows(model.Count,i=>model.Objects[i]);
      const [side,butt]=site.panelIds.map(k=>roots.find(o=>id(o)===k));
      check(side&&butt&&!roots.some(o=>id(o)===site.id),'Missing pair or duplicate placement');
      const pin=()=>check(reference||guard.checkPinnedFile(site.kind)===selections[site.kind].FileName,
        'Source changed during mount');
      pin();
      try {
        // faceButt takes the end panel first. Receipts and link queries stay side-first.
        const result=api.MountFurniture(chosen[site.kind],{panel1:butt,panel2:side,position:vec(site.seam),furnOwner:model});
        pin();
        check(result&&model.Count===roots.length+1&&objectTypeChecker.ObjectIsFastener(result)&&!result.List&&
          !roots.some(o=>uid(o)===uid(result))&&rows(model.Count,i=>uid(model.Objects[i])).includes(uid(result)),
          'Expected one new rigid fitting: '+site.id);
        tag(result,site.id);
        mounts.push({id:site.id,panelIds:site.panelIds,position:site.seam,uid:uid(result)});
      } catch(error) {
        try {guard.recordSnapshot?.('unexpected-mount',snapshot());}
        catch(diagnostic) {throw Error(String(error)+' / snapshot: '+String(diagnostic));}
        throw error;
      }
    }
    return {dialogs,selections,before,mounts,mounted:snapshot()};
  }
  return {buildPanels,mount,snapshot};
}
