// Local CLI only. No output path, filename or directory name comes from XML or a manifest.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {canonicalEvidence,readSingleLinkFile,requireLocal} from './local-files.mjs';

function createDirectory(dirs,index,parent,auto){
  const target=auto?path.join(parent,'xml-review-'+randomUUID()):parent;
  requireLocal(target);
  const name=path.basename(target);
  if(!name||path.resolve(target)!==target||/[<>:"|?*\x00-\x1f]|[. ]$/.test(name)||
    /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(name))
    throw Error('Invalid XML report destination.');
  const base=path.dirname(target);
  canonicalEvidence(base,'directory');
  for(let p=base;;p=path.dirname(p)){
    if(dirs.some(dir=>path.relative(path.resolve(dir),p)==='')||
        ['.git','manifest.json','host.json'].some(file=>fs.lstatSync(path.join(p,file),{throwIfNoEntry:false})))
      throw Error('XML reports must be outside checkouts and packages.');
    if(path.dirname(p)===p)break;
  }
  // mkdir without recursive or an existence check reserves the directory exclusively.
  fs.mkdirSync(target,{mode:0o700});
  canonicalEvidence(target,'directory');
  const stat=fs.lstatSync(target,{bigint:true});
  return {target,stat,location:auto?{besidePackage:index,directory:name}:{explicit:true}};
}

function checkDirectory({target,stat}){
  canonicalEvidence(target,'directory');
  const current=fs.lstatSync(target,{bigint:true});
  if(!stat.ino||stat.ino!==current.ino||stat.dev!==current.dev)throw Error('XML report directory changed.');
}

// Each automatic folder is private to one package parent. Only a caller-selected
// destination can collect results across parents. Create after package checks.
export function xmlReportWriter(dirs,destination){
  const outputs=new Map();
  return (index,report)=>{
    if(!Number.isInteger(index)||index<1||index>dirs.length)throw Error('Invalid XML report index.');
    const auto=destination===true;
    const group=auto?path.dirname(path.resolve(dirs[index-1])):destination;
    if(!outputs.has(group))outputs.set(group,createDirectory(dirs,index,group,auto));
    return publish(outputs.get(group),'xml-'+String(index).padStart(2,'0')+'.json',report);
  };
}

export function writeOrderPassport(dirs,destination,passport){
  return publish(createDirectory(dirs,1,destination,false),'order-revision.json',passport);
}

// Keep a working order and all its intermediate outputs outside the source
// package. An interrupted cycle retains its evidence in the reserved folder.
export function reserveOrderDirectory(dirs,destination){
  return createDirectory(dirs,1,destination,false).target;
}

// Both offline reports reserve a fresh private directory and fixed leaf.
function publish(output,file,report){
    const {target,location}=output;
    checkDirectory(output);
    const final=path.join(target,file),pending=final+'.pending';
    const data=Buffer.from(JSON.stringify(report,null,2)+'\n');
    fs.writeFileSync(pending,data,{flag:'wx',mode:0o600});
    if(!readSingleLinkFile(pending,data.length,{exactSize:true}).equals(data))throw Error('XML report changed.');
    fs.linkSync(pending,final);
    fs.unlinkSync(pending);
    if(!readSingleLinkFile(final,data.length,{exactSize:true}).equals(data))throw Error('Published XML report changed.');
    checkDirectory(output);
    return {...location,file};
}
