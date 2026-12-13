"use strict";
globalThis.CreditExport = (() => {
  const WIDTH=2480;
  const HEIGHT=3508;
  const SCALE=2.5;
  const LEFT=66;
  const RIGHT=WIDTH/SCALE-LEFT;
  const BOTTOM=1285;
  const FONT='"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  const ink="#172b49";
  const muted="#4d607b";
  const navy="#203e70";
  function context() {
    const canvas=document.createElement("canvas");
    canvas.width=WIDTH;
    canvas.height=HEIGHT;
    const ctx=canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.scale(SCALE,SCALE);
    ctx.textBaseline="top";
    return {canvas,ctx};
  }
  function text(ctx,value,x,y,size=21,color=ink,weight=400) {
    ctx.font=`${weight} ${size}px ${FONT}`;
    ctx.fillStyle=color;
    ctx.fillText(value,x,y);
  }
  function wrap(ctx,value,width,size,weight) {
    ctx.font=`${weight} ${size}px ${FONT}`;
    const out=[];
    for (const paragraph of String(value).split("\n")) {
      let line="";
      for (const c of paragraph) {
        if (line && ctx.measureText(line+c).width>width) {out.push(line);line=c;}
        else line+=c;
      }
      out.push(line);
    }
    return out;
  }
  function createPages(report) {
    const pages=[];
    let current;
    let y;
    let section = "";
    function newPage() {
      current=context();
      pages.push(current);
      const {ctx}=current;
      ctx.fillStyle="#fff";
      ctx.fillRect(0,0,WIDTH/SCALE,HEIGHT/SCALE);
      ctx.fillStyle=navy;
      ctx.fillRect(0,0,WIDTH/SCALE,137);
      text(ctx,"꿈을 쌓는 192",LEFT,23,16,"#c3d7ff",700);
      text(ctx,report.title,LEFT,48,35,"#fff",800);
      text(ctx,`${report.draft?"모의 설계 초안 · ":""}${report.status} · ${report.basis}`,LEFT,96,18,"#e5edff",700);
      let x=LEFT;
      let row=156;
      for (const [name,bg,color] of Object.values(report.types)) {
        ctx.font=`700 14px ${FONT}`;
        const box=ctx.measureText(name).width+18;
        if (x+box>RIGHT) {x=LEFT;row+=27;}
        ctx.fillStyle=bg;ctx.fillRect(x,row,box,22);
        text(ctx,name,x+9,row+3,14,color,700);x+=box+6;
      }
      y=row+44;
    }
    function block(height) {
      if (y+height>BOTTOM) {
        newPage();
        if (section) { text(current.ctx,section+" · 계속",LEFT,y,22,navy,800); y+=34; }
      }
      const currentY=y;y+=height;return currentY;
    }
    function heading(label) {
      if (y+74>BOTTOM) newPage();
      section=label;
      text(current.ctx,label,LEFT,block(37),25,navy,800);
    }
    function line(value,{size=20,color=ink,weight=400,bg,indent=0}={}) {
      const rows=wrap(current.ctx,value,RIGHT-LEFT-20-indent,size,weight);
      for (const part of rows) {
        const pos=block(size+12);
        if (bg) {current.ctx.fillStyle=bg;current.ctx.fillRect(LEFT+indent,pos,RIGHT-LEFT-indent,size+8);}
        text(current.ctx,part,LEFT+indent+6,pos+4,size,color,weight);
      }
    }
    newPage();
    heading("나의 진로 계획");
    if (report.name) line("이름 · "+report.name);
    for (const [label,value] of report.lines) line(label+" · "+value);
    if (report.story?.length) {
      y+=12;
      heading("과목으로 그리는 진로 이야기");
      for (const paragraph of report.story) {
        line(paragraph,{size:18});
        y+=8;
      }
    }
    y+=12;
    heading("계획 학점");
    line(`전체 ${report.credits.total}학점  /  교과 ${report.credits.subject}학점  /  창체 ${report.credits.activity}학점`,{weight:800,bg:"#edf2f9"});
    for (const group of report.credits.groups) line(`${group.label} · ${group.actual} / 최소 ${group.required}학점`,{size:18});
    for (const term of report.terms) {
      y+=12;
      heading(term.title+` · ${term.total}학점`);
      for (const item of term.items) {
        const [label,bg,color]=report.types[item.type];
        line(`${item.name} · ${item.credits}학점 · ${label}`,{size:18,bg,color,weight:700});
      }
      const [label,bg,color]=report.types.ACTIVITY;
      line(`${label} · ${term.activity}학점 (모의 배당)`,{size:18,bg,color,weight:700});
    }
    y+=12;
    heading("검토 사항");
    line("실제 학교 기준 미확인 · 규칙 "+report.version+" · 자료 확인일 "+report.date,{size:17,color:muted});
    const severities={ERROR:"수정 필요",UNKNOWN:"확인 필요",ADVISORY:"권장"};
    for (const issue of report.credits.issues) line(`${issue.ruleId} · ${severities[issue.severity]} · ${issue.message}`,{size:17});
    if (report.cert) {
      y+=12;
      heading("자격증 목표");
      for (const value of report.cert.length?report.cert:["미정"]) line(value);
    }
    return pages.map(({ctx,canvas},index)=>{
      ctx.fillStyle="#edf2f9";ctx.fillRect(0,1310,WIDTH/SCALE,HEIGHT/SCALE-1310);
      text(ctx,report.disclaimer,LEFT,1335,16,muted,700);
      text(ctx,`${index+1} / ${pages.length}`,RIGHT-73,1335,16,muted,700);
      return canvas;
    });
  }
  const jpegBlob=canvas=>new Promise((resolve,reject)=>{
    canvas.toBlob(blob=>blob?.type==="image/jpeg"?resolve(blob):reject(new Error("JPEG encoding failed")),"image/jpeg",0.94);
  });
  function createPDF(images) {
    const pageWidth=595.28;
    const pageHeight=841.89;
    const encoder=new TextEncoder();
    const chunks=[];
    const offsets=[0];
    let length=0;
    function append(value) {
      const chunk=typeof value==="string"?encoder.encode(value):value;
      chunks.push(chunk);
      length+=chunk.byteLength ?? chunk.size;
    }
    function object(number,...parts) {
      offsets[number]=length;
      append(number+" 0 obj\n");
      for (const part of parts) append(part);
      append("\nendobj\n");
    }
    const pageIds=images.map((_,index)=>3+index*3);
    append("%PDF-1.4\n");
    append(Uint8Array.of(37,226,227,207,211,10));
    object(1,"<< /Type /Catalog /Pages 2 0 R >>");
    object(2,`<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map(id=>id+" 0 R").join(" ")}] >>`);
    for (const [index,id] of pageIds.entries()) {
      const image=images[index];
      object(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /PageImage ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
      object(id+1,`<< /Type /XObject /Subtype /Image /Width ${WIDTH} /Height ${HEIGHT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`,image,"\nendstream");
      const draw=`q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/PageImage Do\nQ\n`;
      object(id+2,`<< /Length ${encoder.encode(draw).length} >>\nstream\n`,draw,"endstream");
    }
    const xref=length;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) append(String(offset).padStart(10,"0")+" 00000 n \n");
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks,{type:"application/pdf"});
  }
  async function save(report) {
    await document.fonts.ready;
    const images=[];
    for (const canvas of createPages(report)) {
      images.push(await jpegBlob(canvas));
      canvas.width=0;
    }
    const name=report.name.replace(/[<>:"/\\|?*\x00-\x1f]/g," ").trim().replace(/[. ]+$/g,"")||"나의";
    const url=URL.createObjectURL(createPDF(images));
    const link=document.createElement("a");
    link.href=url;
    link.download=name+"_진로학업설계서.pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  return {save,createPages};
})();
