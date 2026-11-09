const puppeteer = require('/tmp/pp/node_modules/puppeteer-core');
const fs=require('fs');
(async()=>{
  const [page_, outDir, q='med']=process.argv.slice(2);
  fs.mkdirSync(outDir,{recursive:true});
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:[...require('../../../../tools/chrome.cjs').MUTE, '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-file-access-from-files','--no-sandbox']});
  const p=await b.newPage(); p.on('console',m=>console.log('PAGE',m.text())); p.on('pageerror',e=>console.log('ERR',e.message));
  await p.goto('file:///workspace/scout-smash/prototype/'+page_+'?q='+q+'&w=1280&h=720'+(process.env.EXTRA||''));
  await p.waitForFunction('window.SHEET_READY',{timeout:600000});
  const out=await p.evaluate('window.__CAPTURE||window.__EXPORT');
  for(const o of out){ const f=`${outDir}/${o.venue}_${o.view||o.key}.${o.ext||'png'}`; fs.writeFileSync(f,Buffer.from(o.dataUrl.split(',')[1],'base64')); console.log(f, o.drawCalls??'', o.triangles??'', JSON.stringify(o.lightmap||'')); }
  await b.close();
})();
