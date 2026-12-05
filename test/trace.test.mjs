import test from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {mkdtempSync,writeFileSync,rmSync,cpSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {trace} from "../skills/trace-readme-command/scripts/trace.mjs";
const root=fileURLToPath(new URL("../skills/trace-readme-command/examples/workspace/",import.meta.url));
const cli=fileURLToPath(new URL("../skills/trace-readme-command/scripts/trace.mjs",import.meta.url));
function snippet(t,source){
  const tmp=mkdtempSync(path.join(tmpdir(),"readme-trace-")); t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  cpSync(root,tmp,{recursive:true});writeFileSync(path.join(tmp,"README.md"),source);return tmp;
}
test("literal cd and both workspace flag positions resolve the selected manifest",()=>{
 const {records}=trace({root});
 assert.deepEqual(records.map(r=>r.status),["found","found","missing","found","found"]);
 assert.deepEqual(records.map(r=>r.line),[4,6,7,11,12]);assert.equal(records[2].manifest,"packages/web/package.json");
 assert.equal(records[3].cwd,".");assert.equal(records[3].script,"preview");
});
test("starting directory is explicit, fenced blocks reset, and && chains work",()=>{
 const {records}=trace({root,readme:"working.md"});assert.ok(records.every(r=>r.status==="found"));assert.deepEqual(records.map(r=>r.cwd),["packages/web","."]);
});
test("unknown shell or workspace syntax and implicit prefix cannot establish ownership",t=>{
 const source=["~~~sh","cd $APP","npm run build","~~~","~~~sh","npm run build -w not-declared","cd packages","npm run build","~~~"].join("\n");
 const {records}=trace({root:snippet(t,source)});assert.deepEqual(records.map(r=>r.status),["unknown","missing","unknown"]);
});
test("console output and non-shell fences are ignored",t=>{
 const source=["~~~console","$ npm run build","npm run fake","~~~","~~~js","npm run fake","~~~"].join("\n");
 assert.deepEqual(trace({root:snippet(t,source)}).records.map(r=>r.script),["build"]);
});
test("conditional directory changes cannot establish a definite script owner",t=>{
 const source=["~~~sh","if test -d packages; then","cd packages/web","fi","npm run preview","~~~"].join("\n");
 assert.equal(trace({root:snippet(t,source)}).records[0].status,"unknown");
});
test("outside root paths are refused and dynamic forms are never executed",t=>{
 assert.throws(()=>trace({root,readme:"../secret.md"}),/outside/);
 const source=["~~~sh","npm run $(touch never-created)","~~~"].join("\n");
 assert.equal(trace({root:snippet(t,source)}).records[0].status,"unknown");
});
test("CLI returns contracted exit codes and valid JSON",()=>{
 for(const [filename,status] of [["README.md",1],["working.md",0],["missing.md",2]]){
  const result=spawnSync(process.execPath,[cli,"--root",root,"--readme",filename,"--json"],{encoding:"utf8"});
  assert.equal(result.status,status);if(status!==2)assert.ok(JSON.parse(result.stdout).records.length);
 }
});
