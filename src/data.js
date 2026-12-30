import {RestCollectionView} from '@mescius/wijmo.rest';
import {SortDescription} from '@mescius/wijmo';
import {Operator} from '@mescius/wijmo.grid.filter';
export const columns=[['tx','거래번호',126],['shipment','출하번호',126],['customer','거래처',138],['product','제품',145],['region','지역',80],['ordered','거래일',112],['due','납기일',112],['shipped','출하일',112],['status','출하 상태',118],['delay','납기 초과일',108,'n0'],['qty','수량',80,'n0'],['amount','거래 금액 (원)',140,'n0']];
export const filterFields=['customer','product','status','delay','qty','amount'];
export const initial={q:'',from:'',to:'',status:'',region:'',min:0};
export const regions=['','서울','인천','부산','대전','대구','광주'];
export const statuses=['','출하 대기','출하 준비','출하 완료','배송 완료','취소'];
export const number=n=>n==null?'–':new Intl.NumberFormat('ko-KR').format(n);
export const won=n=>n==null?'–':new Intl.NumberFormat('ko-KR',{style:'currency',currency:'KRW'}).format(n);
export const toDate=s=>{if(!s)return null;const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);};
export const fromDate=d=>d?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'';
export class Shipments extends RestCollectionView{
  constructor(delayed){
    super({pageSize:100,pageOnServer:true,sortOnServer:true,filterOnServer:true,groupOnServer:false});
    this.criteria={...initial,delayed};this.serverFilters=[];this.snapshot=null;this.lastError='';
    this.error.addHandler((_,e)=>{e.cancel=true;});
    this.sortDescriptions.push(new SortDescription(delayed?'delay':'ordered',false));
  }
  resetSort(){this.deferUpdate(()=>{this.sortDescriptions.clear();this.sortDescriptions.push(new SortDescription(this.criteria.delayed?'delay':'ordered',false));});}
  search(criteria){this.criteria={...criteria,delayed:this.criteria.delayed};this.moveToFirstPage();this.load();}
  updateFilterDefinition(provider){
    if(!provider||!this.serverFilters)return;
    const next=filterFields.flatMap(field=>{
      const columnFilter=provider.getColumnFilter(field,false);
      const valueFilter=columnFilter?.valueFilter;
      if(valueFilter?.isActive){
        const values=valueFilter.getUniqueValues().filter(item=>valueFilter.showValues?.[item.text]).map(item=>item.value);
        return [{field,values}];
      }
      const f=columnFilter?.conditionFilter;if(!f?.isActive)return [];
      return [{field,and:f.and,conditions:[f.condition1,f.condition2].filter(c=>c.isActive).map(c=>({op:Operator[c.operator],value:c.value}))}];
    });
    if(JSON.stringify(next)!==JSON.stringify(this.serverFilters)){this.serverFilters=next;this.moveToFirstPage();this.load();}
  }
  async getItems(){
    this.request?.controller.abort();
    const p=new URLSearchParams({page:String(Math.max(0,this.pageIndex)+1),pageSize:String(this.pageSize)});
    for(const [k,v] of Object.entries(this.criteria))if(v)p.set(k,v===true?'1':String(v));
    if(this.serverFilters.length)p.set('filters',JSON.stringify(this.serverFilters));
    const sort=Array.from(this.sortDescriptions,s=>`${s.property}:${s.ascending?'asc':'desc'}`);if(sort.length)p.set('sort',sort.join(','));
    const controller=new AbortController(),path='/api/shipments?'+p;
    const request={controller,promise:(async()=>{const t=performance.now();const res=await fetch(path,{signal:controller.signal});const data=await res.json();if(!res.ok)throw new Error(data.error||'조회 실패');return {...data,path,httpMs:Math.round(performance.now()-t)};})()};
    this.request=request;
    let candidate=request;
    for(;;){try{const data=await candidate.promise;if(candidate!==this.request){candidate=this.request;continue;}this.lastError='';this._totalItemCount=data.totalCount;this.snapshot=data;return data.rows;}
    catch(e){if(candidate!==this.request){candidate=this.request;continue;}this.lastError=e.message;throw e;}}
  }
}
