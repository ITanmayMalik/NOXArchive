import {cpSync,readFileSync,writeFileSync} from 'node:fs';
const source='../'+(process.env.OUT_DIR||'dist-next');
// Compatibility entry for existing workspace routes: the same page, kept out of search results.
writeFileSync(source+'/app.html', readFileSync(source+'/index.html','utf8').replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex,nofollow">'));
// Merge only: legacy dist modules are source dependencies of the React workspace.
cpSync(source,'../dist',{recursive:true});
for(const file of ['index.html','app.html']){const p='../dist/'+file;let h=readFileSync(p,'utf8');writeFileSync(p,h);}
console.log('Mirrored build into web/dist without removing legacy workspace modules.');
