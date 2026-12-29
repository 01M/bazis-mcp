// Standalone API 9 entry. Embedded only by local preparation. No RPC.
function confirmJoinerySelection(kind,data,cards,mode,source) {
  if (data.accepted!==true || !Array.isArray(data.errors) || data.errors.length!==0 ||
      data.datum!==3 || data.FindDatumMode!==3 || typeof data.FileName!=='string') return false;
  if (mode==='f3d') {
    if (data.FileName!==source(kind)) return false;
    if (data.Params===null) return true;
  } else if (mode!=='reference') return false;
  // The pin can store zero even when FindDatumMode resolves faceButt.
  const p=data.Params;
  return p?.Name===cards[kind].label && (kind==='connector'
    ? p.FastType===1 && p.DatumMode===3
    : kind==='dowel' && p.FastType===3 && (p.DatumMode===0 || p.DatumMode===3));
}

function runJoineryProbe({grant,bench,edited},evidence) {
  const {probeId,revision,mode,dir,issuedAt,expiresAt}=grant;
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const hash=data=>createHash('sha256').update(data).digest('hex');
  const grantSha256=hash(JSON.stringify(grant));
  const same=(a,b)=>typeof a==='string' && a.toLowerCase()===b.toLowerCase();
  const pathOf=name=>path.join(dir,name);
  const file=name=>readSingleLinkFile(pathOf(name),128*1024*1024,{nativeSpelling:false});
  const load=name=>JSON.parse(file(name).toString('utf8').replace(/^\uFEFF/,''));
  const present=name=>fs.lstatSync(pathOf(name),{throwIfNoEntry:false})!==undefined;
  const prefix=edited?'edited/':'',output='export/'+probeId+'.b3d';
  const start='Start-JoineryProbe.b3d',anchor='anchor.b3d',candidate='candidate.b3d';
  const receipt=prefix+'receipt.json',failure=prefix+'failure.json',marker=prefix+'probe-attempted';
  const write=(name,data)=>{
    privateDirectory(path.dirname(pathOf(name)));
    fs.writeFileSync(pathOf(name),JSON.stringify(data),{flag:'wx'});
  };
  const pin=(name,digest)=>{
    const data=file(name);
    check(hash(data)===digest,'Pin mismatch '+name);
    return data;
  };
  const record={probeId,revision,grantSha256,api:9,route:edited?'edited':mode,
    engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false};
  let stage='preflight',current=edited?'edited/result.b3d':start,attempt,restoring=false,started=false;
  const ownDocument=()=>check(process.platform==='win32' && apiVersion.GetRealScriptApiVersion()===9 &&
    !globalThis[Symbol.for('bazis-mcp.resident-host')] && !globalThis[Symbol.for('bazis-mcp.bridge')] &&
    same(currentFileData.filename,pathOf(current)),'Unexpected host or owning document');
  function validTime() {
    const now=Date.now();
    check(Number.isSafeInteger(issuedAt) && Number.isSafeInteger(expiresAt) && expiresAt-issuedAt===3600000 &&
      issuedAt<=now && now<expiresAt,'Expired or invalid probe grant');
    return now;
  }
  function source(kind) {
    check(mode==='f3d' && ['connector','dowel'].includes(kind),'No file scope');
    const name=kind+'.f3d';
    pin(name,grant.sourcePins[kind]);
    return pathOf(name);
  }
  function checkPins() {
    pin('grant.json',grantSha256);
    pin('cards.json',grant.cardsSha256);
    check(pin(start,grant.seedSha256).subarray(0,4).toString()==='BZ85','Wrong seed header');
    pin(anchor,grant.seedSha256);
    if (mode==='f3d') {
      source('connector');
      source('dowel');
      const parent=privateDirectory(path.join(path.dirname(dir),grant.referenceId));
      for (const name of ['receipt.json','witness.json','export.xml'])
        check(hash(readSingleLinkFile(path.join(parent,name),128*1024*1024))===grant.referenceFiles[name],'Reference changed');
      for (const name of ['failure.json','revoked.json'])
        check(!fs.lstatSync(path.join(parent,name),{throwIfNoEntry:false}),'Invalidated reference');
    }
    if (edited) {
      pin(output,record.inputSha256);
      pin('edited/result.b3d',record.modelSha256);
    } else if (record.modelSha256) {
      pin(candidate,record.modelSha256);
      if (record.publishedFile) pin(output,record.modelSha256);
    }
  }
  function verify(operation) {
    ownDocument();
    validTime();
    privateDirectory(dir);
    check(!['revoked.json','failure.json',prefix+'revoked.json',failure,receipt].some(present),'Revoked or consumed');
    if (attempt) pin(marker,hash(JSON.stringify(attempt)));
    // The file mount itself pins its selected source on both sides of the
    // call. Re-read the entire package at each phase and around each dialog.
    if (operation?.startsWith('mount-')) pin('grant.json',grantSha256);
    else checkPins();
    return true;
  }
  function restore() {
    // Only this fixed recovery is permitted after timeout or revocation.
    restoring=true;
    ownDocument();
    pin(anchor,grant.seedSha256);
    check(modelIOOperations.LoadModelFromFile(pathOf(anchor))===true,'Anchor load failed');
    current=anchor;
    ownDocument();
    pin(anchor,grant.seedSha256);
    check(currentFileData.model.Count===0,'Anchor is not empty');
    record.anchorRestored=true;
  }

  try {
    check(/^joinery-[a-f0-9]{32}$/.test(probeId) && /^[a-f0-9]{40}$/.test(revision) &&
      path.basename(dir)===probeId && path.basename(path.dirname(dir))==='evidence' &&
      (mode==='reference' && !edited || mode==='f3d' && /^joinery-[a-f0-9]{32}$/.test(grant.referenceId)) &&
      grant.authorizeLab===true && grant.authorizeSave===true &&
      Object.keys(record).filter(k=>record[k]===false).every(k=>grant[k]===false),'Invalid probe scope');
    privateDirectory(dir);
    const manifest=load('manifest.json');
    check(manifest.grant.sha256===grantSha256,'Grant changed');
    if (edited) {
      const transfer=load('receipt.json'),model=file(current);
      check(transfer.grantSha256===grantSha256 && transfer.cleanStop===true && transfer.anchorRestored===true &&
        transfer.route==='f3d' && transfer.probeId===probeId && present('probe-attempted') && present('save-attempted') &&
        model.subarray(0,4).toString()==='BZ85' && hash(model)!==transfer.modelSha256,'Expected a changed transfer copy');
      record.inputSha256=transfer.modelSha256;
      record.modelSha256=hash(model);
    } else {
      privateDirectory(pathOf('export'));
      check(!['save-attempted',candidate,output,'export/pending.b3d','selection-connector.json','selection-dowel.json'].some(present),
        'Outputs already present');
    }
    verify();
    const cards=load('cards.json');
    evidence.checkCards(cards);
    record.dowelBottomClearanceMm=evidence.dowelClearance(cards);
    attempt={probeId,grantSha256,at:validTime()};
    write(marker,attempt);
    const guard={
      get filename(){return pathOf(current);},
      verify,checkPinnedFile:source,
      recordSelection(kind,data) {
        check(!edited && ['connector','dowel'].includes(kind),'Unexpected selection');
        write('selection-'+kind+'.json',data);
        (record.selections??={})[kind]=data;
      },
      recordSnapshot(label,snap) {record.diagnostic={label,snap};},
      confirmArticle(kind,data) {
        // Both raw selections are already on disk. The declared Params.Name
        // and the mounted object's nativeName are independent exact pins.
        return confirmJoinerySelection(kind,data,cards,mode,source);
      },
      confirmBefore(snap) {return evidence.checkSnapshot(bench,snap,cards,true);}
    };
    const probe=joineryProbe(guard,bench);
    const validate=snap=>evidence.checkSnapshot(bench,snap,cards);
    function stable(snap) {
      validate(snap);
      evidence.compareSnapshots(record.mounted,snap);
    }
    function reopen(name,label) {
      stage='reload-'+label;
      verify();
      pin(name,record.modelSha256);
      check(modelIOOperations.LoadModelFromFile(pathOf(name))===true,'Reload failed '+label);
      current=name;
      verify();
      record[label]=probe.snapshot();
      stable(record[label]);
      record[label+'Reopened']=true;
    }
    if (edited) {
      stage='inspect-copy';
      record.published=probe.snapshot();
      validate(record.published);
      evidence.compareSnapshots(load('receipt.json').published,record.published,true);
    } else {
      stage='build';
      verify();
      check(currentFileData.model.Count===0,'Start model is not empty');
      started=true;
      record.before=probe.buildPanels();
      guard.confirmBefore(record.before);
      stage='mount';
      Object.assign(record,probe.mount(mode));
      check(record.dialogs===(mode==='reference'?2:0),'Unexpected dialog count');
      validate(record.mounted);
      check(record.before.tree.every(p=>record.mounted.tree.some(r=>r.id===p.id && r.uid===p.uid)),
        'Panel replaced during mount');
      if (mode==='f3d') {
        const ref=path.join(path.dirname(dir),grant.referenceId,'receipt.json');
        const bytes=readSingleLinkFile(ref,128*1024*1024);
        check(hash(bytes)===grant.referenceFiles['receipt.json'],'Reference changed');
        evidence.compareSnapshots(JSON.parse(bytes.toString('utf8')).published,record.mounted);
      }
      stage='commit';
      verify();
      historyOperations.CommitCurrentChanges('Joinery probe '+probeId);
      verify();
      stable(probe.snapshot());
      stage='save-candidate';
      verify();
      check(!present(candidate),'Occupied candidate');
      write('save-attempted',{probeId,grantSha256,at:validTime()});
      modelIOOperations.SaveModelToFile(pathOf(candidate));
      const data=file(candidate);
      record.modelSha256=hash(data);
      check(data.subarray(0,4).toString()==='BZ85' && record.modelSha256!==grant.seedSha256,'Invalid candidate');
      verify();
      stable(probe.snapshot());
      reopen(candidate,'candidate');
      stage='publish';
      verify();
      privateDirectory(pathOf('export'));
      const pending='export/pending.b3d';
      fs.writeFileSync(pathOf(pending),pin(candidate,record.modelSha256),{flag:'wx'});
      pin(pending,record.modelSha256);
      verify();
      fs.linkSync(pathOf(pending),pathOf(output));
      record.publishedFile=true;
      fs.unlinkSync(pathOf(pending));
      reopen(output,'published');
      record.independentReadback=true;
      stage='restore';
      restore();
    }
    stage='finish';
    verify();
    write(receipt,{...record,cleanStop:true});
  } catch (error) {
    if (restoring && !record.anchorRestored) record.recoveryError=String(error.message);
    if (started && !restoring) {
      try {restore();} catch (recovery) {record.recoveryError=String(recovery.message);}
    }
    if (!present(failure)) write(failure,{...record,stage,message:String(error.message),retryAllowed:false,cleanStop:false});
    throw error;
  }
}
