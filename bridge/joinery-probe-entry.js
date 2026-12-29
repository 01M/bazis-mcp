(function startProbe(dir,edited,manifestPin) {
  'use strict';
  const fs=require('fs'),path=require('path'),base=edited?path.join(dir,'edited'):dir;
  const canonical=file=>fs.realpathSync.native(file).toLowerCase()===file.toLowerCase();
  function read(file,pin) {
    const stat=fs.lstatSync(file);
    if(!canonical(file)||!stat.isFile()||stat.nlink!==1||stat.size!==pin.bytes) throw Error('Invalid probe file '+path.basename(file));
    const bytes=fs.readFileSync(file);
    if(bytes.length!==pin.bytes||require('crypto').createHash('sha256').update(bytes).digest('hex')!==pin.sha256)
      throw Error('Probe pin mismatch '+path.basename(file));
    return bytes;
  }
  execution.ContinueExecution();
  setTimeout(()=>{
    try {
      const manifest=JSON.parse(read(path.join(dir,'manifest.json'),manifestPin).toString('utf8'));
      const grant=JSON.parse(read(path.join(dir,'grant.json'),manifest.grant).toString('utf8'));
      if(grant.dir!==dir) throw Error('Wrong probe directory');
      const filename='joinery-body.js',bytes=read(path.join(base,filename),edited?manifest.editBody:manifest.body);
      const body=new (require('vm').Script)(bytes.toString('utf8'),{filename}).runInThisContext();
      body({grant,require,Buffer,process,Date,globalThis,apiVersion,fastenerOperations,objectData,geometry3d,
        materialData,objects3d,objectTypeChecker,historyOperations,modelIOOperations,
        currentFileData:{get filename(){return currentFileData.filename;},get model(){return currentFileData.model;}}});
    } catch(error) {
      const message=String(error.message),failure=path.join(base,'failure.json');
      try {
        for(let p=base;;p=path.dirname(p)) {
          if(path.basename(p).toLowerCase()==='.git'||fs.lstatSync(path.join(p,'.git'),{throwIfNoEntry:false}))
            throw Error('Unsafe diagnostic directory');
          if(path.dirname(p)===p) break;
        }
        if(canonical(base)&&!fs.existsSync(failure))
          fs.writeFileSync(failure,JSON.stringify({stage:'loader',message,retryAllowed:false,cleanStop:false}),{flag:'wx'});
      } catch(diagnostic) {console.error(String(diagnostic.message));}
      console.error(message);
    } finally {execution.CancelExecution();}
  },50);
})
