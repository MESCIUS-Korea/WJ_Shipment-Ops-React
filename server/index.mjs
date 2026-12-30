import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openDb,query,stats,filterValues} from './db.mjs';
export function app(store,staticMode=false){
  const root=resolve('dist');
  return createServer((req,res)=>{
    const json=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
    try{
      if(req.method!=='GET')return json(405,{error:'GET 요청만 지원합니다.'});
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/api/shipments')return json(200,query(store,url.searchParams));
      if(url.pathname==='/api/filter-values')return json(200,filterValues(store));
      if(url.pathname==='/api/stats')return json(200,stats(store));
      if(!staticMode||url.pathname.startsWith('/api/'))return json(404,{error:'경로를 찾을 수 없습니다.'});
      const file=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(root+sep)||!statSync(file,{throwIfNoEntry:false})?.isFile())return json(404,{error:'파일을 찾을 수 없습니다.'});
      const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.ttf':'font/ttf'};
      res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream'});createReadStream(file).pipe(res);
    }catch(e){if(!e.status)console.error(e);json(e.status??500,{error:e.status?e.message:'서버 조회에 실패했습니다.'});}
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const size=Number(process.env.DEMO_ROWS??500000),port=Number(process.env.PORT??3001);
  const server=createServer();
  // Bind the API port before opening the database, so a duplicate dev start does not reseed.
  server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`API port ${port} is already in use. Stop the previous server.`:e);process.exitCode=1;});
  server.listen(port,'127.0.0.1',()=>{
    try{console.log(`Preparing SQLite dataset (${size.toLocaleString()} demo rows)...`);const store=openDb(size);
      server.on('request',app(store,process.argv.includes('--static')).listeners('request')[0]);
      console.log(`API: http://127.0.0.1:${port}/api/shipments`);
    }catch(e){console.error(e);server.close();process.exitCode=1;}
  });
}
