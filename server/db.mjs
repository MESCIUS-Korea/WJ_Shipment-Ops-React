import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
export const statuses=['출하 대기','출하 준비','출하 완료','배송 완료','취소'];
export const regions=['서울','인천','부산','대전','대구','광주'];
const day=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
export function openDb(size=500000,path){
  if(!Number.isInteger(size)||size<1||size>1000000)throw new Error('DEMO_ROWS must be 1..1000000');
  if(!path){mkdirSync('data',{recursive:true});path=`data/shipments-ko-v2-${size}.sqlite`;}
  const db=new DatabaseSync(path); db.exec('PRAGMA busy_timeout=30000;');
  try{
    // Acquire the write lock before reading seed metadata. No read-to-write upgrade.
    db.exec('BEGIN IMMEDIATE');
    db.exec(`CREATE TABLE IF NOT EXISTS meta(asOf TEXT NOT NULL, size INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS shipments(id INTEGER PRIMARY KEY, tx TEXT NOT NULL, shipment TEXT NOT NULL, customer TEXT NOT NULL, product TEXT NOT NULL, region TEXT NOT NULL, ordered TEXT NOT NULL, due TEXT NOT NULL, shipped TEXT, status TEXT NOT NULL, qty INTEGER NOT NULL, amount INTEGER NOT NULL, delay INTEGER NOT NULL, delayed INTEGER NOT NULL);`);
    let meta=db.prepare('SELECT * FROM meta').get();
    if(!meta){
      const asOf=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
      const base=Date.parse(asOf+'T00:00:00Z');
      const clients=['한울','새봄','나래','미르','온유','가람','다원','바람'];
      const products=['서보 모터','광학 센서','제어 보드','안전 스위치','구동 장치','케이블 세트','밸브 어셈블리','모션 컨트롤러'];
      const insert=db.prepare('INSERT INTO shipments VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
      let seed=72931; const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
      for(let id=1;id<=size;id++){
        const age=rnd(400), order=base-age*day, due=order+(5+rnd(26))*day, pick=rnd(100);
        const status=pick<8?4:age>13&&pick<72?(pick<48?3:2):pick<87?0:1;
        const shipped=status===2||status===3?Math.min(base,order+(1+rnd(38))*day):null;
        const delay=status===4?0:Math.max(0,((shipped??base)-due)/day), delayed=Number(status<2&&delay>0);
        const serial=String(id).padStart(7,'0'), qty=1+rnd(900);
        insert.run(id,'TX-'+serial,'SH-'+serial,clients[rnd(8)]+'상사 '+(1+rnd(25)),products[rnd(8)],regions[rnd(6)],iso(order),iso(due),shipped===null?null:iso(shipped),statuses[status],qty,qty*(12000+rnd(850)*100),delay,delayed);
      }
      db.exec(`CREATE INDEX ix_order ON shipments(ordered DESC,id); CREATE INDEX ix_delay ON shipments(delayed,delay DESC,id); CREATE INDEX ix_status ON shipments(status,ordered DESC,id); CREATE INDEX ix_region ON shipments(region,ordered DESC,id);`);
      db.prepare('INSERT INTO meta VALUES (?,?)').run(asOf,size);meta={asOf,size};
    }
    db.exec('COMMIT');
    return {db,...meta};
  }catch(e){try{db.exec('ROLLBACK');}catch{} db.close();throw e;}
}
const allowed=new Set('tx shipment customer product region ordered due shipped status qty amount delay'.split(' '));
const gridTypes={customer:'text',product:'text',status:'text',qty:'number',amount:'number',delay:'number'};
const operators={EQ:'=',NE:'!=',GT:'>',GE:'>=',LT:'<',LE:'<='};
const bad=msg=>{throw Object.assign(new Error(msg),{status:400});};
const dateOk=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function filterValues(store){
  return Object.fromEntries(['customer','product','status'].map(field=>[
    field,store.db.prepare(`SELECT DISTINCT ${field} AS value FROM shipments ORDER BY ${field}`).all().map(row=>row.value)
  ]));
}
export function query(store,q){
  const t=performance.now(), parts=[], args=[];
  const add=(sql,...values)=>{parts.push(sql);args.push(...values);};
  function int(key,def,min,max){const v=q.get(key);if(v===null)return def;if(!/^\d+$/.test(v)||Number(v)<min||Number(v)>max)bad('숫자 조건을 확인하세요.');return Number(v);}
  const page=int('page',1,1,1000000), pageSize=int('pageSize',100,1,200);
  const from=q.get('from'),to=q.get('to');
  for(const [d,op] of [[from,'>='],[to,'<=']])if(d){if(!dateOk(d))bad('날짜 형식이 올바르지 않습니다.');add(`ordered ${op} ?`,d);}
  if(from&&to&&from>to)bad('시작일은 종료일보다 늦을 수 없습니다.');
  for(const [key,list] of [['region',regions],['status',statuses]]){const v=q.get(key);if(v){if(!list.includes(v))bad('지역 또는 상태를 확인하세요.');add(`${key}=?`,v);}}
  if(q.get('delayed')==='1')add('delayed=1');
  const min=int('min',0,0,5000);if(min)add('delay>=?',min);
  const text=(q.get('q')??'').trim();if(text.length>100)bad('검색어는 100자까지 입력할 수 있습니다.');
  if(text)add('('+['tx','shipment','customer','product'].map(c=>`instr(lower(${c}),lower(?))>0`).join(' OR ')+')',text,text,text,text);
  if(q.has('filters')){
    let filters;try{filters=JSON.parse(q.get('filters'));}catch{bad('컬럼 필터가 올바르지 않습니다.');}
    if(!Array.isArray(filters)||filters.length>6)bad('컬럼 필터가 올바르지 않습니다.');
    for(const f of filters){
      const c=f?.field,type=Object.hasOwn(gridTypes,c)?gridTypes[c]:null;
      if(!type)bad('지원하지 않는 필터입니다.');
      if(Array.isArray(f.values)){
        if(f.values.length>1000)bad('선택 값이 너무 많습니다.');
        if(type==='text'?f.values.some(v=>typeof v!=='string'||v.length>150):f.values.some(v=>!Number.isFinite(v)))bad('필터 값을 확인하세요.');
        if(!f.values.length){add('0=1');continue;}
        const col=type==='text'?`lower(${c})`:c;
        const vals=type==='text'?f.values.map(v=>v.toLowerCase()):f.values;
        add(`${col} IN (${vals.map(()=>type==='text'?'lower(?)':'?').join(',')})`,...vals);
        continue;
      }
      if(!Array.isArray(f.conditions)||f.conditions.length<1||f.conditions.length>2)bad('지원하지 않는 필터입니다.');
      const clauses=[], vals=[];
      for(const x of f.conditions){
        const op=x?.op,v=x?.value, col=type==='text'?`lower(${c})`:c,param=type==='text'?'lower(?)':'?';
        if(type==='text'?(typeof v!=='string'||v.length>150):!Number.isFinite(v))bad('필터 값을 확인하세요.');
        if(Object.hasOwn(operators,op)){clauses.push(`${col} ${operators[op]} ${param}`);vals.push(v);}
        else if(type==='text'&&['CT','NC','BW','EW'].includes(op)){
          if(op==='CT'||op==='NC'){clauses.push(`instr(${col},${param})${op==='CT'?'>':'='}0`);vals.push(v);}
          else{clauses.push(`substr(${col},${op==='BW'?'1,length(?)':'-length(?)'})=${param}`);vals.push(v,v);}
        }else bad('지원하지 않는 필터 조건입니다.');
      }
      add('('+clauses.join(f.and===false?' OR ':' AND ')+')',...vals);
    }
  }
  const sorts=(q.get('sort')||'ordered:desc').split(',');if(sorts.length>12)bad('정렬 조건이 너무 많습니다.');
  const order=sorts.map(x=>{const [key,dir,...rest]=x.split(':');if(!allowed.has(key)||!['asc','desc'].includes(dir)||rest.length)bad('정렬 조건을 확인하세요.');return `${key} ${dir}`;});
  const where=parts.length?' WHERE '+parts.join(' AND '):'';
  const totalCount=where?store.db.prepare('SELECT COUNT(*) AS n FROM shipments'+where).get(...args).n:store.size;
  const rows=store.db.prepare(`SELECT * FROM shipments${where} ORDER BY ${order.join(',')},id LIMIT ? OFFSET ?`).all(...args,pageSize,(page-1)*pageSize);
  return {rows,totalCount,page,pageSize,asOf:store.asOf,datasetCount:store.size,dbMs:Math.round((performance.now()-t)*10)/10};
}
export function stats(store){
  if(store.stats)return store.stats;
  const summary=store.db.prepare('SELECT COUNT(*) AS total, SUM(delayed) AS delayed, SUM(CASE WHEN shipped IS NOT NULL THEN 1 ELSE 0 END) AS shipped, SUM(amount) AS amount FROM shipments').get();
  const byStatus=store.db.prepare('SELECT status AS label,COUNT(*) AS total FROM shipments GROUP BY status ORDER BY total DESC').all();
  const byRegion=store.db.prepare('SELECT region AS label,COUNT(*) AS total,SUM(delayed) AS delayed FROM shipments GROUP BY region ORDER BY total DESC').all();
  const monthly=store.db.prepare('SELECT substr(ordered,1,7) AS label,COUNT(*) AS total,SUM(delayed) AS delayed FROM shipments GROUP BY label ORDER BY label').all();
  const bands=store.db.prepare(`SELECT CASE WHEN delay<8 THEN '1~7일' WHEN delay<31 THEN '8~30일' WHEN delay<91 THEN '31~90일' ELSE '91일 이상' END AS label,COUNT(*) AS total FROM shipments WHERE delayed=1 GROUP BY label ORDER BY MIN(delay)`).all();
  return store.stats={...summary,byStatus,byRegion,monthly,bands,asOf:store.asOf};
}
