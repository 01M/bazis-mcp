import test from 'node:test';
import assert from 'node:assert/strict';
import {sitePair,siteSurvey} from '../fixtures/site-fit.mjs';
import {drawingSources,readOrderAlbum} from '../scripts/order-album.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('drawing CLI issues a diagnostic album and refuses altered site evidence',t=>{
  // The Windows runner can expose TEMP via an 8.3 name. Evidence intake
  // deliberately requires the expanded path, including every ancestor.
  const root=realpathSync.native(mkdtempSync(join(tmpdir(),'survey-album-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const recipe=sitePair({centerGapMm:2}),survey=siteSurvey(),dir=join(root,'album');
  const file=(name,value)=>{
    const path=join(root,name+'.json');
    writeFileSync(path,JSON.stringify(value));
    return path;
  };
  const result=JSON.parse(execFileSync(process.execPath,['scripts/Generate-MeasuredDrawings.mjs',
    '--recipe',file('recipe',recipe),'--site-survey',file('survey',survey),'--out',dir,
    '--layout','compact-rd','--no-dxf','--no-pdf'],{encoding:'utf8',windowsHide:true}));
  assert.deepEqual([result.ok,result.siteFitStatus,result.siteFitVerified],[true,'blocked',false]);
  const sources=drawingSources(recipe,null,null,survey);
  assert.ok(readOrderAlbum(dir,sources).bytes>0);
  const report=join(dir,'drawings-report.json'),data=JSON.parse(readFileSync(report,'utf8'));
  data.siteFit.status='review';
  writeFileSync(report,JSON.stringify(data));
  assert.throws(()=>readOrderAlbum(dir,sources),/survey evidence/);
});
