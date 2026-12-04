'use strict';
// Parsing, analysis and timetable logic. No page or browser code in here.
export const ctx={smart:false};

const DAY_NAMES=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const norm=s=>String(s==null?'':s).trim().toLowerCase().replace(/\s+/g,' ');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- time + day parsing ---------- */
function normDay(s){
  const m=String(s==null?'':s).trim().match(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]{0,6}\.?$/i);
  return m?DAY_NAMES.find(d=>d.toLowerCase()===m[1].toLowerCase()):'';
}
function parseTimePart(s){
  let t=String(s==null?'':s).trim().toLowerCase().replace(/([ap])\.m\.?/g,'$1m').replace(/(\d)\.(\d)/g,'$1:$2');
  const m=t.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if(!m) return null;
  const h=+m[1], mi=m[2]?+m[2]:0;
  if(h>24||mi>59) return null;
  return {h,m:mi,ap:m[3]||''};
}
function hourToMin(p){
  let h=p.h;
  if(p.ap==='pm'&&h<12) h+=12;
  else if(p.ap==='am'&&h===12) h=0;
  else if(!p.ap&&h>=1&&h<8) h+=12; // college hours: bare 1-7 means afternoon
  return h*60+p.m;
}
function resolveRange(a,b){
  const s=hourToMin(a); let e=hourToMin(b);
  if(e<=s&&!b.ap){const e2=e+720; if(e2>s&&e2<1440) e=e2;}
  if(e<=s) return null;
  return {start:s,end:e};
}
function parseRange(str){
  const parts=String(str==null?'':str).trim().split(/\s*(?:-|–|—|\bto\b)\s*/i);
  if(parts.length!==2) return null;
  const a=parseTimePart(parts[0]), b=parseTimePart(parts[1]);
  if(!a||!b) return null;
  return resolveRange(a,b);
}
function parseCellTime(s){
  const r=parseRange(s);
  if(r) return {s:r.start,e:r.end};
  const t=String(s==null?'':s).trim();
  if(/[:.]|am|pm/i.test(t)){const p=parseTimePart(t); if(p) return {s:hourToMin(p),e:null};}
  return null;
}
const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function toMin(hhmm){
  const m=String(hhmm||'').match(/^(\d{1,2}):(\d{2})$/);
  return m?(+m[1])*60+(+m[2]):null;
}
function normCat(s){
  const t=norm(s);
  if(!t) return '';
  if(/major/.test(t)) return 'Major';
  if(/minor/.test(t)) return 'Minor';
  if(/\bcore\b|compulsory|mandatory|common|foundation/.test(t)) return 'Core';
  return String(s).trim();
}
const catClass=c=>['Major','Minor','Core'].includes(c)?c:'Other';

/* ---------- table / grid detection ---------- */
const FIELD_RULES=[
 ['code',/code|course id|subject id|course no|subject no/],
 ['start',/start|from|begin/],
 ['end',/\bend\b|finish|until|^to$/],
 ['room',/room|venue|hall|location/],
 ['faculty',/faculty|teacher|instructor|professor|lecturer|staff/],
 ['day',/^days?$|^day\b|weekday/],
 ['option',/option|choice|section|\bsec\b/],
 ['batch',/batch|group/],
 ['semester',/\bsem|term/],
 ['division',/division|\bdiv\b|\bclass\b/],
 ['category',/categor|type|kind|nature|track/],
 ['specialisation',/special|stream|major|minor|program|branch|department|discipline/],
 ['time',/time|slot|timing|period|hours?/],
 ['course',/course|subject|paper|title|module|name/]
];
const FIELDS=FIELD_RULES.map(r=>r[0]);
function matchHeader(h){
  const t=norm(h).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
  if(!t) return null;
  for(const [f,re] of FIELD_RULES) if(re.test(t)) return f;
  return null;
}
function detectTable(grid){
  let best=null;
  for(let r=0;r<Math.min(25,grid.length);r++){
    const mapping={};
    (grid[r]||[]).forEach((c,i)=>{const f=matchHeader(c); if(f&&mapping[f]==null) mapping[f]=i;});
    const n=Object.keys(mapping).length;
    if(mapping.course!=null&&(mapping.day!=null||mapping.time!=null||mapping.start!=null)&&n>=3){
      if(!best||n>best.n) best={headerRow:r,mapping,n};
    }
  }
  return best;
}
function transpose(g){
  const w=Math.max(0,...g.map(r=>r.length)); const out=[];
  for(let c=0;c<w;c++){out.push(g.map(r=>r[c]==null?'':r[c]));}
  return out;
}
function detectGrid(grid){
  const attempt=g=>{
    const width=Math.max(0,...g.map(x=>x.length));
    for(let r=0;r<Math.min(25,g.length);r++){
      const dayCols=[]; const seen={};
      (g[r]||[]).forEach((c,i)=>{const d=normDay(c); if(d&&!seen[d]){seen[d]=1; dayCols.push([i,d]);}});
      if(dayCols.length>=2){
        let best=-1,bc=0;
        for(let c=0;c<width;c++){let n=0; for(let k=r+1;k<g.length;k++) if(parseCellTime((g[k]||[])[c])) n++; if(n>bc){bc=n;best=c;}}
        if(bc>=2) return {headerRow:r,timeCol:best,dayCols};
      }
    }
    return null;
  };
  let a=attempt(grid); if(a) return Object.assign({transposed:false},a);
  a=attempt(transpose(grid)); if(a) return Object.assign({transposed:true},a);
  return null;
}

/* ---------- "day blocks" layout: one block per day, classes as columns ---------- */
function detectBlocks(grid){
  const dayRows=[], hdrRows=[];
  grid.forEach((row,r)=>{
    const c0=String(row[0]||'').trim();
    if(normDay(c0)){ if(row.slice(1).every(x=>!x||x===c0)) dayRows.push(r); }
    else if(/^time$/i.test(c0)&&row.slice(1).filter(Boolean).length>=2) hdrRows.push(r);
  });
  return dayRows.length>=2&&hdrRows.length>=1?{dayRows,hdrRows}:null;
}
function extractInlineTime(t){
  const m=t.match(/(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:to|[-–—])\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*$/i);
  if(!m) return null;
  const r=parseRange(m[1]+' to '+m[2]);
  return r?{range:r,rest:t.slice(0,m.index).trim()}:null;
}
function splitSection(text){
  const m=text.match(/^(.*\S)\s*[-–—]\s*([A-Z])$/);
  return m?{base:m[1].trim(),section:m[2]}:{base:text.trim(),section:''};
}
const TITLE_RE=/\b(?:Dr|Prof|Professor|Mr|Mrs|Ms)\b\.?/i;
const cleanFac=f=>f.replace(/\b(Dr|Prof|Mr|Mrs|Ms)\s*\.\s*/gi,'$1 ').replace(/\s*\+\s*/g,' + ').replace(/\s+/g,' ').replace(/^[\s,;:-]+|[\s,;:-]+$/g,'');
function extractBlocks(src,cfg){
  const g=src.grid, items=[], hdrs=[];
  cfg.hdrRows.forEach(h=>g[h].forEach((t,i)=>{if(i>0&&t) hdrs.push(t);}));
  const prefixed=hdrs.some(t=>/^(class|div|section|batch)\b/i.test(t));
  cfg.dayRows.forEach((dr,bi)=>{
    const end=bi+1<cfg.dayRows.length?cfg.dayRows[bi+1]:g.length;
    let h=cfg.hdrRows.find(x=>x>=dr&&x<end);
    if(h==null){const before=cfg.hdrRows.filter(x=>x<dr); h=before.length?before[before.length-1]:null;}
    if(h==null) return;
    const day=normDay(g[dr][0]), cols=[];
    g[h].forEach((t,i)=>{if(i>0&&t) cols.push([i,t]);});
    for(let r=Math.max(dr,h)+1;r<end;r++){
      if(cfg.hdrRows.includes(r)) continue;
      const row=g[r]||[], c0=String(row[0]||'').trim();
      if(/lunch|break|recess/i.test(c0)) continue;
      const label=c0?parseRange(c0):null;
      cols.forEach(([ci,head])=>{
        const t=String(row[ci]||'').trim();
        if(!t||/^(lunch|break)/i.test(t)) return;
        const tm=extractInlineTime(t), body=(tm?tm.rest:t).replace(/\s+/g,' ').trim(), m=body.match(TITLE_RE);
        const it={day,range:tm?tm.range:label,body,course:body,fac:''};
        if(m&&m.index>0){it.course=body.slice(0,m.index).trim(); it.fac=body.slice(m.index);}
        if(prefixed&&!/^(class|div|section|batch)\b/i.test(head)) it.room=head; else it.division=head.replace(/^(class|div(?:ision)?|section|batch)\s*[-–:]?\s*/i,'').trim();
        if(it.body) items.push(it);
      });
    }
  });
  const vocab=[...new Set(items.filter(i=>i.fac).map(i=>splitSection(i.course).base))].sort((a,b)=>b.length-a.length);
  const out=[], seen=new Set();
  items.forEach(it=>{
    if(!it.fac){
      const v=vocab.find(w=>it.body.toLowerCase().startsWith(w.toLowerCase())&&(it.body.length===w.length||/[\s-–—]/.test(it.body[w.length])));
      if(v){const rest=it.body.slice(v.length), m2=rest.match(/^\s*[-–—]\s*[A-Z](?=\s|$)/); it.course=v+(m2?m2[0]:''); it.fac=rest.slice(m2?m2[0].length:0).trim();}
    }
    const sp=splitSection(it.course); if(!sp.base) return;
    const e=Object.assign(blankEntry(),{course:sp.base,option:sp.section,division:it.division||'',room:it.room||'',faculty:cleanFac(it.fac),day:it.day,
      start:it.range?fmt(it.range.start):'',end:it.range?fmt(it.range.end):'',sheet:src.name});
    const k=[e.day,e.division,e.room,e.course,e.option,e.start,e.end].join('|');
    if(!seen.has(k)){seen.add(k); out.push(e);}
  });
  return out;
}
/* ---------- catalogue: specialisations, the field they belong to, and the words that identify their subjects ---------- */
// [id, name, field, keywords (| separated), optional weak keywords used only when nothing else matches]
const RAW = [
 ['mm','Marketing','Management','marketing|retail|brand|consumer|advertis|sales|market research|pricing'],
 ['hr','Human Resources','Management','hr\\b|human resource|talent|employee|emotional intelligence|personal growth|leadership|compensation|recruit|industrial relations|organi[sz]ation|workplace|labou?r'],
 ['en','Entrepreneurship','Management','entrepreneur|start up|startup|venture|lean|innovation|business model|family business'],
 ['ib','International Business','Management','international|global|export|import|trade|cross border|foreign|geopolit'],
 ['op','Operations and Supply Chain','Management','operations|supply chain|logistic|procurement|inventory|quality management|six sigma|project management'],
 ['hm','Hospitality and Tourism','Management','hospitality|tourism|hotel|travel|event management|culinary|food and beverage'],
 ['hc','Healthcare Management','Management','healthcare|health care|hospital|public health|pharma'],
 ['re','Real Estate','Management','real estate|property|construction management'],
 ['af','Accounting and Finance','Finance','financ|accounting|audit|tax|investment|merger|acquisition|valuation|portfolio|securit|derivative|treasury|budget'],
 ['bk','Banking and Insurance','Finance','banking|bank\\b|insurance|actuar|credit|loan'],
 ['ft','Fintech','Finance','fintech|blockchain|crypto|digital payment'],
 ['ba','Business Analytics','Analytics & Data','data|econometric|statistic|forecast|predictive|sql|big data|business intelligence|operations research|visuali[sz]ation','analytic'],
 ['ds','Data Science and AI','Analytics & Data','data science|machine learning|deep learning|neural|artificial intelligence|\\bai\\b|\\bml\\b|nlp|computer vision'],
 ['cs','Computer Science','Technology','computer|programming|algorithm|software|database|operating system|web development|java|python|network|compiler|cloud'],
 ['cy','Cybersecurity','Technology','cyber|security|cryptograph|forensic|ethical hacking'],
 ['is','Information Systems','Technology','information system|erp|enterprise system|it management|digital transformation'],
 ['ee','Electrical and Electronics','Technology','electrical|electronic|circuit|signal|power system|embedded|vlsi|control system'],
 ['me','Mechanical Engineering','Technology','mechanical|thermodynamic|fluid|machine design|manufacturing|robotics|automobile'],
 ['ce','Civil Engineering','Technology','civil|structural|geotechnical|surveying|hydraulic'],
 ['ss','Sustainability and Environment','Science','sustainab|environment|esg|climate|green|carbon|csr|renewable|conservation'],
 ['ph','Physics','Science','physics|quantum|optics|electromagnet|astro'],
 ['ch','Chemistry','Science','chemistry|chemical|organic|inorganic|polymer|spectroscopy'],
 ['bi','Biology and Biotechnology','Science','biology|biotech|genetic|microbio|biochem|molecular|botany|zoology|ecology|physiology'],
 ['ma','Mathematics','Science','mathematic|calculus|algebra|geometry|topology|number theory|discrete'],
 ['ag','Agriculture','Science','agri|crop|soil|horticulture|farming'],
 ['ec','Economics','Arts & Society','econom(?!etric)|microeconomic|macroeconomic|public finance'],
 ['ps','Psychology','Arts & Society','psycholog|cognitive|behaviou?r|counsel|mental|neuro'],
 ['so','Sociology and Anthropology','Arts & Society','sociolog|anthropolog|gender|social work|culture'],
 ['pp','Political Science and Policy','Arts & Society','politic|policy|public administration|diplomacy|civics'],
 ['lw','Law','Arts & Society','law\\b|legal|jurisprudence|constitution|criminal|contract|intellectual property|tort'],
 ['hi','History and Philosophy','Arts & Society','histor|philosoph|archaeolog|classical'],
 ['el','English and Literature','Arts & Society','literature|english|poetry|fiction|linguistic|creative writing'],
 ['ed','Education','Arts & Society','education|pedagog|teaching|curriculum'],
 ['jm','Journalism and Media','Design & Media','journalism|media|broadcast|news|mass communication|public relations|communication'],
 ['fm','Film and Animation','Design & Media','film|cinema|animation|video|photography|screenwriting'],
 ['dg','Design','Design & Media','design|fashion|textile|graphic|typography|architecture|interior'],
];
const CATALOG = RAW.map(([id, name, field, kw, weak]) => ({ id, name, field, alts: kw.split('|'), altRes: kw.split('|').map((a) => new RegExp('\\b' + a, 'i')), weak: weak ? new RegExp('\\b' + weak, 'i') : null }));
const FIELD_ORDER = ['Management', 'Finance', 'Analytics & Data', 'Technology', 'Science', 'Arts & Society', 'Design & Media'];
const STOP = new Set('and the of for with in to a an on at introduction fundamentals principles advanced applied basic studies study management concepts theory practice topics'.split(' '));
const normText = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// the specialisation(s) whose keywords match the subject name best; ties keep every best match
function matchSpecs(n) {
  const t = normText(n);
  const scored = CATALOG.map((c) => ({ id: c.id, s: c.altRes.filter((r) => r.test(t)).length })).filter((x) => x.s > 0);
  if (scored.length) { const top = Math.max(...scored.map((x) => x.s)); return scored.filter((x) => x.s === top).map((x) => x.id); }
  return CATALOG.filter((c) => c.weak && c.weak.test(t)).map((c) => c.id);
}
const titleCase = (w) => w.charAt(0).toUpperCase() + w.slice(1);
function analyze(E, over, custom) {
  over = over || {}; custom = custom || []; const subs = new Map();
  const divs = [...new Set(E.map((e) => e.division).filter(Boolean))];
  E.forEach((e) => { const n = e.course || e.code; if (!n) return; const k = norm(n);
    if (!subs.has(k)) subs.set(k, { key: k, name: n, cols: new Set(), secs: new Set() });
    const x = subs.get(k); if (e.division) x.cols.add(norm(e.division)); if (e.option) x.secs.add(e.option); });
  const nd = divs.length, list = [...subs.values()];
  list.forEach((x) => { const oc = over.core && over.core[x.key];
    x.core = oc != null ? oc : (!x.secs.size && nd >= 2 && x.cols.size >= Math.max(2, Math.ceil(nd * 0.6)));
    x.specs = x.core ? [] : ((over.spec && over.spec[x.key]) || matchSpecs(x.name)); });
  // subjects the catalogue cannot place are grouped by a word they share (two or more subjects)
  const auto = new Map(), loose = list.filter((x) => !x.core && !x.specs.length && !(over.spec && over.spec[x.key]));
  const freq = new Map();
  loose.forEach((x) => new Set(normText(x.name).split(' ').filter((w) => w.length >= 5 && !STOP.has(w))).forEach((w) => freq.set(w, (freq.get(w) || 0) + 1)));
  loose.forEach((x) => { const best = [...new Set(normText(x.name).split(' '))].filter((w) => freq.get(w) >= 2).sort((a, b) => freq.get(b) - freq.get(a) || b.length - a.length)[0];
    if (best) { x.specs = ['auto:' + best]; auto.set('auto:' + best, { id: 'auto:' + best, name: titleCase(best), field: 'Other' }); } });
  const all = CATALOG.map((c) => ({ id: c.id, name: c.name, field: c.field })).concat([...auto.values()], custom.map((c) => ({ id: c.id, name: c.name, field: 'Custom' })));
  const specs = all.map((c) => Object.assign({}, c, { subjects: list.filter((x) => !x.core && x.specs.includes(c.id)) })).filter((c) => c.subjects.length);
  const coreDivs = divs.filter((d) => list.some((x) => x.core && x.cols.has(norm(d))));
  return { divs: coreDivs.length ? coreDivs : divs, subs: list, specs, all };
}
function buildCoursesAuto(list){
  const map=new Map();
  list.forEach(e=>{const k=e.category+'|'+norm(e.course);
    if(!map.has(k)) map.set(k,{key:k,name:e.course,code:'',cat:e.category,options:new Map()});
    const c=map.get(k), ok=norm(e.option)||norm(e.division)||'-';
    if(!c.options.has(ok)) c.options.set(ok,{option:e.option,division:e.category==='Core'?e.division:'',faculty:e.faculty,sessions:[]});
    const o=c.options.get(ok); if(!o.faculty) o.faculty=e.faculty;
    if(!o.sessions.some(s=>s.day===e.day&&s.start===e.start&&s.end===e.end)) o.sessions.push(e);});
  return [...map.values()].map(c=>Object.assign({},c,{options:[...c.options.values()].sort((a,b)=>String(a.option).localeCompare(b.option)).map(o=>Object.assign({},o,{valid:o.sessions.map(toSession).filter(Boolean)}))}));
}
function suggestCombos(courses){
  const r=findCombos(courses), fixed=courses.filter(c=>c.options.length===1).flatMap(c=>c.options[0].valid);
  const base=findConflicts(fixed).length; r.res.forEach(x=>{x.conf+=base; x.days=new Set(fixed.concat(r.multi.flatMap((c,i)=>c.options[x.picks[i]].valid)).map(s=>s.day)).size;});
  r.res.sort((a,b)=>a.conf-b.conf||a.days-b.days);
  r.list=r.res.filter(x=>x.conf===0); if(!r.list.length) r.list=r.res.slice(0,60); return r;
}
const disp=m=>(Math.floor(m/60)%12||12)+':'+String(m%60).padStart(2,'0');
const dispName=s=>s.name+(s.section?' - '+s.section:'')+(s.cls&&!ctx.smart?' ('+s.cls+')':'');
function autoConfig(src){
  const bl=detectBlocks(src.grid);
  if(bl) return Object.assign({layout:'blocks',include:true,headerRow:0,mapping:{}},bl);
  const t=detectTable(src.grid);
  if(t) return {layout:'table',headerRow:t.headerRow,mapping:t.mapping,include:true};
  const g=detectGrid(src.grid);
  if(g) return Object.assign({layout:'grid',include:true,mapping:{}},g);
  return {layout:'table',headerRow:0,mapping:{},include:src.grid.length>0,unrecognised:true};
}

/* ---------- extraction into normalized entries ---------- */
function blankEntry(){return {course:'',code:'',category:'',specialisation:'',division:'',day:'',start:'',end:'',faculty:'',room:'',batch:'',semester:'',option:'',sheet:''};}

function extractTable(src,cfg,opts){
  const g=src.grid, m=cfg.mapping||{}, out=[], last={};
  const FILL=['day','category','specialisation','division','semester'];
  const courseHdr=m.course!=null?norm((g[cfg.headerRow]||[])[m.course]):'';
  for(let r=cfg.headerRow+1;r<g.length;r++){
    const row=g[r]||[]; const v={};
    FIELDS.forEach(f=>{v[f]=m[f]!=null?String(row[m[f]]==null?'':row[m[f]]).trim():'';});
    if(!v.course&&!v.code&&!v.day&&!v.time&&!v.start) continue;
    if(courseHdr&&norm(v.course)===courseHdr) continue; // repeated header (page break)
    if(opts.fillDown&&(v.course||v.code)){
      FILL.forEach(f=>{ if(m[f]==null) return; if(v[f]==='') {if(last[f]) v[f]=last[f];} else last[f]=v[f]; });
    } else {FILL.forEach(f=>{if(v[f]) last[f]=v[f];});}
    if(!v.course&&!v.code) continue;
    let start='',end='';
    if(v.start&&v.end){
      const a=parseTimePart(v.start), b=parseTimePart(v.end);
      if(a&&b){const r2=resolveRange(a,b); if(r2){start=fmt(r2.start);end=fmt(r2.end);}}
    } else if(v.time){
      const r2=parseRange(v.time); if(r2){start=fmt(r2.start);end=fmt(r2.end);}
    }
    let days=v.day?v.day.split(/\s*(?:,|\/|&|\band\b)\s*/i).map(normDay).filter(Boolean):[];
    if(!days.length) days=[''];
    days.forEach(d=>{
      const e=blankEntry();
      Object.assign(e,{course:v.course,code:v.code,category:normCat(v.category),specialisation:v.specialisation,division:v.division,
        day:d,start,end,faculty:v.faculty,room:v.room,batch:v.batch,semester:v.semester,option:v.option,sheet:src.name});
      out.push(e);
    });
  }
  return out;
}

function parseCell(text){
  const t=String(text||'').trim();
  const res={course:'',code:'',category:'',division:'',batch:'',faculty:'',room:''};
  let m;
  if((m=t.match(/\b([A-Z]{2,5}[- ]?\d{3,4}[A-Z]?)\b/))) res.code=m[1];
  if((m=t.match(/\b(major|minor|core)\b/i))) res.category=normCat(m[1]);
  if((m=t.match(/\b(?:div(?:ision)?|sec(?:tion)?)\.?\s*[:\-]?\s*([A-Z0-9]{1,3})\b/i))) res.division=m[1].toUpperCase();
  if((m=t.match(/\bbatch\.?\s*[:\-]?\s*([A-Z0-9]{1,3})\b/i))) res.batch=m[1].toUpperCase();
  let parts=t.split(/\n+/).flatMap(l=>l.split(/\s+[-|\/]\s+|\s*\|\s*/)).map(x=>x.trim()).filter(Boolean);
  const clean=s=>s.replace(res.code||'\u0000','').replace(/\(?\b(major|minor|core)\b\)?/ig,'').replace(/\b(?:div(?:ision)?|sec(?:tion)?|batch)\.?\s*[:\-]?\s*[A-Z0-9]{1,3}\b/ig,'').replace(/[()\[\]]/g,' ').replace(/\s+/g,' ').trim();
  res.course=clean(parts[0]||'')||res.code;
  for(const p of parts.slice(1)){
    if(/^(?:room|rm|lab|hall|class(?:room)?)\b/i.test(p)||/^[A-Z]{0,3}-?\d{2,4}[A-Z]?$/.test(p)){ if(!res.room) res.room=p; }
    else if(/^(dr|prof|mr|mrs|ms)\b/i.test(p)){ if(!res.faculty) res.faculty=p; }
    else if(!res.faculty&&!/^(?:div|sec|batch|major|minor|core)/i.test(p)) res.faculty=p;
  }
  return res;
}
const BREAK_RE=/^(break|lunch|recess|tea|interval|free|-+|—|–|x)$/i;
function extractGrid(src,cfg,opts){
  const g=cfg.transposed?transpose(src.grid):src.grid;
  const rows=[];
  for(let r=cfg.headerRow+1;r<g.length;r++){
    const t=parseCellTime((g[r]||[])[cfg.timeCol]);
    if(t) rows.push({r,s:t.s,e:t.e});
  }
  rows.forEach((x,i)=>{ if(x.e==null){const nx=rows[i+1]; x.e=nx&&nx.s>x.s?nx.s:x.s+60;} });
  const out=[];
  for(const [col,day] of cfg.dayCols){
    let i=0;
    while(i<rows.length){
      const text=String((g[rows[i].r]||[])[col]||'').trim();
      if(!text||BREAK_RE.test(text)){i++;continue;}
      let j=i;
      while(j+1<rows.length&&String((g[rows[j+1].r]||[])[col]||'').trim()===text&&rows[j+1].s<=rows[j].e) j++;
      const p=parseCell(text), e=blankEntry();
      Object.assign(e,{course:p.course,code:p.code,category:p.category,division:p.division,batch:p.batch,faculty:p.faculty,room:p.room,
        day,start:fmt(rows[i].s),end:fmt(rows[j].e),sheet:src.name});
      out.push(e);
      i=j+1;
    }
  }
  return out;
}
function extractAll(sources,cfgs,opts){
  const all=[];
  sources.forEach(src=>{
    const cfg=cfgs[src.name]; if(!cfg||!cfg.include) return;
    const list=cfg.layout==='blocks'?extractBlocks(src,cfg):cfg.layout==='grid'?extractGrid(src,cfg,opts):extractTable(src,cfg,opts);
    list.forEach(e=>{ if(opts.sheetAs&&opts.sheetAs!=='none'&&!e[opts.sheetAs]) e[opts.sheetAs]=src.name; all.push(e); });
  });
  return all;
}

/* ---------- geometry -> grid (PDF text and OCR words) ---------- */
function itemsToGrid(items,gapMul){
  if(!items.length) return [];
  const hs=items.map(i=>i.h).sort((a,b)=>a-b); const mh=hs[Math.floor(hs.length/2)]||10;
  items=items.slice().sort((a,b)=>a.y-b.y||a.x0-b.x0);
  const lines=[];
  for(const it of items){
    const L=lines[lines.length-1];
    if(L&&Math.abs(it.y-L.y)<=mh*0.6){L.items.push(it); L.y=(L.y*(L.items.length-1)+it.y)/L.items.length;}
    else lines.push({y:it.y,items:[it]});
  }
  lines.forEach(L=>{
    L.items.sort((a,b)=>a.x0-b.x0); L.cells=[];
    for(const it of L.items){
      const c=L.cells[L.cells.length-1];
      if(c&&it.x0-c.x1<mh*gapMul){c.t+=' '+it.t; c.x1=Math.max(c.x1,it.x1);}
      else L.cells.push({t:it.t,x0:it.x0,x1:it.x1});
    }
  });
  const all=lines.flatMap(L=>L.cells);
  const minX=Math.min(...all.map(c=>c.x0)), maxX=Math.max(...all.map(c=>c.x1)), pageW=maxX-minX||1;
  const iv=all.filter(c=>c.x1-c.x0<pageW*0.5).map(c=>[c.x0,c.x1]).sort((a,b)=>a[0]-b[0]);
  const cols=[];
  for(const [a,b] of iv){const c=cols[cols.length-1]; if(c&&a<=c[1]+mh*0.5) c[1]=Math.max(c[1],b); else cols.push([a,b]);}
  const colOf=c=>{const x=(c.x0+c.x1)/2; let best=0,bd=Infinity; cols.forEach((k,i)=>{const d=x<k[0]?k[0]-x:x>k[1]?x-k[1]:0; if(d<bd){bd=d;best=i;}}); return best;};
  return lines.map(L=>{const row=new Array(cols.length).fill(''); L.cells.forEach(c=>{const i=colOf(c); row[i]=row[i]?row[i]+' '+c.t:c.t;}); return row;});
}

/* ---------- courses, options, conflicts, combinations ---------- */
function toSession(e){
  const s=toMin(e.start), en=toMin(e.end);
  if(!e.day||s==null||en==null||en<=s) return null;
  return {day:e.day,s,e:en,name:e.course||e.code,cat:e.category,faculty:e.faculty,room:e.room,venue:e.room||(e.division?'Class '+e.division:''),batch:e.batch,code:e.code,section:e.option,cls:e.division};
}
function buildCourses(entries,mode){
  const map=new Map();
  for(const e of entries){
    const k=e.category+'|'+(norm(e.code)||norm(e.course));
    if(!map.has(k)) map.set(k,{key:k,name:e.course||e.code,code:e.code,cat:e.category,options:new Map()});
    const c=map.get(k);
    const ok=mode==='rows'?'r'+e.id:[e.option,e.division,e.batch,e.faculty].map(norm).join('|');
    if(!c.options.has(ok)) c.options.set(ok,{sessions:[],faculty:e.faculty,batch:e.batch,division:e.division,option:e.option});
    const o=c.options.get(ok);
    if(!o.sessions.some(s=>s.day===e.day&&s.start===e.start&&s.end===e.end)) o.sessions.push(e);
  }
  return [...map.values()].map(c=>({key:c.key,name:c.name,code:c.code,cat:c.cat,
    options:[...c.options.values()].map(o=>Object.assign({},o,{valid:o.sessions.map(toSession).filter(Boolean)}))}));
}
function overlap(a,b){
  if(a.day!==b.day) return null;
  const s=Math.max(a.s,b.s), e=Math.min(a.e,b.e);
  return s<e?{s,e}:null;
}
function findConflicts(sessions){
  const out=[];
  for(let i=0;i<sessions.length;i++) for(let j=i+1;j<sessions.length;j++){
    const ov=overlap(sessions[i],sessions[j]); if(ov) out.push({a:sessions[i],b:sessions[j],ov});
  }
  return out;
}
function findCombos(courses){
  const fixed=courses.filter(c=>c.options.length===1).flatMap(c=>c.options[0].valid);
  const multi=courses.filter(c=>c.options.length>1);
  const total=multi.reduce((p,c)=>p*c.options.length,1);
  const cnt=(A,B)=>{let n=0; for(const a of A) for(const b of B) if(overlap(a,b)) n++; return n;};
  const res=[], picks=[], stack=[fixed], exhaustive=total<=20000; let nodes=0, capped=false;
  (function rec(i,conf){
    if(++nodes>400000){capped=true;return;}
    if(!exhaustive&&(conf>0||res.length>=200)) return;
    if(i===multi.length){res.push({picks:picks.slice(),conf});return;}
    for(let k=0;k<multi[i].options.length;k++){
      const cur=multi[i].options[k].valid; let add=0;
      for(const arr of stack) add+=cnt(cur,arr);
      picks[i]=k; stack.push(cur); rec(i+1,conf+add); stack.pop();
    }
  })(0,0);
  res.sort((a,b)=>a.conf-b.conf);
  return {total,res,multi,exhaustive:exhaustive&&!capped};
}

export {DAY_NAMES,norm,esc,normDay,parseTimePart,hourToMin,resolveRange,parseRange,parseCellTime,fmt,toMin,normCat,catClass,FIELD_RULES,FIELDS,matchHeader,detectTable,transpose,detectGrid,detectBlocks,extractInlineTime,splitSection,TITLE_RE,cleanFac,extractBlocks,RAW,CATALOG,FIELD_ORDER,STOP,normText,matchSpecs,titleCase,analyze,buildCoursesAuto,suggestCombos,disp,dispName,autoConfig,blankEntry,extractTable,parseCell,BREAK_RE,extractGrid,extractAll,itemsToGrid,toSession,buildCourses,overlap,findConflicts,findCombos};
