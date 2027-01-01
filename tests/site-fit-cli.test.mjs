import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sitePair,siteSurvey,finishedSiteSurvey} from '../fixtures/site-fit.mjs';

test('site CLI reports a blocked survey without losing diagnostics or granting approval',t=>{
  const root=mkdtempSync(join(tmpdir(),'site-review-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const r=sitePair({thickness:16,shelfGap:6}),p=join(root,'order.json'),q=join(root,'survey.json');
  writeFileSync(p,JSON.stringify(r));
  const run=(s,expected)=>{
    writeFileSync(q,'\uFEFF'+JSON.stringify(s));
    const check=spawnSync(process.execPath,['scripts/Check-SiteFit.mjs','--survey',q,'--recipe',p],
      {encoding:'utf8',windowsHide:true});
    assert.ifError(check.error);
    assert.equal(check.stderr,'');
    const report=JSON.parse(check.stdout);
    assert.equal(report.status,expected);
    assert.equal(report.siteFitVerified,false);
    assert.equal(report.productionApproved,false);
    assert.equal(report.unknowns.includes('headsMm'),expected==='blocked');
    assert.equal(report.geometry.widthMm,1000);
    return check.status;
  };
  assert.equal(run(siteSurvey(),'blocked'),1);
  assert.equal(run(finishedSiteSurvey(),'review'),0);
  const invalid=spawnSync(process.execPath,['scripts/Check-SiteFit.mjs','--recipe',p,'--recipe',q],
    {encoding:'utf8',windowsHide:true});
  assert.equal(invalid.status,1);
  assert.match(invalid.stderr,/Usage:/);
  assert.equal(invalid.stdout,'');
});
