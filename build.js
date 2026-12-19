'use strict';
// Bundle only the local CommonJS modules. No registry, package install or server.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
process.chdir(__dirname);
const read = file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
let js = "(()=>{\nconst modules={}, cache={};\n";
for (const directory of ['vendor/QRCode','src']) {
  for (const file of fs.readdirSync(directory).sort().filter(f=>f.endsWith('.js'))) {
    const id = directory+'/'+file.slice(0,-3);
    const source = read(id+'.js').replace(/require\('([.][^']+)'\)/g,
      (_,dep)=>"require('"+path.posix.join(directory,dep)+"')");
    js += "modules['"+id+"']=function(module, require){\n"+source+"\n};\n";
  }
}
js += 'function require(id){\n  if (!cache[id]) {\n    cache[id]={exports:{}};\n    modules[id](cache[id], require);\n  }\n  return cache[id].exports;\n}\nrequire("src/app");\n})();';
const hash = createHash('sha256').update(js).digest('base64');
const html = read('src/page.html').replace('STYLES',()=>read('src/style.css'))
  .replace('SCRIPTHASH',hash).replace('JAVASCRIPT',()=>js);
const credits = ['vendor/QRCode-LICENSE.txt','vendor/Lucide-LICENSE.txt'].map(read).join('\n');
fs.writeFileSync('index.html',html+'\n<!--\n'+credits+'\n-->\n');
