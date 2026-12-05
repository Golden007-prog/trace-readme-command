import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const slash = p => p.split(path.sep).join("/");
function inside(root, target) {
  const rel = path.relative(root,target);
  return !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".."+path.sep);
}
function boundary(root,target) {
  if (!inside(root,target)) throw Error("Path is outside the supplied project.");
  if (fs.existsSync(target) && !inside(root,fs.realpathSync(target))) throw Error("Path resolves outside the supplied project.");
  return target;
}
function readSmall(file) {
  const stat=fs.statSync(file);
  if (!stat.isFile() || stat.size>2_000_000) throw Error("Expected a regular file of at most 2 MB.");
  return fs.readFileSync(file,"utf8");
}
function manifest(root,dir) {
  const file=boundary(root,path.join(dir,"package.json"));
  if (!fs.existsSync(file)) return null;
  return JSON.parse(readSmall(file));
}
function workspaces(root) {
  const top=manifest(root,root);
  const patterns = Array.isArray(top?.workspaces) ? top.workspaces : top?.workspaces?.packages || [];
  const dirs=new Set();
  let partial=false;
  for(const raw of patterns){
    if(typeof raw !== "string"){partial=true;continue;}
    const pat=raw.replace(/^\.\//,"").replace(/\/$/,"");
    const match=pat.match(/^([-A-Za-z0-9_./]+)\/\*$/);
    if(!match && !/^[-A-Za-z0-9_./]+$/.test(pat)){partial=true;continue;}
    const parent=boundary(root,path.resolve(root,match?match[1]:pat));
    if(!fs.existsSync(parent)||!fs.statSync(parent).isDirectory())continue;
    if(!match){dirs.add(parent);continue;}
    for(const ent of fs.readdirSync(parent,{withFileTypes:true})){
      if(ent.isDirectory() && !ent.name.startsWith(".") && ent.name!=="node_modules")dirs.add(path.join(parent,ent.name));
      else if(ent.isSymbolicLink())partial=true;
    }
  }
  return {partial,entries:[...dirs].map(dir=>({dir,pkg:manifest(root,dir)})).filter(item=>item.pkg)};
}
function shellWords(line) {
  // A restricted shell grammar: no expansions, escapes, pipelines or redirections.
  if (/[\\\x60$<>;&|(){}*?!]/.test(line))return null;
  const tokens=line.match(/(?:'[^']*'|"[^"]*"|[^\s"']+)+/g)||[];
  if (tokens.join("").length!==line.replace(/\s/g,"").length && !/["']/.test(line))return null;
  if (tokens.some(token=>!/^("[^"]*"|'[^']*'|[^'"\s]+)$/.test(token)))return null;
  const stripped = line.replace(/"[^"]*"|'[^']*'/g,"");
  if (/["']/.test(stripped))return null;
  return tokens.map(t=>/^['"]/.test(t)?t.slice(1,-1):t);
}
function parseRun(words){
  let name,selector,run=false;
  for(let i=1;i<words.length;i++){
    const t=words[i];
    if(t==="--" && name)break;
    if(t==="--workspace"||t==="-w"||t.startsWith("--workspace=")||t.startsWith("-w=")){
      if(selector!==undefined)return null;
      const value=t.includes("=")?t.slice(t.indexOf("=")+1):words[++i];
      if(!value||value.startsWith("-"))return null;
      selector=value;continue;
    }
    if(!run && (t==="run"||t==="run-script")){run=true;continue;}
    if(run && !name && /^[@A-Za-z0-9_:.\/-]+$/.test(t) && !t.startsWith("-")){name=t;continue;}
    return null;
  }
  return name?{name,selector}:null;
}
export function trace({root,readme="README.md",cwd="."}){
  root=fs.realpathSync(root);
  const initial=boundary(root,path.resolve(root,cwd));
  if(!fs.statSync(initial).isDirectory())throw Error("Starting directory must be a directory.");
  const doc=boundary(root,path.resolve(root,readme));
  const lines=readSmall(doc).split(/\r?\n/),records=[];
  let fence,lang,dir,workspaceList;
  const relative=target=>slash(path.relative(root,target))||".";
  function record(line,command,status,reason,details={}){
    records.push({line,command,cwd:dir?relative(dir):null,status,reason,...details});
  }
  function inspect(line,command){
    const words=shellWords(command);
    if(!words){
      if(/^\s*cd\b/.test(command))dir=null;
      if(/(?:^|\s)npm(?:\s|$)/.test(command))record(line,command,"unknown","Unsupported shell syntax.");
      return;
    }
    if(words[0]==="cd"){
      if(words[1]==="--")words.splice(1,1);
      if(words.length!==2||!dir||words[1].startsWith("~")||words[1]==="-"){dir=null;return;}
      const next=path.resolve(dir,words[1]);
      if(!inside(root,next)||!fs.existsSync(next)||!fs.statSync(next).isDirectory()||!inside(root,fs.realpathSync(next))){dir=null;return;}
      dir=next;return;
    }
    if(["pushd","popd",".","source","eval","exec"].includes(words[0])){dir=null;return;}
    if(words[0]!=="npm"||!words.some(t=>t==="run"||t==="run-script"))return;
    const target=parseRun(words);
    if(!dir||!target){record(line,command,"unknown","Cannot resolve this shell context or npm invocation.");return;}
    let effective=dir,pkg;
    if(target.selector!==undefined){
      if(dir!==root){record(line,command,"unknown","Explicit workspace selectors are supported from the declared workspace root.");return;}
      workspaceList??=workspaces(root);
      const hits=workspaceList.entries.filter(item=>item.pkg.name===target.selector||relative(item.dir)===target.selector.replace(/^\.\//,"").replace(/\/$/,""));
      if(hits.length!==1){record(line,command,hits.length||workspaceList.partial?"unknown":"missing","Workspace selector did not resolve uniquely.",{workspace:target.selector,script:target.name});return;}
      ({dir:effective,pkg}=hits[0]);
    }else pkg=manifest(root,effective);
    if(!pkg){record(line,command,"unknown","This directory has no package.json; implicit npm prefix discovery is outside the supported subset.");return;}
    const found=Object.hasOwn(pkg.scripts||{},target.name)&&typeof pkg.scripts[target.name]==="string";
    const info={manifest:relative(path.join(effective,"package.json")),script:target.name};
    if(found){record(line,command,"found","Script is declared.",info);return;}
    if(["env","restart","start","stop","test"].includes(target.name)){record(line,command,"unknown","A lifecycle default can apply without a script declaration.",info);return;}
    record(line,command,"missing","No script with this name is declared.",info);
  }
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(!fence){
      const opening=line.match(/^ {0,3}(\x60{3,}|~{3,})\s*([^\s]*)[^\n]*$/);
      if(opening){fence=opening[1];lang=opening[2].toLowerCase();dir=initial;}
      continue;
    }
    if(line.trim().length>=fence.length && [...line.trim()].every(c=>c===fence[0])){fence=null;continue;}
    if(!["sh","shell","bash","zsh","console"].includes(lang))continue;
    let source=line.trim();
    if(!source||source.startsWith("#")||(lang==="console"&&!source.startsWith("$ ")))continue;
    source=source.replace(/^\$\s+/,"");
    if(/^(?:if|elif|else|for|while|until|case|function|select|then|do)\b/.test(source)||source.endsWith("\\")){
      dir=null;
      if(/\bnpm\b/.test(source))record(i+1,source,"unknown","Shell control flow and multiline commands are outside the supported subset.");
      continue;
    }
    if(/["']/.test(source)&&source.includes("&&")){if(/\bcd\b/.test(source))dir=null;if(/\bnpm\b/.test(source))record(i+1,source,"unknown","Quoted command chains are outside the supported subset.");continue;}
    for(const cmd of source.split(/\s*&&\s*/))inspect(i+1,cmd);
  }
  return {readme:relative(doc),records};
}

function main(args) {
  if(args.includes("--help")){console.log("node trace.mjs --root PROJECT [--readme PATH] [--cwd DIR] [--json]");return 0;}
  const options={};let json=false;
  for(let i=0;i<args.length;i++){
    const flag=args[i];if(flag==="--json"){json=true;continue;}
    if(!["--root","--readme","--cwd"].includes(flag)||!args[i+1]||args[i+1].startsWith("--"))throw Error("Invalid argument: "+flag);
    options[flag.slice(2)]=args[++i];
  }
  if(!options.root)throw Error("Supply --root PROJECT.");
  const result=trace(options);
  if(json)console.log(JSON.stringify(result,null,2));
  else {
    for(const r of result.records)console.log(result.readme+":"+r.line+"  "+r.status.toUpperCase()+"  "+r.command+"\n  cwd "+(r.cwd??"?")+" -> "+(r.manifest||r.workspace||"?")+"  "+r.reason);
    if(!result.records.length)console.log("No supported npm run invocations found.");
  }
  if(result.records.some(r=>r.status==="missing"))return 1;
  if(!result.records.length||result.records.some(r=>r.status==="unknown"))return 2;
  return 0;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  try{process.exitCode=main(process.argv.slice(2));}catch(error){console.error(error.message);process.exitCode=2;}
}
