import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {property} from '../fixtures/property.mjs';
import {bundleMeasuredDraftScript, bundleMeasuredDraftLibrary, exactMeasuredDraftScript,
  loadMeasuredDraftSources} from '../scripts/measured-draft-bundle.mjs';

test('template cache binds every source and never reuses an earlier grant', () => {
  const sources = loadMeasuredDraftSources();
  const bundle = grant => bundleMeasuredDraftScript({...sources, grant});
  const first = bundle({projectId:'first'});
  const second = bundle({projectId:'second'});
  assert.equal(second.implementationSha256, first.implementationSha256);
  assert.notEqual(second.scriptSha256, first.scriptSha256);
  assert.ok(second.script.includes('const measuredDraftGrant = {"projectId":"second"};'));
  assert.ok(!second.script.includes('{"projectId":"first"}'));
  assert.equal(bundleMeasuredDraftLibrary(sources).implementationSha256, first.implementationSha256);
  // Reuse the very same object. Neither its identity nor any one source
  // (e.g. the runtime) is enough to identify the complete implementation.
  for (const key of Object.keys(sources)) {
    const original = sources[key];
    const marker = '// changed ' + key;
    sources[key] += '\n' + marker + '\n';
    const changed = bundle({projectId:'first'});
    assert.notEqual(changed.implementationSha256, first.implementationSha256, key);
    assert.notEqual(changed.scriptSha256, first.scriptSha256, key);
    assert.ok(changed.script.includes(marker), key);
    sources[key] = original;
  }
  assert.deepEqual(bundle({projectId:'first'}), first);
  sources.planSource += '\nconst broken = ;';
  assert.throws(() => bundle(null), SyntaxError);
});

test('script shortcut requires the reconstructed digest and every byte', () => {
  const rebuilt = bundleMeasuredDraftScript({...loadMeasuredDraftSources(), grant:{projectId:'example'}});
  const bytes = Buffer.from(rebuilt.script);
  assert.ok(exactMeasuredDraftScript(bytes, rebuilt));
  assert.ok(!exactMeasuredDraftScript(bytes, {...rebuilt, scriptSha256:'0'.repeat(64)}));
  property('measured-source-single-byte', 32, ({int}) => {
    const changed = Buffer.from(bytes);
    changed[int(0, bytes.length - 1)] ^= 1 << int(0, 7);
    assert.ok(!exactMeasuredDraftScript(changed, rebuilt));
    const scriptSha256 = createHash('sha256').update(changed).digest('hex');
    assert.ok(!exactMeasuredDraftScript(changed, {...rebuilt, scriptSha256}));
  });
});
