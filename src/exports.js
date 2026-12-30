import {FlexGrid,HeadersVisibility} from '@mescius/wijmo.grid';
import {columns,toDate} from './data';
export async function exportRows(rows,kind,scope){
  if(!rows.length)return;
  const host=document.createElement('div');host.style.cssText='position:fixed;left:-12000px;top:0;width:1800px;height:420px';host.setAttribute('aria-hidden','true');document.body.append(host);
  let grid;
  try{
    const excel=kind==='xlsx';
    const visibleSelectionFields=['tx','shipment','customer','region','due','status','delay','amount'];
    const fields=scope==='선택'
      ?columns.filter(([key])=>visibleSelectionFields.includes(key))
      :columns;
    grid=new FlexGrid(host,{autoGenerateColumns:false,headersVisibility:HeadersVisibility.Column,isReadOnly:true,alternatingRowStep:0,
      columns:fields.map(([binding,header,width,format])=>({binding,header,width,format:format||(excel&&['ordered','due','shipped'].includes(binding)?'yyyy-MM-dd':undefined)})),
      itemsSource:excel?rows.map(r=>({...r,ordered:toDate(r.ordered),due:toDate(r.due),shipped:toDate(r.shipped)})):rows});
    grid.refresh(true);
    const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
    const name=`출하이력-${scope}-${date}.${kind}`;
    if(excel){const {FlexGridXlsxConverter}=await import('@mescius/wijmo.grid.xlsx');await new Promise((ok,fail)=>FlexGridXlsxConverter.saveAsync(grid,{includeColumnHeaders:true,includeStyles:true,sheetName:'출하 이력'},name,ok,fail));}
    else{
      const [{FlexGridPdfConverter,ScaleMode},{PdfFont,PdfPageOrientation,saveBlob}]=await Promise.all([import('@mescius/wijmo.grid.pdf'),import('@mescius/wijmo.pdf')]);
      const response=await fetch(import.meta.env.BASE_URL+'fonts/NanumBarunGothic.ttf');
      if(!response.ok)throw new Error('PDF 글꼴을 불러오지 못했습니다.');
      const source=await response.arrayBuffer();
      const font=new PdfFont('NanumBarunGothic',9);
      await new Promise((ok,fail)=>FlexGridPdfConverter.export(grid,name,{scaleMode:ScaleMode.PageWidth,
        embeddedFonts:[{source,name:'NanumBarunGothic',style:'normal',weight:'normal'}],
        documentOptions:{compress:true,pageSettings:{layout:PdfPageOrientation.Landscape},info:{title:'출하 이력'},
          header:{declarative:{text:'출하 이력',font}},footer:{declarative:{text:'\t&[Page] / &[Pages]',font}},
          ended:(_,e)=>{try{saveBlob(e.blob,name);ok();}catch(err){fail(err);}return false;}},
        styles:{cellStyle:{font,backgroundColor:'#ffffff'},headerCellStyle:{font,backgroundColor:'#e7edf9'},altCellStyle:{backgroundColor:'#ffffff'}}}));
    }
  }finally{grid?.dispose();host.remove();}
}
