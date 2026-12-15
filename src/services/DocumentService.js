import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
export async function createDemoPdf(){
  const pdf=await PDFDocument.create();const font=await pdf.embedFont(StandardFonts.Helvetica);
  for(let i=1;i<=2;i++){const p=pdf.addPage([612,792]);p.drawText('GENERATED DEMO — NOT A REAL AGREEMENT',{x:48,y:730,size:17,font,color:rgb(0.65,0.12,0.12)});p.drawText('SIGN-SEAL SAMPLE DOCUMENT',{x:48,y:690,size:11,font});p.drawText('Fictional parties: Alex Example and Jordan Sample',{x:48,y:640,size:10,font});p.drawText('This locally generated document is for exploring the signing workflow.',{x:48,y:610,size:10,font});p.drawText('Page '+i+' of 2',{x:48,y:40,size:9,font});}
  return pdf.save();
}
export async function inspectPdf(bytes){const {PDFDocument}=await import('pdf-lib');const pdf=await PDFDocument.load(bytes);return {pageCount:pdf.getPageCount(),title:pdf.getTitle()||'Imported document'};}
export async function exportVisiblePdf(bytes,fields=[]){
  const pdf=await PDFDocument.load(bytes);const font=await pdf.embedFont(StandardFonts.Helvetica);
  for(const f of fields){const page=pdf.getPage(f.pageIndex);if(!page)continue;const {width,height}=page.getSize();const r=f.rectPpm;const x=width*r.x0/1e6,y=height*(1-r.y1/1e6);page.drawRectangle({x,y,width:width*(r.x1-r.x0)/1e6,height:height*(r.y1-r.y0)/1e6,borderWidth:0.8,borderColor:rgb(.15,.35,.65)});if(f.value)page.drawText(String(f.value),{x:x+4,y:y+5,size:10,font});}
  return pdf.save();
}