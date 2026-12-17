import {cpSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import postcss from 'postcss';
import fluidUnits from './fluid-units.mjs';
import {inlineCss} from './inline-css.mjs';
import {createHash} from 'node:crypto';
const source='../'+(process.env.OUT_DIR||'dist-next');
// Compatibility entry for existing workspace routes: the same page, kept out of search results.
writeFileSync(source+'/app.html', readFileSync(source+'/index.html','utf8').replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex,nofollow">'));
// Policy pages load the workspace's own stylesheet and selection animation, so both share one set of rules.
const styles=readFileSync(source+'/index.html','utf8').match(/<link rel="stylesheet"[^>]*href="\/assets\/[^"]+\.css">/g);
if(!styles)throw new Error('Workspace stylesheet not found in the build.');
cpSync('src/core/selectionMotion.js',source+'/legal/selection-motion.js');
cpSync('src/core/themeWave.js',source+'/legal/theme-wave.js');
const marketing=JSON.parse(readFileSync('marketing-pages.json','utf8')).map(([path])=>source+path+'/index.html');
for(const p of [...marketing,...readdirSync(source+'/legal').filter(x=>x.endsWith('.html')).map(name=>source+'/legal/'+name)]){writeFileSync(p,readFileSync(p,'utf8').replace(/<link rel="stylesheet" href="(\/legal\/)?legal-shell\.css">/,tag=>styles.join('')+tag));}
// The pages' own stylesheets are copied as they are, so size them the same way as the workspace.
for(const file of ['marketing.css',...readdirSync(source+'/legal').filter(x=>x.endsWith('.css')).map(name=>'legal/'+name)]){const p=source+'/'+file;writeFileSync(p,postcss([fluidUnits()]).process(readFileSync(p,'utf8'),{from:p}).css);}
// After the stylesheet links are in place, the overview pages get them trimmed and built in.
inlineCss(source,JSON.parse(readFileSync('marketing-pages.json','utf8')).map(([path])=>path+'/index.html'));
// These scripts keep their names between releases, so their address carries the content's fingerprint:
// a browser that already stored the old file fetches the new one.
const unhashed=['marketing.js',...readdirSync(source+'/legal').filter(x=>/\.(js|css)$/.test(x)).map(name=>'legal/'+name)];
const version=createHash('sha256').update(unhashed.map(f=>readFileSync(source+'/'+f)).join()).digest('hex').slice(0,10);
for(const name of readdirSync(source+'/legal').filter(x=>x.endsWith('.js'))){const p=source+'/legal/'+name;writeFileSync(p,readFileSync(p,'utf8').replace(/(from\s+["']\.\/[\w-]+\.js)(["'])/g,(_,a,q)=>a+'?v='+version+q));}
for(const p of [...marketing,...readdirSync(source+'/legal').filter(x=>x.endsWith('.html')).map(name=>source+'/legal/'+name)]){writeFileSync(p,readFileSync(p,'utf8').replace(/((?:src|href)=")((?:\/legal\/|\/)?[\w-]+\.(?:js|css))(")/g,(all,a,url,q)=>unhashed.some(f=>f===url.replace(/^\//,'')||f==='legal/'+url)?a+url+'?v='+version+q:all));}
// Merge only: legacy dist modules are source dependencies of the React workspace.
cpSync(source,'../dist',{recursive:true});
for(const file of ['index.html','app.html']){const p='../dist/'+file;let h=readFileSync(p,'utf8');writeFileSync(p,h);}
console.log('Mirrored build into web/dist without removing legacy workspace modules.');
