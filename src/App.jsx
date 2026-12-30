import React,{useEffect,useRef,useState} from 'react';
import {DataType,PropertyGroupDescription} from '@mescius/wijmo';
import {AllowSorting,CellType,GroupRow,HeadersVisibility} from '@mescius/wijmo.grid';
import {Selector} from '@mescius/wijmo.grid.selector';
import {FilterType} from '@mescius/wijmo.grid.filter';
import {FlexGrid,FlexGridColumn} from '@mescius/wijmo.react.grid';
import {FlexGridFilter} from '@mescius/wijmo.react.grid.filter';
import {GroupPanel} from '@mescius/wijmo.react.grid.grouppanel';
import {ComboBox,InputDate,InputMask,InputNumber} from '@mescius/wijmo.react.input';
import {FlexChart,FlexChartSeries,FlexChartAxis,FlexPie} from '@mescius/wijmo.react.chart';
import {Shipments,columns,filterFields,initial,regions,statuses,number,won,toDate,fromDate} from './data';
import {exportRows} from './exports';

const menu=[['dashboard','대시보드','전체 출하 현황과 주요 지표를 확인하세요.'],['history','거래·출하 이력','서버 전체 이력에서 거래와 출하 건을 검색하세요.'],['delays','지연 출하 관리','납기일이 지난 미출하 건을 초과일 순으로 확인하세요.'],['stats','출하 통계','전체 데이터의 지역별·월별 출하 현황을 비교하세요.'],['exports','내보내기 관리','여러 페이지에서 선택한 출하 건을 확인하고 파일로 저장하세요.']];
const paths={dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',history:'M4 5h16v14H4z M4 10h16 M4 14h16 M9 10v9',delays:'M12 3 2 20h20z M12 9v4 M12 16v1',stats:'M3 3v18h18 M7 16v-4 M12 16V7 M17 16V4',exports:'M12 3v12 M8 11l4 4 4-4 M4 15v5h16v-5',brand:'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5 M12 12v10',menu:'M3 6h18 M3 12h18 M3 18h18'};
function Icon({name}){return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;}
const route=()=>{const key=location.hash.slice(1);return menu.some(x=>x[0]===key)?key:'dashboard';};
const brand='#2fa9d3',delayColor='#dc8a52';
const delayColors={'1~7일':'#a7e0ed','8~30일':brand,'31~90일':'#279bb0','91일 이상':delayColor};
const limit=500;
function Button({children,variant='',...props}){return <button type="button" className={`btn ${variant}`} {...props}>{children}</button>;}
function Card({title,sub,actions,children}){return <section className="card"><div className="card-head"><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{actions&&<div className="actions">{actions}</div>}</div>{children}</section>;}
function Metric({label,value,detail,accent=''}){return <article className={`metric ${accent}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;}
function DonutChart({data,palette,label,tooltipTitle}){
  const total=data.reduce((sum,row)=>sum+(Number(row.total)||0),0);
  return <div className="donut-frame">
    <FlexPie className="chart donut-chart" itemsSource={data} binding="total" bindingName="label" innerRadius={0.62} innerText={`총 ${number(total)}건`} innerTextStyle={{fontSize:'16px',fill:'#183f50',fontWeight:700}} palette={palette} ariaLabel={label} initialized={c=>{c.tooltip.cssClass='shipment-donut-tip';c.tooltip.content=`<div class="donut-tip-kicker">${tooltipTitle}</div><div class="donut-tip-title">{name}</div><div class="donut-tip-value"><span>거래 건수</span><strong>{value:n0}건</strong></div>`;}}/>
  </div>;
}
function SeriesChart({data,mode='Column',both=false,label}){
  const main=both?brand:'#38b2d8',seriesStyle=color=>({fill:color,stroke:color,strokeWidth:mode==='Line'?2.5:0});
  const max=Math.max(0,...data.flatMap(row=>[row.total,row.delayed]).filter(Number.isFinite));
  const raw=max/7,power=10**Math.floor(Math.log10(raw||1)),scaled=raw/power;
  const majorUnit=(scaled<=1?1:scaled<=2?2:scaled<=3?2.5:scaled<=5?5:10)*power;
  return <FlexChart className="chart series-chart" itemsSource={data} bindingX="label" chartType={mode} palette={[main,delayColor]} legendToggle={both} initialized={c=>{c.hostElement.setAttribute('aria-label',label);c.tooltip.cssClass='shipment-chart-tip';c.tooltip.content='<div class="tip-title">{x}</div><div class="tip-row"><span>{seriesName}</span><strong>{y:n0}건</strong></div>';}}>
    <FlexChartAxis wjProperty="axisY" format="n0" majorUnit={majorUnit} majorGrid={true} minorGrid={true} minorUnit={majorUnit/2}/><FlexChartAxis wjProperty="axisX" labelAngle={mode==='Line'?-35:0}/>
    <FlexChartSeries binding={both?'total':'delayed'} name={both?'전체 거래':'미출하 지연'} style={seriesStyle(main)}/>{both&&<FlexChartSeries binding="delayed" name="미출하 지연" style={seriesStyle(delayColor)}/>} 
  </FlexChart>;
}
function Overview({data,error,refresh,statsPage=false}){
  if(!data)return <Card title={error?'현황을 불러오지 못했습니다':'서버 집계 중'}><div className="empty" role="status">{error||'전체 출하 데이터를 집계하고 있습니다.'}{error&&<Button onClick={refresh}>다시 조회</Button>}</div></Card>;
  if(statsPage)return <div className="stack">
    <Card title="월별 거래·지연 추이" sub="거래월 기준. 지연 건수는 데모 기준일 현재의 미출하 상태입니다."><SeriesChart data={data.monthly} mode="Line" both label="월별 거래 및 지연 추이"/></Card>
    <div className="chart-grid"><Card title="지역별 거래·지연 건수" sub="서버 전체 데이터 집계"><SeriesChart data={data.byRegion} both label="지역별 거래 및 지연 건수"/></Card>
    <Card title="납기 초과일 분포" sub="미출하 지연 건만 포함"><DonutChart data={data.bands} label="납기 초과일 분포" tooltipTitle="납기 초과 구간" palette={data.bands.map(r=>delayColors[r.label]??'#b9c9d2')}/></Card></div>
    <Card title="지역별 상세 집계"><FlexGrid className="stats-grid" itemsSource={data.byRegion} autoGenerateColumns={false} isReadOnly={true} headersVisibility={HeadersVisibility.Column}>
      <FlexGridColumn binding="label" header="지역" width="*"/><FlexGridColumn binding="total" header="전체 거래" format="n0" width="*"/><FlexGridColumn binding="delayed" header="미출하 지연" format="n0" width="*"/>
    </FlexGrid></Card>
  </div>;
  return <div className="stack"><div className="metrics dashboard-metrics">
    <Metric label="전체 거래" value={`${number(data.total)}건`} detail="SQLite에 저장된 샘플 데이터" accent="tone-total"/>
    <Metric label="출하·배송 완료" value={`${number(data.shipped)}건`} detail="출하일이 기록된 거래" accent="tone-complete"/>
    <Metric label="미출하 지연" value={`${number(data.delayed)}건`} detail="납기일이 지난 미출하 건" accent="tone-late"/>
    <Metric label="전체 거래 금액" value={data.amount>=1e12?`${new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(data.amount/1e12)}조 원`:won(data.amount)} detail={`${number(data.amount)}원`} accent="tone-amount"/>
  </div><div className="chart-grid"><Card title="지역별 지연 출하" sub="전체 데이터에서 집계한 미출하 지연 건수"><SeriesChart data={data.byRegion} label="지역별 지연 출하"/></Card>
    <Card title="출하 상태 분포" sub="상태별 전체 거래 건수"><DonutChart data={data.byStatus} label="출하 상태 분포" tooltipTitle="출하 상태" palette={['#0ea5e9','#22c55e','#f59e0b','#a855f7','#f43f5e']}/></Card></div>
    <section className="callout"><div><strong>우선 확인할 지연 건을 찾아보세요</strong><p>납기 초과일이 긴 건부터 검토하고, 공유할 행만 선택할 수 있습니다.</p></div><a className="btn primary" href="#delays">지연 출하 관리로 이동</a></section>
  </div>;
}
function Cols({compact=false}={}){
  const compactWidths={tx:'1.15*',shipment:'1.15*',customer:'1.55*',region:'0.75*',due:'1*',status:'1.1*',delay:'0.9*',amount:'1.35*'};
  return columns.filter(([k])=>!compact||Object.hasOwn(compactWidths,k)).map(([binding,header,width,format])=><FlexGridColumn key={binding} binding={binding} header={header} width={compact?compactWidths[binding]:width} format={format} dataType={format?DataType.Number:DataType.String}/>);
}
function styleCell(_,e){
  const binding=e.panel.columns[e.col]?.binding;
  const gridRow=e.panel.rows[e.row];
  if(e.panel.cellType===CellType.Cell&&gridRow instanceof GroupRow){
    if(e.col===0){
      const group=gridRow.dataItem;
      e.cell.textContent=`지역: ${group.name} · ${number(group.items?.length??0)}건`;
      e.cell.classList.add('region-group-heading');
    }
    return;
  }
  if(e.panel.cellType!==CellType.Cell)return;
  const row=e.panel.rows[e.row]?.dataItem,key=binding;
  e.cell.classList.toggle('late-cell',Boolean(row?.delayed&&key==='delay'));
  e.cell.classList.toggle('status-cell',Boolean(row?.id&&key==='status'));
  if(row?.id&&key==='status'){
    const status=String(row.status??'');
    const statusClass={'출하 대기':'is-pending','출하 준비':'is-preparing','출하 완료':'is-shipped','배송 완료':'is-delivered','취소':'is-cancelled'}[status]??'';
    const badge=document.createElement('span');badge.className=`shipment-status-badge ${statusClass}`;badge.textContent=status;e.cell.replaceChildren(badge);
  }
}
const choices=(values,all)=>values.map((value,i)=>({value,label:i?value:all}));
const regionOptions=choices(regions,'전체 지역'),statusOptions=choices(statuses,'전체 상태');
const sizes=[50,100,200];
const aria=label=>c=>c.inputElement.setAttribute('aria-label',label);
const dateAria=label=>c=>{
  c.inputElement.setAttribute('aria-label',label);
  c.calendar.formatItem.addHandler((_,e)=>{
    const now=new Date(),date=e.data;
    e.item.classList.toggle('shipment-today',date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth()&&date.getDate()===now.getDate());
  });
};
function Field({label,children}){return <div className="field"><span>{label}</span>{children}</div>;}
function Explorer({delayed,picked,selection,update,download,exporting}){
  const [view]=useState(()=>new Shipments(delayed));
  const [draft,setDraft]=useState({...initial});
  const [snap,setSnap]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[warning,setWarning]=useState(''),[grid,setGrid]=useState(null);
  const filter=useRef(null),jump=useRef(1);
  const change=(k,v)=>setDraft(d=>d[k]===v?d:{...d,[k]:v});
  function restore(g){g.deferUpdate(()=>{for(const r of g.rows)if(r.dataItem?.id)r.isSelected=picked.current.has(r.dataItem.id);});g.invalidate();}
  function init(g){
    g.hostElement.setAttribute('aria-label',delayed?'지연 출하 목록':'거래·출하 목록');
    new Selector(g,{itemChecked:()=>{const next=new Map(picked.current);for(const r of g.rows){const row=r.dataItem;if(!row?.id)continue;if(r.isSelected)next.set(row.id,row);else next.delete(row.id);}
      if(next.size>limit){restore(g);setWarning(`한 번에 ${limit}건까지 선택할 수 있습니다.`);return;}update(next);setWarning('');}});
    g.loadedRows.addHandler(()=>restore(g));setGrid(g);
  }
  useEffect(()=>{
    const loading=()=>{setBusy(true);setError('');};
    const loaded=()=>{setBusy(false);if(view.snapshot&&!view.lastError){jump.current=view.snapshot.page;setSnap(view.snapshot);}};
    const fail=()=>{setError(view.lastError||'서버 연결을 확인하세요.');setBusy(false);};
    view.loading.addHandler(loading);view.loaded.addHandler(loaded);view.error.addHandler(fail);
    return ()=>{view.loading.removeHandler(loading);view.loaded.removeHandler(loaded);view.error.removeHandler(fail);view.request?.controller.abort();};
  },[view]);
  const page=snap?.page??1, pageSize=snap?.pageSize??100, last=Math.max(1,Math.ceil((snap?.totalCount??0)/pageSize));
  const blocked=busy||!!error, go=n=>{if(!blocked&&Number.isInteger(n)&&n>=1&&n<=last&&n!==page)view.moveToPage(n-1);};
  function search(e){e.preventDefault();if(draft.from&&draft.to&&draft.from>draft.to){setWarning('시작일은 종료일보다 늦을 수 없습니다.');return;}setWarning('');view.search(draft);}
  function reset(){setDraft({...initial});setWarning('');filter.current?.clear();view.resetSort();view.search(initial);}
  function group(){const list=view.groupDescriptions;if(list.length===1&&list[0].propertyName==='region')list.clear();else view.deferUpdate(()=>{list.clear();list.push(new PropertyGroupDescription('region'));});}
  return <div className="stack">
    {delayed&&<div className="alert-note"><Icon name="delays"/><span><b>미출하 지연만 조회합니다.</b> 기준일보다 납기일이 이르고 아직 출하하지 않은 건입니다.</span></div>}
    <Card title="검색 조건" sub="거래일, 지역, 출하 조건을 조합해 서버 전체에서 검색합니다.">
      <form className="filter-form" onSubmit={search}><div className="fields">
        <Field label="번호 · 거래처 · 제품"><InputMask mask="" placeholder="예: 한울상사" value={draft.q} valueChanged={c=>change('q',c.value)} initialized={aria('번호 · 거래처 · 제품')}/></Field>
        <Field label="거래 시작일"><InputDate format="yyyy-MM-dd" dropDownCssClass="shipment-date-dropdown" placeholder="전체" value={toDate(draft.from)} isRequired={false} valueChanged={c=>change('from',fromDate(c.value))} initialized={dateAria('거래 시작일')}/></Field>
        <Field label="거래 종료일"><InputDate format="yyyy-MM-dd" dropDownCssClass="shipment-date-dropdown" placeholder="전체" value={toDate(draft.to)} isRequired={false} valueChanged={c=>change('to',fromDate(c.value))} initialized={dateAria('거래 종료일')}/></Field>
        <Field label="지역"><ComboBox itemsSource={regionOptions} displayMemberPath="label" selectedValuePath="value" selectedValue={draft.region} selectedIndexChanged={c=>{if(c.selectedItem)change('region',c.selectedValue);}} initialized={aria('지역')}/></Field>
        {!delayed&&<Field label="출하 상태"><ComboBox itemsSource={statusOptions} displayMemberPath="label" selectedValuePath="value" selectedValue={draft.status} selectedIndexChanged={c=>{if(c.selectedItem)change('status',c.selectedValue);}} initialized={aria('출하 상태')}/></Field>}
        <Field label="최소 초과일"><InputNumber min={0} max={5000} step={1} format="n0" value={draft.min} valueChanged={c=>change('min',Math.floor(c.value??0))} initialized={aria('최소 초과일')}/></Field>
      </div><div className="form-actions"><span role="status">{warning}</span><Button onClick={reset}>초기화</Button><button className="btn primary" type="submit">조회</button></div></form>
    </Card>
    <Card title={delayed?'지연 출하 목록':'거래·출하 목록'} sub={`검색 결과 ${number(snap?.totalCount)}건 · 현재 로드 ${number(snap?.rows.length)}건 · 전체 ${number(snap?.datasetCount)}건`}
      actions={<><a className="btn" href="#exports">선택 {number(selection.size)}건 보기</a><Button disabled={blocked||exporting||!snap?.rows.length} onClick={()=>download(snap.rows,'xlsx','현재페이지')}>현재 페이지 Excel 내보내기</Button><Button disabled={blocked||exporting||!snap?.rows.length} onClick={()=>download(snap.rows,'pdf','현재페이지')}>현재 페이지 PDF 내보내기</Button></>}>
      <div className="groupbar"><b>현재 페이지 그룹화</b>{grid&&<GroupPanel grid={grid} hideGroupedColumns={false} maxGroups={2} placeholder="열 머리글을 여기로 끌어 놓으세요"/>}<Button onClick={group}>지역별</Button><Button onClick={()=>view.groupDescriptions.clear()}>해제</Button></div>
      <div className="grid-wrap" aria-busy={busy}><FlexGrid className="history-grid" itemsSource={view} autoGenerateColumns={false} isReadOnly={true} stickyGroupHeaders={true} groupHeaderFormat="지역: <b>{value}</b> · {count:n0}건" allowSorting={AllowSorting.MultiColumn} initialized={init} formatItem={styleCell}
        sortingColumn={(_,e)=>{if(blocked)e.cancel=true;else view.moveToFirstPage();}}>{Cols()}<FlexGridFilter defaultFilterType={FilterType.Value} filterColumns={filterFields} showSortButtons={false} initialized={f=>{filter.current=f;f.filterApplied.addHandler(()=>view.updateFilterDefinition(f));fetch('/api/filter-values').then(r=>{if(!r.ok)throw new Error('필터 값을 불러오지 못했습니다.');return r.json();}).then(values=>{if(filter.current!==f)return;for(const [field,items] of Object.entries(values))f.getColumnFilter(field).valueFilter.uniqueValues=items;}).catch(error=>console.error(error));}}/></FlexGrid>
        {(busy||error||!snap?.rows.length)&&<div className="overlay" role={error?'alert':'status'}>{busy?'서버에서 출하 이력을 불러오는 중…':error?<><b>{error}</b><Button onClick={()=>view.load()}>다시 조회</Button></>:'조건에 맞는 출하 이력이 없습니다.'}</div>}
      </div>
      <div className="pager"><div className="actions"><Button disabled={blocked||page<=1} onClick={()=>go(1)}>처음</Button><Button disabled={blocked||page<=1} onClick={()=>go(page-1)}>이전</Button><b data-testid="page">{number(page)} / {number(last)}</b><Button disabled={blocked||page>=last} onClick={()=>go(page+1)}>다음</Button><Button disabled={blocked||page>=last} onClick={()=>go(last)}>마지막</Button>
        <InputNumber className="jump" key={`${page}-${last}`} min={1} max={last} step={1} format="n0" value={page} valueChanged={c=>{jump.current=c.value;}} initialized={aria('이동할 페이지')}/><Button disabled={blocked||last<2} onClick={()=>go(jump.current)}>이동</Button></div>
        <div className="actions"><span>페이지 크기</span><ComboBox className="page-size" itemsSource={sizes} selectedItem={pageSize} isDisabled={blocked} selectedIndexChanged={c=>{if(c.selectedItem&&c.selectedItem!==view.pageSize){view.moveToFirstPage();view.pageSize=c.selectedItem;}}} initialized={aria('페이지 크기')}/></div>
      </div>
    </Card>
    <details className="diagnostics"><summary>서버 요청 정보</summary>{snap&&<><code>GET {snap.path}</code><p>브라우저 API {snap.httpMs} ms · SQLite {snap.dbMs} ms · 반환 {number(snap.rows.length)}건</p></>}</details>
  </div>;
}
function Exports({selection,update,download,exporting}){
  const rows=Array.from(selection.values());
  return <Card title={`선택한 출하 건 · ${number(rows.length)}건`} sub="이력과 지연 관리에서 선택한 행을 모아 보여줍니다. 최대 500건까지 선택할 수 있습니다."
    actions={<><Button disabled={!rows.length||exporting} onClick={()=>update(new Map())}>선택 모두 해제</Button><Button variant="primary" disabled={!rows.length||exporting} onClick={()=>download(rows,'xlsx','선택')}>선택 건 Excel 내보내기</Button><Button disabled={!rows.length||exporting} onClick={()=>download(rows,'pdf','선택')}>선택 건 PDF 내보내기</Button></>}>
    {rows.length?<FlexGrid className="export-grid" itemsSource={rows} autoGenerateColumns={false} isReadOnly={true} headersVisibility={HeadersVisibility.Column} formatItem={styleCell}>{Cols({compact:true})}</FlexGrid>:<div className="empty"><Icon name="exports"/><strong>선택한 출하 건이 없습니다.</strong><p>이력 또는 지연 출하 목록에서 행의 체크박스를 선택하세요.</p><a className="btn primary" href="#history">거래·출하 이력 열기</a></div>}
  </Card>;
}
export default function App(){
  const [page,setPage]=useState(route),[mobile,setMobile]=useState(false),[data,setData]=useState(null),[statsError,setStatsError]=useState(''),[refresh,setRefresh]=useState(0);
  const [selection,setSelection]=useState(new Map()),picked=useRef(selection),[exporting,setExporting]=useState(false),[notice,setNotice]=useState('');
  const current=menu.find(x=>x[0]===page);
  useEffect(()=>{const onRoute=()=>{setPage(route());setMobile(false);window.scrollTo(0,0);};window.addEventListener('hashchange',onRoute);return ()=>window.removeEventListener('hashchange',onRoute);},[]);
  useEffect(()=>{document.title=current[1]+' | 출하 운영센터';},[current]);
  useEffect(()=>{const c=new AbortController();setStatsError('');fetch('/api/stats',{signal:c.signal}).then(r=>{if(!r.ok)throw new Error('서버 집계를 불러올 수 없습니다.');return r.json();}).then(setData).catch(e=>{if(e.name!=='AbortError')setStatsError(e.message);});return ()=>c.abort();},[refresh]);
  function update(next){picked.current=next;setSelection(next);}
  async function download(rows,kind,scope){setExporting(true);setNotice('파일을 만드는 중입니다.');try{await exportRows(rows,kind,scope);setNotice(`${number(rows.length)}건을 ${kind==='xlsx'?'Excel':'PDF'}로 내보냈습니다.`);}catch(e){console.error(e);setNotice('파일을 만들지 못했습니다. 브라우저 콘솔을 확인하세요.');}finally{setExporting(false);}}
  return <div className="layout">
    {mobile&&<button type="button" className="scrim" aria-label="메뉴 닫기" onClick={()=>setMobile(false)}/>}
    <aside className={`sidebar ${mobile?'open':''}`}><a className="brand" href="#dashboard"><span className="brand-icon"><Icon name="brand"/></span><span><b>출하 운영센터</b><small>물류 관리 워크스페이스</small></span></a>
      <p className="nav-label">운영 메뉴</p><nav aria-label="운영 메뉴">{menu.map(([key,label])=><a key={key} href={'#'+key} aria-current={page===key?'page':undefined} onClick={()=>setMobile(false)}><Icon name={key}/><span>{label}</span>{key==='exports'&&selection.size>0&&<b className="nav-count">{number(selection.size)}</b>}</a>)}</nav>
      <div className="side-foot"><span className="dot"/><div><b>샘플 데이터</b><small>Wijmo React · 조회 전용</small></div></div>
    </aside>
    <div className="workspace"><header className="topbar"><div><button className="mobile-toggle" type="button" aria-label="메뉴 열기" aria-expanded={mobile} onClick={()=>setMobile(!mobile)}><Icon name="menu"/></button><span>물류 운영</span><span className="slash">/</span><b>{current[1]}</b></div><span className="badge"><span className="dot"/> {data?.asOf?`기준일 ${data.asOf}`:'데모 환경'}</span></header>
      <main className="main"><div className="page-title"><span>거래·출하 관리</span><h1>{current[1]}</h1><p>{current[2]}</p></div>
      {page==='dashboard'||page==='stats'?<Overview data={data} error={statsError} refresh={()=>setRefresh(x=>x+1)} statsPage={page==='stats'}/>:page==='exports'?<Exports {...{selection,update,download,exporting}}/>:<Explorer key={page} delayed={page==='delays'} {...{picked,selection,update,download,exporting}}/>}
      {notice&&<div className="toast" role="status"><span>{notice}</span><Button onClick={()=>setNotice('')} aria-label="알림 닫기">닫기</Button></div>}</main>
    </div>
  </div>;
}
