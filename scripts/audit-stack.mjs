import { readdir, readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
const skip = new Set(['node_modules','.git','dist','target','.gradle']);
const counts = { javascript:0, vue:0, rust:0, java:0, go:0, css:0, glsl:0, typescript:0 };
async function scan(dir) {
  for (const e of await readdir(dir,{withFileTypes:true})) {
    if(e.isDirectory()){if(!skip.has(e.name)) await scan(join(dir,e.name));continue;}
    const ext=extname(e.name);
    const key={'.js':'javascript','.mjs':'javascript','.vue':'vue','.rs':'rust','.java':'java','.go':'go','.css':'css','.glsl':'glsl','.ts':'typescript','.tsx':'typescript'}[ext];
    if(key) counts[key]+=(await readFile(join(dir,e.name),'utf8')).length;
  }
}
await scan(process.cwd());
const total=Object.values(counts).reduce((a,b)=>a+b,0)||1;
console.log(JSON.stringify({measuredCharacters:counts,composition:Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,+(100*v/total).toFixed(2)])),typescriptFiles:counts.typescript},null,2));
if(counts.typescript) process.exit(1);