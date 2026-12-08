import '@fontsource-variable/geist';
import './theme.css';
import './styles.css';
import {ctx,DAY_NAMES,norm,esc,normDay,parseTimePart,hourToMin,resolveRange,parseRange,parseCellTime,fmt,toMin,normCat,catClass,FIELD_RULES,FIELDS,matchHeader,detectTable,transpose,detectGrid,detectBlocks,extractInlineTime,splitSection,TITLE_RE,cleanFac,extractBlocks,RAW,CATALOG,FIELD_ORDER,STOP,normText,matchSpecs,titleCase,analyze,buildCoursesAuto,suggestCombos,disp,dispName,autoConfig,blankEntry,extractTable,parseCell,BREAK_RE,extractGrid,extractAll,itemsToGrid,toSession,buildCourses,overlap,findConflicts,findCombos} from './core.js';
import {readFile,readPaste,kindOf} from './readers.js';
import {initGlobalMotion,initMotion,ddHtml,setMenu,prepareRoll,applyTheme,themeMode} from './motion.js';
import {mountGallery,playIntro} from './gallery.js';
import morphdom from 'morphdom';


/* ================= APP ================= */
const S={step:'landing',fileInfo:null,status:null,sources:[],cfgs:{},opts:{fillDown:true,sheetAs:'none'},activeSheet:'',
  entries:[],nextId:1,search:'',selRows:new Set(),
  sel:{major:'',minor:'',core:'',other:{}},mode:'sections',courses:[],choice:{},view:'schedule',ghost:true,combos:null,lunchAt:780,selLabel:'',pick:{division:'',cls:{},el:{}}};

const sizeStr=b=>b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB';

async function handleFile(file){
  const kind=kindOf(file);
  S.fileInfo={name:file.name,type:kind?({xlsx:'Excel',csv:'CSV',pdf:'PDF',image:'Image'})[kind]:(file.type||'Unknown'),size:sizeStr(file.size)};
  S.status={kind:'',text:'Uploaded. Starting…'}; refresh();
  if(!kind){S.status={kind:'err',text:'This file type is not supported. Use .xlsx, .csv, .pdf, .png, .jpg or .jpeg.'}; refresh(); return;}
  const say=t=>setStatus(t,'');
  try{
    say(kind==='image'||kind==='pdf'?'Reading your timetable… (images and scanned pages need OCR, which can take a minute)':'Reading your timetable…');
    const sources=await readFile(file,say);
    await finishExtraction(sources);
  }catch(err){S.status={kind:'err',text:(err&&err.message)||'Something went wrong while reading the file.'}; refresh();}
}
async function finishExtraction(sources){
  sources=sources.filter(s=>s.grid.length);
  if(!sources.length) throw new Error('No table content was found in this file.');
  S.sources=sources; S.cfgs={}; sources.forEach(s=>S.cfgs[s.name]=autoConfig(s)); S.activeSheet=sources[0].name;
  runExtract();
  if(!S.entries.length){S.status={kind:'err',text:'We could read the file but could not recognise a timetable in it. Try the Excel or PDF version of the timetable, or paste the table below.'}; refresh(); return;}
  S.status={kind:'ok',text:'Timetable successfully processed.'}; refresh();
  const bad=S.entries.filter(e=>issueOf(e,hasCats())[0]==='bad').length;
  setTimeout(()=>{if(S.step==='upload') go(S.entries.length&&bad<=S.entries.length*.1?'select':'verify');},700);
}
function setStatus(t,kind){S.status={kind,text:t}; const el=document.getElementById('status'); if(el){el.textContent=t; el.className='status '+kind;}}
function runExtract(){
  const list=extractAll(S.sources,S.cfgs,S.opts);
  S.entries=list.map(e=>Object.assign(e,{id:S.nextId++})); S.selRows=new Set(); S.pick={division:'',cls:{},el:{}}; S.sm={div:'',major:'',minor:''}; S.over={core:{},spec:{}}; S.custom=[]; S.sm={div:'',major:'',minor:''}; S.over={core:{},spec:{}}; S.custom=[];
}

/* ---- navigation ---- */
function go(step){S.step=step; render(); window.scrollTo(0,0);}
const SHORT={mm:'Marketing',hr:'HR',af:'Finance',ib:'International Business',en:'Entre&shy;preneur&shy;ship',ss:'Sustain&shy;ability',ba:'Analytics'};
const pad2=n=>String(n).padStart(2,'0');
const titleHtml=(lines,cls='d-xl')=>`<h1 class="${cls}">${lines.map((l,i)=>`<span class="rv-line" data-rv="title" data-delay="${(i*0.09).toFixed(2)}">${l}</span>`).join('')}</h1>`;
function mobilize(root){
  const small=matchMedia('(max-width:900px)').matches, mid=matchMedia('(max-width:1200px)').matches;
  root.querySelectorAll('table:not(.sched)').forEach(t=>{
    const heads=[...t.querySelectorAll('thead th')].map(h=>h.textContent.trim());
    t.classList.add('rt'); t.classList.toggle('wide',heads.length>=10);
    t.classList.toggle('cards',small||(heads.length>=10&&mid));
    t.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>{if(heads[i]&&!td.dataset.label) td.dataset.label=heads[i];}));
  });
}
addEventListener('resize',()=>{const a=document.getElementById('app'); if(a) mobilize(a);});
function renderChrome(){
  const links=[['landing','Home',1],['upload','Upload',1],['select','Select',!!S.entries.length],['result','Timetable',!!S.courses.length]];
  const menu=document.getElementById('menu');
  menu.innerHTML=`<div class="menu-in"><div class="menu-links">${links.map(([to,t,ok],r)=>`<button class="ml${S.step===to||(S.step==='verify'&&to==='select')?' cur':''}" data-act="nav" data-to="${to}" data-roll style="--r:${r}"${ok?'':' disabled'}><small>[${pad2(r+1)}]</small><span class="mlt">${t}</span></button>`).join('')}</div>
    <div class="menu-side"><div class="blk-m"><span class="label"><i class="mk"></i>Theme</span><div class="tabs" id="theme-tabs">${['auto','light','dark'].map(k=>`<button data-act="theme" data-mode="${k}" class="${themeMode()===k?'on':''}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}</div></div>
    <div class="blk-m"><span class="label"><i class="mk o"></i>Privacy</span><p>Your timetable is read in this browser tab. Nothing is uploaded.</p></div></div></div>`;
  const foot=document.getElementById('foot'); foot.innerHTML=(S.step==='landing'||S.step==='nf')?'':'<div class="foot-bot"><span>Schedule Maker</span><span>Runs in your browser. Nothing is uploaded.</span></div>';
  prepareRoll(menu);
}const VIEWS=()=>({landing:vLanding,upload:vUpload,verify:vVerify,select:vSelect,result:vResult,nf:vNotFound})[S.step]();
// edits inside a screen update only what changed: no reload, no replayed animations, scroll and focus stay
function refresh(){
  if(S.step==='landing'||S.step==='nf') return;
  const app=document.getElementById('app');
  morphdom(app,`<main id="app"><section class="page">${VIEWS()}</section></main>`,{childrenOnly:true,onBeforeElUpdated(from,to){
    if(from.isEqualNode(to)) return false;
    if(from.tagName==='DETAILS'){ if(from.open) to.setAttribute('open',''); else to.removeAttribute('open'); }
    return true;}});
  mobilize(app); renderChrome();
}
function render(){
  if(S.gal){S.gal.destroy(); S.gal=null;}
  setMenu(false); const mb=document.querySelector('.menu-btn b'); if(mb) mb.textContent='Menu';
  document.body.dataset.step=S.step;
  const app=document.getElementById('app');
  const html=VIEWS();
  app.innerHTML=(S.step==='landing'||S.step==='nf')?html:`<section class="page">${html}</section>`;
  mobilize(app); renderChrome(); initMotion(app);
  if(S.step==='landing') mountLanding();
}
function vNotFound(){
  return `<section class="nf"><div class="globe" data-globe></div>
    <div style="position:relative;z-index:1;display:grid;gap:40px;align-items:end;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">${titleHtml(['404'])}
    <div style="display:grid;gap:18px;justify-items:start;padding-bottom:14px"><span class="label"><i class="mk"></i>Lost in orbit</span><p class="lead">This page doesn’t exist yet. Like most of the clashes you’ll avoid here.</p><button class="btn primary big" data-act="backhome" style="min-width:min(100%,240px)">Back to start</button></div></div></section>`;
}

/* ---- landing ---- */
const GROUPS=['Business','Tech & Science','Arts & Design'];
const FIELD_GROUP={'Management':'Business','Finance':'Business','Analytics & Data':'Business','Technology':'Tech & Science','Science':'Tech & Science','Arts & Society':'Arts & Design','Design & Media':'Arts & Design'};
const galItems=()=>FIELD_ORDER.map((f,i)=>({idx:pad2(i+1),short:f,name:f,group:FIELD_GROUP[f],kind:CATALOG.filter(c=>c.field===f).slice(0,3).map(c=>c.name).join(', ')+' and more'}));
const NOW0='<div class="thumb">00</div><div><span class="label"><i class="mk"></i>Now showing</span><p class="body"><span class="muted">[00]</span> Schedule Maker</p><p class="muted">Works with any college timetable</p></div>';
function setNow(it){
  const el=document.getElementById('gal-now'); if(!el) return;
  el.innerHTML=it?`<div class="thumb" style="background:var(--c${+it.idx});color:var(--c${+it.idx}-t);border-color:transparent">${it.idx}</div><div><span class="label"><i class="mk"></i>Now showing</span><p class="body"><span class="muted">[${it.idx}]</span> ${esc(it.name)}</p><p class="muted">${esc(it.kind)}</p></div>`:NOW0;
}
function applyGalFilter(){
  const f=S.galF||'all';
  if(S.gal) S.gal.setFilter(f==='all'?()=>true:it=>it.group===f);
  document.querySelectorAll('#gal-tabs button').forEach(b=>b.classList.toggle('on',b.dataset.f===f));
}
function mountLanding(){
  const host=document.getElementById('gal'); if(!host) return;
  S.gal=mountGallery(host,{items:galItems(),onOpen:()=>go('upload'),onHover:setNow});
  applyGalFilter();
  const g=S.gal; playIntro({name:'Schedule Maker',line1:'Timetables, sorted.',line2:'Upload. Select. Done.'}).then(()=>g.start());
}
function vLanding(){
  const f=S.galF||'all', items=galItems();
  const tab=(k,t,c)=>`<button data-act="galf" data-f="${esc(k)}" class="${f===k?'on':''}">${esc(t)} <em>[${pad2(c)}]</em></button>`;
  return `<section class="hero" id="hero"><div class="gal" id="gal"></div>
    <div class="gal-index"><div class="tabs" id="gal-tabs">${tab('all','All',items.length)}${GROUPS.map(g=>tab(g,g,items.filter(i=>i.group===g).length)).join('')}</div></div>
    <div class="gal-about"><p class="body">Upload your college timetable. Get your own week.</p></div>
    <div class="gal-now" id="gal-now">${NOW0}</div>
    <div class="gal-hint">Hover to preview, click to start</div></section>`;
}

/* ---- upload ---- */
function vUpload(){
  const f=S.fileInfo, st=S.status;
  return `${titleHtml(['Upload'])}
  <div style="margin-top:80px">
    <div class="drop" id="drop" tabindex="0" role="button" data-act="pick" aria-label="Upload timetable file">
      <h2>Drop your timetable here, or click to choose</h2>
      <p class="muted">Excel · CSV · PDF · Image</p>
      <input type="file" id="file" class="sr" accept=".xlsx,.xls,.xlsm,.csv,.tsv,.pdf,.png,.jpg,.jpeg,.webp">
    </div>
    ${f&&st?`<div class="status ${st.kind}" id="status" role="status">${esc(f.name)} · ${esc(st.text)}</div>`:''}
    <details style="margin-top:48px"><summary>Paste a table instead</summary>
      <textarea id="paste" placeholder="Course&#9;Day&#9;Start&#9;End …"></textarea>
      <div><button class="btn" data-act="usepaste">Read pasted table</button></div></details>
  </div>`;
}

/* ---- verify ---- */
const EDIT_FIELDS=[['course','Course'],['code','Code'],['category','Type'],['specialisation','Specialisation'],['division','Division'],['batch','Batch'],['option','Option'],['day','Day'],['start','Start'],['end','End'],['faculty','Faculty'],['room','Room']];
const hasCats=()=>S.entries.some(e=>['Major','Minor','Core'].includes(e.category));
function issueOf(e,hc){
  if(hc===undefined) hc=hasCats();
  if(!e.course&&!e.code) return ['bad','No course name'];
  if(!e.day) return ['bad','No day'];
  const s=toMin(e.start), en=toMin(e.end);
  if(s==null||en==null) return ['bad','Missing time'];
  if(en<=s) return ['bad','End is not after start'];
  if(!e.category&&hc) return ['warn','No type set'];
  return ['',''];
}
function cellInput(e,f){
  if(f==='day') return `<select data-id="${e.id}" data-f="day"><option value=""></option>${DAY_NAMES.map(d=>`<option${e.day===d?' selected':''}>${d}</option>`).join('')}</select>`;
  if(f==='start'||f==='end') return `<input type="time" data-id="${e.id}" data-f="${f}" value="${esc(e[f])}">`;
  return `<input data-id="${e.id}" data-f="${f}" value="${esc(e[f])}"${f==='category'?' list="cats"':''}>`;
}
function rowsHtml(){
  const q=norm(S.search);
  const list=S.entries.filter(e=>!q||norm(Object.values(e).join(' ')).includes(q));
  S.shown=list.map(e=>e.id);
  const hc=hasCats();
  const html=list.slice(0,400).map(e=>{
    const [k,t]=issueOf(e,hc);
    return `<tr data-row="${e.id}" class="${k==='bad'?'bad':''}"><td><input type="checkbox" data-sel="${e.id}" ${S.selRows.has(e.id)?'checked':''} aria-label="Select row"></td>${EDIT_FIELDS.map(([f,l])=>`<td data-label="${l}">${cellInput(e,f)}</td>`).join('')}<td class="flag" data-label="Check">${esc(t)}</td><td><button class="btn small" data-act="delrow" data-id="${e.id}" aria-label="Delete row">✕</button></td></tr>`;
  }).join('');
  return html+(list.length>400?`<tr><td colspan="15" class="muted">Showing the first 400 of ${list.length} matching rows. Use search to narrow down.</td></tr>`:'')+(!list.length?'<tr><td colspan="15" class="muted">No entries to show.</td></tr>':'');
}
function summaryHtml(){
  const hc=hasCats(); const bad=S.entries.filter(e=>issueOf(e,hc)[0]==='bad').length, warn=S.entries.filter(e=>issueOf(e,hc)[0]==='warn').length;
  return `<b>We found ${S.entries.length} timetable entries.</b> ${bad?`<span style="color:var(--bad)">${bad} need attention (missing day, time or name).</span>`:'<span style="color:var(--ok)">All entries have a day and time.</span>'}${warn?` <span class="muted">${warn} have no Type (Major / Minor / Core) yet.</span>`:''}`;
}
function mappingHtml(){
  const cfg=S.cfgs[S.activeSheet]; if(!cfg) return '';
  const src=S.sources.find(s=>s.name===S.activeSheet);
  const width=Math.max(0,...src.grid.map(r=>r.length));
  const hdr=(src.grid[cfg.headerRow]||[]);
  const colOpts=sel=>'<option value="">— none —</option>'+Array.from({length:width},(_,i)=>`<option value="${i}"${sel===i?' selected':''}>${esc((hdr[i]||'Column '+(i+1)).slice(0,30))}</option>`).join('');
  const label={course:'Course name',code:'Course code',category:'Type (Major/Minor/Core)',specialisation:'Specialisation',division:'Division',batch:'Batch',option:'Option / section',semester:'Semester',day:'Day',start:'Start time',end:'End time',time:'Time range (one column)',faculty:'Faculty',room:'Room'};
  const preview=src.grid.slice(0,8).map(r=>'<tr>'+Array.from({length:Math.min(width,12)},(_,i)=>`<td>${esc((r[i]||'').slice(0,28))}</td>`).join('')+'</tr>').join('');
  return `<div class="row" style="margin:10px 0">
    ${S.sources.length>1?`<div class="field" style="min-width:160px"><label>Sheet / page</label><select data-cfg="sheet">${S.sources.map(s=>`<option${s.name===S.activeSheet?' selected':''}>${esc(dispName(s))}</option>`).join('')}</select></div>`:''}
    <div class="field" style="min-width:160px"><label>Layout</label><select data-cfg="layout"><option value="table"${cfg.layout==='table'?' selected':''}>List (one row per class)</option><option value="blocks"${cfg.layout==='blocks'?' selected':''}>Day blocks (classes as columns)</option><option value="grid"${cfg.layout==='grid'?' selected':''}>Grid (days × times)</option></select></div>
    <div class="field" style="min-width:120px"><label>Header row</label><input type="number" min="1" data-cfg="headerRow" value="${cfg.headerRow+1}"></div>
    <div class="field" style="min-width:160px"><label>Include this sheet</label><select data-cfg="include"><option value="1"${cfg.include?' selected':''}>Yes</option><option value="0"${!cfg.include?' selected':''}>No</option></select></div>
    ${S.sources.length>1?`<div class="field" style="min-width:200px"><label>Use sheet name as</label><select data-opt="sheetAs">${[['none','Nothing'],['division','Division'],['specialisation','Specialisation'],['category','Type']].map(([v,l])=>`<option value="${v}"${S.opts.sheetAs===v?' selected':''}>${l}</option>`).join('')}</select></div>`:''}
  </div>
  ${cfg.unrecognised?'<div class="notice">We could not recognise the layout of this sheet. Set the header row and match the columns below, or switch the layout to Grid.</div>':''}
  ${cfg.layout==='blocks'?`<p class="muted">Day blocks detected: ${esc((cfg.dayRows||[]).map(r=>src.grid[r][0]).join(', ')||'none')}. Each class column (for example “Class - TY A”) becomes the Division. A section letter at the end of a course name (“Mergers and Acquisitions-B”) becomes the Option. A time written inside a cell (“8:30 to 11:00”) wins over the time in the left column.</p>`:cfg.layout==='grid'?`<p class="muted">Grid detected: days found are ${esc((cfg.dayCols||[]).map(d=>d[1]).join(', ')||'none')}. Each filled cell becomes one entry; consecutive identical cells are joined into one longer class. Type and Division are read from cell text when it says Major/Minor/Core or Div/Section; otherwise set them below with "Set for selected rows".</p>`
  :`<div class="row" style="align-items:stretch">${FIELDS.map(f=>`<div class="field" style="min-width:170px;flex:0 0 170px"><label>${label[f]}</label><select data-cfg="map" data-field="${f}">${colOpts(cfg.mapping[f]==null?null:cfg.mapping[f])}</select></div>`).join('')}</div>
  <label style="display:block;margin-top:10px"><input type="checkbox" data-opt="fillDown" ${S.opts.fillDown?'checked':''}> Fill blank Day / Type / Specialisation / Division cells from the row above (for merged cells)</label>`}
  <div style="margin:12px 0"><button class="btn primary" data-act="reextract">Re-read with these settings</button> <span class="muted">This replaces the entries below, including manual edits.</span></div>
  <div class="scroll"><table><tbody>${preview}</tbody></table></div>`;
}
function vVerify(){
  const bulkFields=[['category','Type'],['specialisation','Specialisation'],['division','Division'],['batch','Batch'],['semester','Semester'],['faculty','Faculty'],['room','Room']];
  return `${titleHtml(['Review'],'d-s')}<div style="height:26px"></div>
  <p class="muted" style="margin-top:0">Automatic reading can make mistakes, especially from images. Fix anything wrong before continuing. Everything downstream uses this table.</p>
  <details><summary>How we read this file (column matching)</summary><div id="mapping">${mappingHtml()}</div></details>
  <div class="card" style="margin-top:16px">
    <div id="vsummary" style="margin-bottom:12px">${summaryHtml()}</div>
    <div class="row" style="margin-bottom:12px">
      <input id="search" type="search" placeholder="Search entries" value="${esc(S.search)}" style="flex:1;min-width:180px;border:1px solid var(--line-strong);border-radius:10px;padding:8px 12px;background:var(--surface)" aria-label="Search entries">
      <button class="btn small" data-act="selshown">Select all shown</button><button class="btn small" data-act="selnone">Clear selection</button>
      <button class="btn small" data-act="addrow">+ Add entry</button>
    </div>
    <div class="row" style="margin-bottom:12px"><span class="muted">Set for selected rows:</span>
      <select id="bulkf" aria-label="Field to set" style="border:1px solid var(--line-strong);border-radius:8px;padding:6px 8px;background:var(--surface)">${bulkFields.map(([f,l])=>`<option value="${f}">${l}</option>`).join('')}</select>
      <input id="bulkv" list="cats" placeholder="Value" style="border:1px solid var(--line-strong);border-radius:8px;padding:6px 8px;background:var(--surface)" aria-label="Value">
      <button class="btn small" data-act="bulk">Apply</button></div>
    <datalist id="cats"><option>Major</option><option>Minor</option><option>Core</option></datalist>
    <div class="scroll" style="max-height:60vh"><table><thead><tr><th></th>${EDIT_FIELDS.map(([,l])=>`<th>${l}</th>`).join('')}<th>Check</th><th></th></tr></thead><tbody id="tbody">${rowsHtml()}</tbody></table></div>
  </div>
  <div class="row" style="margin-top:18px"><button class="btn" data-act="toupload">Back</button><button class="btn primary" data-act="tosel" ${S.entries.length?'':'disabled'}>Looks right — continue</button></div>`;
}

/* ---- select ---- */
function distinct(list){
  const m=new Map(); list.forEach(v=>{const k=norm(v); if(k&&!m.has(k)) m.set(k,String(v).trim());});
  return [...m.values()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
}
function selectOptions(){
  const E=S.entries;
  const majors=distinct(E.filter(e=>e.category==='Major').map(e=>e.specialisation));
  const minors=distinct(E.filter(e=>e.category==='Minor').map(e=>e.specialisation));
  const cores=distinct(E.filter(e=>e.category==='Core').map(e=>e.division));
  const otherCats=distinct(E.map(e=>e.category).filter(c=>c&&!['Major','Minor','Core'].includes(c)));
  const others=otherCats.map(c=>({cat:c,values:distinct(E.filter(e=>norm(e.category)===norm(c)).map(e=>e.specialisation||e.division))}));
  return {majors,minors,cores,others};
}
function optList(vals,cur,none){return `<option value="">${none}</option>`+vals.map(v=>`<option${norm(v)===norm(cur)?' selected':''}>${esc(v)}</option>`).join('');}
function vSelect(){
  S.smart=ctx.smart=false;
  if(!hasCats()){S.A=analyze(S.entries,S.over,S.custom); if(S.A.specs.length>=2){S.smart=ctx.smart=true; return vSelectSmart();} return vSelectPicker();}
  const o=selectOptions(), E=S.entries;
  const noCat=E.filter(e=>!e.category).length;
  const coreNoDiv=E.filter(e=>e.category==='Core'&&!e.division).length;
  const majNoSpec=E.filter(e=>e.category==='Major'&&!e.specialisation).length, minNoSpec=E.filter(e=>e.category==='Minor'&&!e.specialisation).length;
  return `${titleHtml(['Select'])}<div style="height:40px"></div>
  <p class="muted" style="margin-top:0">These lists come from the timetable you uploaded.</p>
  <div class="card">
    <div class="row" style="align-items:flex-start">
      <div class="field"><label for="s-major">Major</label><select id="s-major" data-sel-key="major">${optList(o.majors,S.sel.major,'Select your Major')}</select></div>
      <div class="field"><label for="s-minor">Minor</label><select id="s-minor" data-sel-key="minor">${optList(o.minors,S.sel.minor,'Select your Minor (or none)')}</select></div>
      <div class="field"><label for="s-core">Core Division</label><select id="s-core" data-sel-key="core">${optList(o.cores,S.sel.core,'Select your Core Division')}</select></div>
    </div>
    ${o.others.length?`<div class="row" style="margin-top:14px;align-items:flex-start">${o.others.map((x,i)=>`<div class="field"><label>${esc(x.cat)} group (optional)</label><select data-sel-other="${esc(x.cat)}">${optList(x.values,S.sel.other[x.cat],'None')}</select></div>`).join('')}</div>`:''}
    <div class="field" style="margin-top:16px;max-width:560px"><label for="s-mode">When a course appears in several rows</label>
      <select id="s-mode"><option value="sections"${S.mode==='sections'?' selected':''}>Group rows with the same faculty / batch / division into one option (rows are sessions of that option)</option><option value="rows"${S.mode==='rows'?' selected':''}>Treat every row as a separate option</option></select></div>
    ${!o.majors.length&&!o.minors.length&&!o.cores.length?'<div class="notice bad">No Major, Minor or Core entries were found. Go back and set the Type (and Specialisation / Division) for your entries.</div>':''}
    ${noCat?`<div class="notice">${noCat} entries have no Type, so they cannot be matched to Major, Minor or Core and will not appear.</div>`:''}
    ${coreNoDiv?`<div class="notice">${coreNoDiv} Core entries have no Division and will not appear.</div>`:''}
    ${majNoSpec||minNoSpec?`<div class="notice">${majNoSpec+minNoSpec} Major/Minor entries have no Specialisation and will not appear.</div>`:''}
  </div>
  <div class="row" style="margin-top:18px"><button class="btn" data-act="toverify">Back to review</button><button class="btn primary big" data-act="generate">Generate My Timetable</button></div>`;
}

/* ---- picker mode: used when the file has no Major/Minor/Core labels (e.g. class-column timetables) ---- */
const TYPES=['Core','Major','Minor','Elective'];
function sessText(list){
  const seen=new Set();
  return list.slice().sort((a,b)=>DAY_NAMES.indexOf(a.day)-DAY_NAMES.indexOf(b.day)||(toMin(a.start)||0)-(toMin(b.start)||0))
    .map(e=>e.day?(e.day+' '+(toMin(e.start)!=null&&toMin(e.end)!=null?disp(toMin(e.start))+'–'+disp(toMin(e.end)):'time?')):'day?')
    .filter(x=>!seen.has(x)&&seen.add(x)).join(', ');
}
function pickerData(){
  const E=S.entries, cls=new Map(), el=new Map();
  E.forEach(e=>{
    const name=e.course||e.code; if(!name) return;
    if(e.option){
      const k=norm(name); if(!el.has(k)) el.set(k,{name,options:new Map()});
      const o=el.get(k).options, ok=norm(e.option)+'|'+norm(e.division);
      if(!o.has(ok)) o.set(ok,{section:e.option,division:e.division,sessions:[]});
      o.get(ok).sessions.push(e);
    } else {
      const k=norm(name)+'||'+norm(e.division);
      if(!cls.has(k)) cls.set(k,{key:k,name,division:e.division,sessions:[]});
      cls.get(k).sessions.push(e);
    }
  });
  const shared={}; cls.forEach(g=>{const n=norm(g.name); (shared[n]=shared[n]||new Set()).add(norm(g.division));});
  return {divs:distinct(E.map(e=>e.division)),cls:[...cls.values()],el:[...el.values()],shared};
}
function pickState(kind,key){
  const P=S.pick[kind]; if(!P[key]) P[key]={on:false,type:kind==='el'?'Elective':'Major'};
  return P[key];
}
function applyPickDefaults(){
  const d=pickerData(); S.pick.cls={};
  d.cls.forEach(g=>{
    const shared=d.shared[norm(g.name)].size>=2, inDiv=norm(g.division)===norm(S.pick.division);
    S.pick.cls[g.key]={on:inDiv&&shared,type:shared?'Core':'Major'};
  });
}
function typeSel(kind,key,cur){return `<select data-pick-type="${kind}" data-key="${esc(key)}" aria-label="Type">${TYPES.map(t=>`<option${t===cur?' selected':''}>${t}</option>`).join('')}</select>`;}
function vSelectPicker(){
  const d=pickerData(), P=S.pick;
  const mine=d.cls.filter(g=>!d.divs.length||norm(g.division)===norm(P.division));
  const others=d.cls.filter(g=>!mine.includes(g));
  const byName=(a,b)=>a.name.localeCompare(b.name);
  const rows=(groups,showCls)=>groups.slice().sort(byName).map(g=>{const st=P.cls[g.key]||{on:false,type:'Major'};
    return `<tr><td><input type="checkbox" data-pick-on="cls" data-key="${esc(g.key)}" ${st.on?'checked':''} aria-label="Take ${esc(g.name)}"></td><td>${esc(g.name)}${showCls?' <span class="muted">('+esc(g.division)+')</span>':''}</td><td class="muted">${esc(sessText(g.sessions))}</td><td>${typeSel('cls',g.key,st.type)}</td></tr>`;}).join('');
  const head='<thead><tr><th></th><th>Course</th><th>When</th><th>Type</th></tr></thead>';
  const ready=!d.divs.length||P.division;
  const elRows=d.el.slice().sort(byName).map(x=>{const st=P.el[norm(x.name)]||{on:false,type:'Elective'};
    const secs=[...x.options.values()].sort((a,b)=>a.section.localeCompare(b.section)).map(o=>`<b>${esc(o.section)}</b>${o.division?' ('+esc(o.division)+')':''}: ${esc(sessText(o.sessions))}`).join('<br>');
    return `<tr><td><input type="checkbox" data-pick-on="el" data-key="${esc(norm(x.name))}" ${st.on?'checked':''} aria-label="Take ${esc(x.name)}"></td><td>${esc(x.name)}<div class="muted">${x.options.size} section${x.options.size===1?'':'s'}</div></td><td class="muted">${secs}</td><td>${typeSel('el',norm(x.name),st.type)}</td></tr>`;}).join('');
  return `${titleHtml(['Select'])}<div style="height:40px"></div>
  <p class="muted" style="margin-top:0">This timetable is organised by class, with no Major / Minor / Core labels, so you choose your class and then tick the courses you take. You set each course’s type, and it is shown on your timetable.</p>
  ${d.divs.length?`<div class="card"><div class="field" style="max-width:360px"><label for="s-div">Your class (Core Division)</label><select id="s-div" data-pick-div>${optList(d.divs,P.division,'Select your class')}</select></div></div>`:''}
  ${ready?`<div class="card"><h3 style="font-size:20px;margin-bottom:6px">Courses${P.division?' in '+esc(P.division):''}</h3>
    <p class="muted" style="margin-top:0">Ticked by default: courses that run in more than one class, which are usually the core courses. Untick or re-type anything that is not right.</p>
    <div class="scroll"><table>${head}<tbody>${rows(mine,false)||'<tr><td colspan="4" class="muted">No fixed-section courses in this class.</td></tr>'}</tbody></table></div>
    ${others.length?`<details style="margin-top:12px"><summary>Courses from other classes (${others.length})</summary><div class="scroll" style="margin-top:10px"><table>${head}<tbody>${rows(others,true)}</tbody></table></div></details>`:''}</div>
  ${d.el.length?`<div class="card"><h3 style="font-size:20px;margin-bottom:6px">Courses with sections (electives)</h3>
    <p class="muted" style="margin-top:0">Tick every course you take. You choose the section on the next screen, or let the finder suggest combinations that do not clash.</p>
    <div class="scroll"><table>${head}<tbody>${elRows}</tbody></table></div></div>`:''}
  <div class="card"><div class="field" style="max-width:560px"><label for="s-mode">When a course appears in several rows</label>
    <select id="s-mode"><option value="sections"${S.mode==='sections'?' selected':''}>Group rows with the same section / class into one option</option><option value="rows"${S.mode==='rows'?' selected':''}>Treat every row as a separate option</option></select></div></div>`
  :'<div class="notice">Choose your class to see its courses.</div>'}
  <div class="row" style="margin-top:18px"><button class="btn" data-act="toverify">Back to review</button><button class="btn primary big" data-act="generate" ${ready?'':'disabled'}>Generate My Timetable</button></div>`;
}
function generatePicker(){
  const picked=[];
  S.entries.forEach(e=>{
    const name=e.course||e.code; if(!name) return;
    const st=e.option?S.pick.el[norm(name)]:S.pick.cls[norm(name)+'||'+norm(e.division)];
    if(st&&st.on) picked.push(Object.assign({},e,{category:st.type}));
  });
  S.picked=picked; S.courses=buildCourses(picked,S.mode); S.choice={}; S.combos=null;
  const nEl=Object.values(S.pick.el).filter(x=>x.on).length;
  S.selLabel=[S.pick.division&&'Class: '+S.pick.division, nEl&&nEl+' elective course'+(nEl===1?'':'s')].filter(Boolean).join(' · ')||'No selections';
  go('result');
}
function autoLunch(active){
  const ends=[...new Set(active.map(s=>s.e).filter(e=>e>=660&&e<=900))]; let best=null;
  ends.forEach(E=>{ if(active.some(s=>s.s<E&&s.e>E)) return; const nxt=active.filter(s=>s.s>=E).map(s=>s.s); if(!nxt.length) return; const gap=Math.min(...nxt)-E; if(!best||gap>best.gap) best={E,gap}; });
  return best&&best.gap>=30?best.E:780;
}
function scheduleHtml(active,conflicts){
  if(!active.length) return '<div class="notice">Nothing chosen yet. Pick a section for each course.</div>';
  const clash=new Set(); conflicts.forEach(c=>{clash.add(c.a);clash.add(c.b);});
  const days=DAY_NAMES.filter(d=>active.some(s=>s.day===d)), full={Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday',Sun:'Sunday'};
  const L=autoLunch(active);
  const parts=days.map(d=>({am:active.filter(s=>s.day===d&&s.s<L).sort((a,b)=>a.s-b.s),pm:active.filter(s=>s.day===d&&s.s>=L).sort((a,b)=>a.s-b.s)}));
  const nAm=Math.max(...parts.map(p=>p.am.length)), nPm=Math.max(...parts.map(p=>p.pm.length));
  const room=s=>s.venue||s.room?`<div class="sc-room">${esc(s.venue||s.room)}</div>`:'';
  const cell=s=>s?`<td class="sc ${catClass(s.cat)}${clash.has(s)?' clash':''}"><div class="sc-name">${clash.has(s)?'⚠ ':''}${esc(dispName(s))}</div><div class="sc-time">${disp(s.s)}–${disp(s.e)}</div>${room(s)}<div class="sc-meta"><span class="pill ${catClass(s.cat)}">${esc(s.cat||'Other')}</span>${s.faculty?' '+esc(s.faculty):''}</div></td>`:'<td class="sc empty"></td>';
  const block=key=>Array.from({length:key==='am'?nAm:nPm},(_,i)=>`<tr>${parts.map(p=>cell(p[key][i])).join('')}</tr>`).join('');
  const agenda=days.map((d,i)=>`<section class="ag-day"><h4>${full[d]}</h4>${parts[i].am.concat(parts[i].pm).map(s=>`<div class="ag-item ${catClass(s.cat)}${clash.has(s)?' clash':''}"><div class="ag-time">${disp(s.s)}<br>${disp(s.e)}</div><div><b>${clash.has(s)?'⚠ ':''}${esc(dispName(s))}</b>${room(s)}<div class="sc-meta"><span class="pill ${catClass(s.cat)}">${esc(s.cat||'Other')}</span>${s.faculty?' '+esc(s.faculty):''}</div></div></div>`).join('')}</section>`).join('');
  return `<table class="sched"><thead><tr>${days.map(d=>`<th>${full[d]}</th>`).join('')}</tr></thead><tbody>${block('am')}${nPm&&nAm?`<tr><td class="lunch" colspan="${days.length}">Lunch</td></tr>`:''}${block('pm')}</tbody></table><div class="agenda">${agenda}</div>`;
}

/* ---- smart flow: division + major + minor, everything else is worked out ---- */
function vSelectSmart(){
  const A=S.A, M=S.sm, sp=id=>A.specs.find(x=>x.id===id);
  const specOpts=A.specs.map(x=>({v:x.id,t:esc(x.name)+' ('+x.subjects.length+')'}));
  const divs=A.divs.map(d=>({v:esc(d),t:esc(d)}));
  const minors=[{v:'',t:'No minor'}].concat(specOpts.filter(o=>o.v!==M.major));
  const hint=id=>id&&sp(id)?`<div class="hint">${sp(id).subjects.map(x=>esc(x.name)).join(' · ')}</div>`:'';
  const unm=A.subs.filter(x=>!x.core&&!x.specs.length);
  const rows=A.subs.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(x=>{
    const free=A.all.filter(c=>!x.specs.includes(c.id));
    return `<tr><td>${esc(x.name)}</td><td><select data-core="${esc(x.key)}" aria-label="Subject type"><option value="1"${x.core?' selected':''}>Core</option><option value="0"${x.core?'':' selected'}>Elective</option></select></td><td>${x.core?'<span class="muted">—</span>':x.specs.map(id=>{const c=A.all.find(y=>y.id===id)||{name:id};return `<label class="chip"><input type="checkbox" data-spec="${esc(x.key)}|${esc(id)}" checked> ${esc(c.name)}</label>`;}).join(' ')+`<select data-addspec="${esc(x.key)}" aria-label="Add to a specialisation"><option value="">Add to…</option>${free.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>`}</td></tr>`;}).join('');
  return `${titleHtml(['Select'])}
  <div class="trio" style="margin-top:80px${A.divs.length?'':';grid-template-columns:repeat(2,minmax(0,1fr))'}">
    ${A.divs.length?`<div class="field"><label>Division</label>${ddHtml('id="m-div" data-sm="div"',divs,esc(M.div),'Select your division')}</div>`:''}
    <div class="field"><label>Major</label>${ddHtml('id="m-major" data-sm="major"',specOpts,M.major,'Select your Major')}${hint(M.major)}</div>
    <div class="field"><label>Minor</label>${ddHtml('id="m-minor" data-sm="minor"',minors,M.minor,'Select your Minor (or none)')}${hint(M.minor)}</div>
  </div>
  <div style="margin-top:56px"><button class="btn primary big" data-act="generate" ${(!A.divs.length||M.div)&&M.major?'':'disabled'} style="min-width:min(100%,360px)">Generate My Timetable</button></div>
  <div style="margin-top:110px">
    <details${unm.length?' open':''}><summary>How subjects were sorted${unm.length?' · '+unm.length+' not placed yet':''}</summary>
      <p class="muted">Subjects that run in most divisions are core. Electives are matched to a specialisation by name. Change anything that looks wrong, or add your own specialisation.</p>
      <div class="scroll"><table><tbody>${rows}</tbody></table></div>
      <div class="row" style="margin-top:18px"><input id="custom-name" placeholder="New specialisation, e.g. Robotics" style="max-width:340px"><button class="btn small" data-act="addspec">Add</button></div>
    </details>
    <details><summary>Check the classes that were read</summary><div><button class="btn" data-act="toverify">Review extracted data</button></div></details>
  </div>`;
}function generateSmart(){
  const {div,major,minor}=S.sm, subs=new Map(S.A.subs.map(x=>[x.key,x])), picked=[];
  S.entries.forEach(e=>{const x=subs.get(norm(e.course||e.code)); if(!x) return;
    if(x.core){if(!S.A.divs.length||norm(e.division)===norm(div)) picked.push(Object.assign({},e,{category:'Core'}));}
    else if(x.specs.includes(major)) picked.push(Object.assign({},e,{category:'Major'}));
    else if(minor&&x.specs.includes(minor)) picked.push(Object.assign({},e,{category:'Minor'}));});
  const nm=id=>(S.A.all.find(c=>c.id===id)||{}).name;
  S.selParts={div:div||'',major:nm(major),minor:minor?nm(minor):''}; S.picked=picked; S.excl=new Set(); S.selLabel=[div,'Major: '+nm(major),minor&&'Minor: '+nm(minor)].filter(Boolean).join(' · ');
  S.how='Core subjects come from your division’s own column. Major and Minor subjects are every elective matched to those specialisations, shown with all their sections.';
  rebuild(); go('result');
}
function rebuild(){S.courses=buildCoursesAuto(S.picked).filter(c=>!(S.excl&&S.excl.has(c.key))); S.choice={}; S.suggest=suggestCombos(S.courses); S.sugIdx=0; applySug();}
function applySug(){const r=S.suggest,x=r&&r.list&&r.list[S.sugIdx]; if(x) r.multi.forEach((c,i)=>{S.choice[c.key]=x.picks[i];});}
function fixHints(){
  return S.courses.filter(c=>c.cat!=='Core').filter(c=>{const rest=S.courses.filter(x=>x!==c), r=suggestCombos(rest); return r.res.length&&r.res[0].conf===0;});
}
function comboState(){
  const r=S.suggest; if(!r||!r.multi.length||!r.list.length) return null;
  const n=r.list.length;
  return {n,free:r.list[0].conf===0,pos:S.sugIdx>=0?`(${pad2(S.sugIdx+1)} / ${pad2(n)}${r.exhaustive?'':'+'})`:'(Custom)'};
}function comboHints(){
  const c=comboState(); if(!c||c.free) return '';
  const hints=fixHints();
  return `<div class="notice bad">Every combination has a clash. Showing the ones with the fewest.${hints.length?` Removing any one of these fixes it: ${hints.map(x=>`<button class="btn small" data-act="drop" data-key="${esc(x.key)}">${esc(x.name)}</button>`).join(' ')}`:''}</div>`;
}function coursesHtml(){
  if(!S.courses.length) return '';
  const restore=S.excl&&S.excl.size?`<div style="margin-bottom:12px"><button class="lk" data-act="restore">Restore ${S.excl.size} removed</button></div>`:'';
  const rows=S.courses.slice().sort((a,b)=>['Core','Major','Minor'].indexOf(a.cat)-['Core','Major','Minor'].indexOf(b.cat)).map((c,ix)=>{const multi=c.options.length>1, i=multi?(S.choice[c.key]||0):0, o=c.options[i]||c.options[0];
    const when=o.valid.map(s=>s.day+' '+disp(s.s)+'–'+disp(s.e)).join(' · '), rooms=[...new Set(o.valid.map(s=>s.venue).filter(Boolean))].join(', ');
    const opts=c.options.map((x,j)=>({v:String(j),t:esc(optLabel(c,j))+' · '+esc(x.valid.map(s=>s.day+' '+disp(s.s)).join(', '))}));
    return `<div class="crs" id="crs-${ix}"><span class="ix">[${pad2(ix+1)}]</span>
    <div><div class="nm">${esc(c.name)} <span class="pill ${catClass(c.cat)}">${esc(c.cat||'Other')}</span></div><div class="muted">${esc(o.faculty||'')}${o.faculty&&rooms?' · ':''}${esc(rooms)}</div></div>
    <div>${multi?ddHtml(`data-choose-sel="${esc(c.key)}" aria-label="Section for ${esc(c.name)}"`,opts,String(i),'','sm'):`<div class="muted">${esc(when)}</div>`}${c.cat!=='Core'?`<div style="margin-top:8px"><button class="lk" data-act="drop" data-key="${esc(c.key)}">Remove ↴</button></div>`:''}</div></div>`;}).join('');
  return `<div class="courses"><span class="label"><i class="mk"></i>Your courses</span><div style="margin-top:18px">${restore}${rows}</div></div>`;
}function generate(){
  if(!hasCats()){if(S.smart) generateSmart(); else generatePicker(); return;}
  S.selLabel='';
  const eq=(a,b)=>norm(a)===norm(b), picked=[];
  S.entries.forEach(e=>{
    if(e.category==='Major'&&S.sel.major&&eq(e.specialisation,S.sel.major)) picked.push(e);
    else if(e.category==='Minor'&&S.sel.minor&&eq(e.specialisation,S.sel.minor)) picked.push(e);
    else if(e.category==='Core'&&S.sel.core&&eq(e.division,S.sel.core)) picked.push(e);
    else if(e.category&&!['Major','Minor','Core'].includes(e.category)&&S.sel.other[e.category]&&eq(e.specialisation||e.division,S.sel.other[e.category])) picked.push(e);
  });
  S.picked=picked; S.courses=buildCourses(picked,S.mode); S.choice={}; S.combos=null;
  go('result');
}

/* ---- result ---- */
function activeSessions(){
  const out=[];
  S.courses.forEach(c=>{const idx=c.options.length===1?0:S.choice[c.key]; if(idx==null||!c.options[idx]) return; c.options[idx].valid.forEach(s=>out.push(Object.assign({},s,{courseKey:c.key,opt:idx})));});
  return out;
}
const optLabel=(c,i)=>{const o=c.options[i]; const base=o.option?((/^[A-Za-z]$/.test(o.option)?'Section ':'Option ')+o.option):('Option '+(i+1)); return base+(o.division?' · '+o.division:'');};
function optionsHtml(){
  const multi=S.courses.filter(c=>c.options.length>1);
  if(!multi.length) return '';
  const rows=multi.map(c=>{
    const head=`<tr class="course-row"><td colspan="7">${esc(c.name)} ${c.code?'<span class="muted">('+esc(c.code)+')</span> ':''}<span class="pill ${catClass(c.cat)}">${esc(c.cat||'Other')}</span> <span class="muted" style="font-weight:400">— choose one option</span></td></tr>`;
    const body=c.options.map((o,i)=>{
      const sess=o.sessions.length?o.sessions:[{}];
      return sess.map((s,j)=>`<tr>${j===0?`<td rowspan="${sess.length}"><input type="radio" name="opt-${esc(c.key)}" data-choose="${esc(c.key)}" data-opt="${i}" ${S.choice[c.key]===i?'checked':''} aria-label="${esc(c.name)} ${optLabel(c,i)}"></td><td rowspan="${sess.length}">${optLabel(c,i)}</td>`:''}<td>${esc(s.day||'—')}</td><td>${s.start?disp(toMin(s.start))+'–'+disp(toMin(s.end)):'—'}</td><td>${esc(s.faculty||'')}</td><td>${esc(s.venue||s.room||'')}</td><td>${esc(s.batch?'Batch '+s.batch:'')}</td></tr>`).join('');
    }).join('');
    return head+body;
  }).join('');
  return `<div class="card"><h3 style="font-size:22px;margin-bottom:4px">Available options</h3>
    <p class="muted" style="margin-top:0">These courses run in more than one option. Nothing is chosen for you — pick one for each, or let the finder suggest combinations.</p>
    <div class="scroll"><table class="opt-table"><thead><tr><th></th><th>Option</th><th>Day</th><th>Time</th><th>Faculty</th><th>Room</th><th>Batch</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div style="margin-top:14px"><button class="btn" data-act="combos">Find combinations without clashes</button> <button class="btn" data-act="clearchoice">Clear my choices</button></div>
    <div id="combos">${combosHtml()}</div></div>`;
}
function combosHtml(){
  const r=S.combos; if(!r) return '';
  const free=r.res.filter(x=>x.conf===0).length;
  const head=`<p style="margin:12px 0 0"><b>${r.total}</b> possible combination${r.total===1?'':'s'}. ${r.exhaustive?`<b>${free}</b> ${free===1?'has':'have'} no clashes.`:`All of them were not checked; showing ${free?'clash-free ones found':'none without clashes'}.`}</p>`;
  if(!r.res.length) return head+'<div class="notice">No clash-free combination was found.</div>';
  const list=r.res.slice(0,30).map((x,n)=>`<div class="combo ${x.conf===0?'free':''}"><div class="row spread"><b>Combination ${n+1} — ${x.conf===0?'no clashes':'⚠ '+x.conf+' clash'+(x.conf===1?'':'es')}</b><button class="btn small" data-act="applycombo" data-i="${n}">Use this</button></div><ul>${r.multi.map((c,i)=>`<li>${esc(c.name)} → ${optLabel(c,x.picks[i])}${c.options[x.picks[i]].valid.length?' ('+c.options[x.picks[i]].valid.map(s=>s.day+' '+disp(s.s)+'–'+disp(s.e)).join(', ')+')':''}</li>`).join('')}</ul></div>`).join('');
  return head+(r.res[0].conf>0?'<div class="notice">Every combination has at least one clash. Showing the ones with the fewest.</div>':'')+list+(r.res.length>30?`<p class="muted">Showing 30 of ${r.res.length}.</p>`:'');
}
function vResult(){
  const view=S.view==='list'?'list':'schedule';
  const active=activeSessions(), conflicts=findConflicts(active), cs=S.smart?comboState():null, P=S.selParts;
  const unscheduled=S.picked.filter(e=>!toSession(e)).length;
  const sel=S.selLabel||[S.sel.major&&'Major: '+S.sel.major,S.sel.minor&&'Minor: '+S.sel.minor,S.sel.core&&'Core: '+S.sel.core].filter(Boolean).join(' · ')||'No selections';
  const conflictHtml=conflicts.length?`<div class="notice bad" role="alert">${conflicts.map(c=>`${esc(dispName(c.a))} and ${esc(dispName(c.b))} overlap on ${c.a.day} from ${disp(c.ov.s)} to ${disp(c.ov.e)}.`).join('<br>')}</div>`:'';
  const list=active.slice().sort((a,b)=>DAY_NAMES.indexOf(a.day)-DAY_NAMES.indexOf(b.day)||a.s-b.s);
  const listHtml=`<div class="scroll"><table><thead><tr><th>Course</th><th>Type</th><th>Day</th><th>Time</th><th>Faculty</th><th>Classroom</th></tr></thead><tbody>${list.map(s=>`<tr><td>${esc(dispName(s))}</td><td><span class="pill ${catClass(s.cat)}">${esc(s.cat||'Other')}</span></td><td>${s.day}</td><td>${disp(s.s)}–${disp(s.e)}</td><td>${esc(s.faculty||'')}</td><td>${esc(s.venue||s.room||'')}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">No classes chosen yet.</td></tr>'}</tbody></table></div>`;
  const nav=cs?`<div class="combo"><span class="combo-count" aria-live="polite">${cs.pos}</span>${cs.n>1?'<button class="btn nav" data-act="prevcombo">↰ Prev</button><button class="btn nav" data-act="nextcombo">Next ↳</button>':''}</div>`:'';
  const tabs=`<div class="tabs" role="tablist"><button role="tab" class="${view==='schedule'?'on':''}" data-act="view" data-v="schedule">Schedule</button><button role="tab" class="${view==='list'?'on':''}" data-act="view" data-v="list">List</button></div>`;
  return `<div class="res-head"><p class="title">${esc(P?[P.div,P.major,P.minor].filter(Boolean).join(' · '):sel)}</p><button class="lk" data-act="tosel">Change selections</button></div>
  ${!S.courses.length?'<div class="notice bad">No classes matched your selections. Go back and check them.</div>':''}
  ${unscheduled?`<div class="notice">${unscheduled} matching entries have no valid day or time and cannot be placed.</div>`:''}
  <div class="board"><div class="board-top">${tabs}${nav}</div>${S.smart?comboHints():''}${conflictHtml}${view==='schedule'?scheduleHtml(active,conflicts):listHtml}</div>
  ${S.smart?coursesHtml():optionsHtml()}`;
}function afterResult(){}

/* ---- events ---- */
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]'); if(!b) return;
  const a=b.dataset.act;
  if(a==='home'){if(location.pathname!=='/') history.pushState(null,'','/'); go('landing');}
  else if(a==='start') go('upload');
  else if(a==='how'){const el=document.getElementById('how'); if(el) el.scrollIntoView({behavior:'smooth'});}
  else if(a==='menu'){const open=!document.body.classList.contains('menu-open'); setMenu(open); const mb=document.querySelector('.menu-btn b'); if(mb) mb.textContent=open?'Close':'Menu';}
  else if(a==='nav'){const to=b.dataset.to; setMenu(false); const mb=document.querySelector('.menu-btn b'); if(mb) mb.textContent='Menu'; if(to==='how'){const go2=()=>{const el=document.getElementById('how'); if(el) el.scrollIntoView({behavior:'smooth'});}; if(S.step!=='landing'){go('landing'); setTimeout(go2,500);} else go2();} else go(to);}
  else if(a==='theme'){applyTheme(b.dataset.mode); document.querySelectorAll('#theme-tabs button').forEach(x=>x.classList.toggle('on',x.dataset.mode===b.dataset.mode));}
  else if(a==='galf'){S.galF=b.dataset.f; applyGalFilter();}
  else if(a==='addspec'){const inp=document.getElementById('custom-name'), nmv=(inp&&inp.value||'').trim(); if(!nmv) return; S.custom.push({id:'c'+(S.custom.length+1)+'-'+Date.now().toString(36),name:nmv}); refresh();}
  else if(a==='backhome'){history.pushState(null,'','/'); go('landing');}
  else if(a==='pick'){const f=document.getElementById('file'); if(f&&ev.target!==f) f.click();}
  else if(a==='usepaste'){const t=document.getElementById('paste').value; if(!t.trim()) return; S.fileInfo={name:'Pasted table',type:'Text',size:sizeStr(t.length)}; S.status={kind:'',text:'Reading your timetable…'}; refresh(); readPaste(t).then(finishExtraction).catch(e=>{S.status={kind:'err',text:e.message||'Could not read the pasted table.'}; refresh();});}
  else if(a==='toupload') go('upload');
  else if(a==='toverify') go('verify');
  else if(a==='tosel') go('select');
  else if(a==='generate') generate();
  else if(a==='reextract'){runExtract(); refresh();}
  else if(a==='delrow'){S.entries=S.entries.filter(e=>e.id!==+b.dataset.id); S.selRows.delete(+b.dataset.id); refreshTable();}
  else if(a==='addrow'){const e=Object.assign(blankEntry(),{id:S.nextId++}); S.entries.unshift(e); S.search=''; refreshTable(); const si=document.getElementById('search'); if(si) si.value='';}
  else if(a==='selshown'){(S.shown||[]).forEach(id=>S.selRows.add(id)); refreshTable();}
  else if(a==='selnone'){S.selRows.clear(); refreshTable();}
  else if(a==='bulk'){
    const f=document.getElementById('bulkf').value; let v=document.getElementById('bulkv').value.trim();
    if(f==='category') v=normCat(v);
    S.entries.forEach(e=>{if(S.selRows.has(e.id)) e[f]=v;}); refreshTable();
  }
  else if(a==='view'){S.view=b.dataset.v; refresh();}
  else if(a==='clearchoice'){S.choice={}; refresh();}
  else if(a==='nextcombo'){const n=S.suggest.list.length; S.sugIdx=(S.sugIdx+1)%n; applySug(); refresh();}
  else if(a==='prevcombo'){const n=S.suggest.list.length; S.sugIdx=S.sugIdx<=0?n-1:S.sugIdx-1; applySug(); refresh();}
  else if(a==='restore'){S.excl=new Set(); rebuild(); refresh();}
  else if(a==='drop'){S.excl.add(b.dataset.key); rebuild(); refresh();}
  else if(a==='combos'){S.combos=findCombos(S.courses); refresh();}
  else if(a==='applycombo'){const x=S.combos.res[+b.dataset.i]; S.combos.multi.forEach((c,i)=>{S.choice[c.key]=x.picks[i];}); refresh();}
});
function refreshTable(){const tb=document.getElementById('tbody'); if(tb) tb.innerHTML=rowsHtml(); const s=document.getElementById('vsummary'); if(s) s.innerHTML=summaryHtml();}
document.addEventListener('input',ev=>{
  if(ev.target.id==='search'){S.search=ev.target.value; const tb=document.getElementById('tbody'); if(tb) tb.innerHTML=rowsHtml();}
});
document.addEventListener('change',ev=>{
  const t=ev.target;
  if(t.id==='file'&&t.files[0]) return handleFile(t.files[0]);
  if(t.dataset.pickDiv!==undefined){S.pick.division=t.value; applyPickDefaults(); refresh(); return;}
  if(t.dataset.pickOn){const st=pickState(t.dataset.pickOn,t.dataset.key); st.on=t.checked; return;}
  if(t.dataset.pickType){pickState(t.dataset.pickType,t.dataset.key).type=t.value; return;}
  if(t.dataset.f){ // editable entry cell
    const e=S.entries.find(x=>x.id===+t.dataset.id); if(!e) return;
    e[t.dataset.f]=t.dataset.f==='category'?normCat(t.value):t.value.trim();
    const tr=t.closest('tr'); const [k,txt]=issueOf(e,hasCats()); tr.className=k==='bad'?'bad':''; tr.querySelector('.flag').textContent=txt;
    if(t.dataset.f==='category') t.value=e.category;
    document.getElementById('vsummary').innerHTML=summaryHtml(); return;
  }
  if(t.dataset.sel){const id=+t.dataset.sel; t.checked?S.selRows.add(id):S.selRows.delete(id); return;}
  if(t.dataset.cfg){
    const cfg=S.cfgs[S.activeSheet], src=S.sources.find(s=>s.name===S.activeSheet), k=t.dataset.cfg;
    if(k==='sheet'){S.activeSheet=t.value;}
    else if(k==='layout'){
      if(t.value==='blocks'){const b=detectBlocks(src.grid); if(b) Object.assign(cfg,b,{layout:'blocks'}); else {cfg.layout='blocks'; cfg.dayRows=[]; cfg.hdrRows=[];}}
      else if(t.value==='grid'){const g=detectGrid(src.grid); if(g) Object.assign(cfg,g,{layout:'grid'}); else {cfg.layout='grid'; cfg.dayCols=[]; cfg.timeCol=0; cfg.transposed=false;}}
      else {cfg.layout='table'; const d=detectTable(src.grid); if(d){cfg.headerRow=d.headerRow; cfg.mapping=d.mapping;}}
    }
    else if(k==='headerRow') cfg.headerRow=Math.max(0,(+t.value||1)-1);
    else if(k==='include') cfg.include=t.value==='1';
    else if(k==='map'){const f=t.dataset.field; if(t.value==='') delete cfg.mapping[f]; else cfg.mapping[f]=+t.value; return;}
    if(k==='headerRow'&&cfg.layout==='table'){const m={}; (src.grid[cfg.headerRow]||[]).forEach((c,i)=>{const f=matchHeader(c); if(f&&m[f]==null) m[f]=i;}); cfg.mapping=m;}
    document.getElementById('mapping').innerHTML=mappingHtml(); return;
  }
  if(t.dataset.opt&&!t.dataset.choose){
    if(t.dataset.opt==='fillDown') S.opts.fillDown=t.checked; else S.opts[t.dataset.opt]=t.value; return;
  }
  if(t.dataset.sm){S.sm[t.dataset.sm]=t.value; if(t.dataset.sm==='major'&&S.sm.minor===t.value) S.sm.minor=''; refresh(); return;}
  if(t.dataset.addspec){if(!t.value) return; const k=t.dataset.addspec, cur=new Set((S.A.subs.find(x=>x.key===k)||{}).specs||[]); cur.add(t.value); S.over.spec[k]=[...cur]; refresh(); return;}
  if(t.dataset.core){S.over.core[t.dataset.core]=t.value==='1'; refresh(); return;}
  if(t.dataset.spec){const [k,id]=t.dataset.spec.split('|'), cur=new Set((S.A.subs.find(x=>x.key===k)||{}).specs||[]); t.checked?cur.add(id):cur.delete(id); S.over.spec[k]=[...cur]; refresh(); return;}
  if(t.dataset.chooseSel){S.choice[t.dataset.chooseSel]=+t.value; S.sugIdx=-1; refresh(); return;}
  if(t.dataset.selKey){S.sel[t.dataset.selKey]=t.value; return;}
  if(t.dataset.selOther){S.sel.other[t.dataset.selOther]=t.value; return;}
  if(t.id==='s-mode'){S.mode=t.value; return;}
  if(t.dataset.choose!==undefined){S.choice[t.dataset.choose]=+t.dataset.opt; refresh(); return;}
});
/* drag and drop */
document.addEventListener('dragover',ev=>{const d=ev.target.closest&&ev.target.closest('#drop'); if(d){ev.preventDefault(); d.classList.add('over');}});
document.addEventListener('dragleave',ev=>{const d=ev.target.closest&&ev.target.closest('#drop'); if(d) d.classList.remove('over');});
document.addEventListener('drop',ev=>{const d=ev.target.closest&&ev.target.closest('#drop'); if(d){ev.preventDefault(); d.classList.remove('over'); if(ev.dataTransfer.files[0]) handleFile(ev.dataTransfer.files[0]);}});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&document.body.classList.contains('menu-open')){setMenu(false); const mb=document.querySelector('.menu-btn b'); if(mb) mb.textContent='Menu';}if((ev.key==='Enter'||ev.key===' ')&&ev.target.id==='drop'){ev.preventDefault(); const f=document.getElementById('file'); if(f) f.click();}});

if(!(location.pathname==='/'||location.pathname.endsWith('/index.html'))) S.step='nf';
initGlobalMotion();
render();
