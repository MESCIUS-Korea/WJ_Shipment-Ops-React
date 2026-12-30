import {spawn} from 'node:child_process';
const children=[];let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;process.exitCode=code;for(const c of children)c.kill();}
function run(args){const c=spawn(process.execPath,args,{stdio:['inherit','pipe','inherit']});children.push(c);c.on('error',e=>{console.error(e);stop(1);});c.on('exit',code=>stop(code??0));return c;}
const api=run(['--watch','server/index.mjs']);let output='',started=false;
api.stdout.on('data',data=>{process.stdout.write(data);output=(output+data).slice(-4096);if(!started&&!stopping&&output.includes('API: ')){started=true;run(['node_modules/vite/bin/vite.js','--strictPort']).stdout.pipe(process.stdout);}});
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
