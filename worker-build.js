'use strict';
const fs=require('node:fs');
const path=require('node:path');
const target=process.argv[2]||'dist/server';
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
let source='const modules={},cache={};\n';
for (const id of ['service/api','src/request','src/address','src/brief','src/merchant']) {
  const text=read(id+'.js').replace(/require\('([.][^']+)'\)/g,(_,dep)=>"require('"+path.posix.join(path.posix.dirname(id),dep)+"')");
  source+="modules['"+id+"']=function(module,require){\n"+text+"\n};\n";
}
source+='const html='+JSON.stringify(read('index.html'))+';\n'+read('service/entry.mjs');
fs.mkdirSync(target,{recursive:true});
fs.writeFileSync(path.join(target,'index.js'),source);
