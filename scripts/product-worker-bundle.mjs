// Assemble only trusted, repository-local source; tolerate Git's Windows EOL conversion.
export function bundleProductWorker({runtime,planner,worker,bridge,grant,hingedRuntime='',compositionRuntime=''}){
  const lf=s=>s.replace(/\r\n?/g,'\n');
  runtime=lf(runtime);
  const start='(() => {\n  const grant=null; // BAZIS_MOVENTO_GRANT';
  const entry=runtime.lastIndexOf(start);
  if(entry<=0||runtime.indexOf(start)!==entry)throw Error('Missing or ambiguous standalone runtime entry.');
  const core=runtime.slice(0,entry);
  const marker='const productGrant = null; // BAZIS_PRODUCT_WORKER';
  bridge=lf(bridge);
  if(bridge.split(marker).length!==2)throw Error('Missing or ambiguous worker grant marker.');
  return 'const productPlanner=(()=>{\n'+lf(planner).replace(/^export /gm,'')+
    '\nreturn {planTemplateBatch,equivalent,resizeHingedWidth,resizeHingedDepth,planHingedSeedDimensions};})();\n'+core+'\n'+lf(hingedRuntime)+'\n'+lf(compositionRuntime)+'\n'+lf(worker)+'\n'+
    bridge.replace(marker,()=> 'const productGrant = '+JSON.stringify(grant)+'; // BAZIS_PRODUCT_WORKER');
}
