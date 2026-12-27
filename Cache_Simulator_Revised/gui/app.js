"use strict";

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = n => Number(n || 0).toLocaleString("en-US");
const pct = n => (100 * Number(n || 0)).toFixed(2) + "%";
const colors = ["#50e4e1","#a595ff","#ffbd70","#7be8a7","#ff8099","#74abff"];
const icons = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  sliders:'<path d="M4 6h9m4 0h3M4 12h3m4 0h9M4 18h11m4 0h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  compare:'<path d="M4 19V9m5 10V5m6 14v-7m5 7V3M2 21h20"/>',
  trace:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  play:'<path d="m8 5 11 7-11 7V5Z"/>',
  spark:'<path d="m12 2 2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3L12 2Z"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 3-3 5m0 3h.01"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  miss:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  chip:'<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  pin:'<path d="m9 3 9 9-3 1-3 4-2-2-6 6 5-7-2-2 4-4-2-5Z"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/>',
  bulb:'<path d="M8 15c-4-4-3-11 4-12 7 1 8 8 4 12l-1 2H9l-1-2Zm2 5h4"/>',
  arrow:'<path d="M3 12h17m-6-6 6 6-6 6"/>',
  pause:'<path d="M8 5v14m8-14v14"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.info}</svg>`;
const views = [
  ["overview","Overview","grid"],["simulator","Simulator","sliders"],
  ["compare","Compare lab","compare"],["trends","Trend explorer","trace"],
  ["trace","Trace explorer","layers"],["results","Results archive","chip"]
];
const initialConfig = {capacity:16384,block_size:32,organization:"set_associative",ways:4,policy:"LRU",seed:7};
const presets = [
  ["Balanced · 4-way",initialConfig],
  ["Tiny direct-mapped",{...initialConfig,capacity:4096,organization:"direct_mapped",ways:1}],
  ["Wide blocks",{...initialConfig,capacity:65536,block_size:128,ways:8}],
  ["Fully associative",{...initialConfig,organization:"fully_associative"}],
  ["Random replacement",{...initialConfig,policy:"Random"}]
];
let stored = {};
try { stored = JSON.parse(localStorage.getItem("cachelab-state") || "{}"); } catch (_) {}
const state = {
  view: "overview", catalog:[], results:[], trace:"matrix_ijk_n3200.trace",
  config:{...initialConfig,...(stored.config || {})}, run:null, busy:false,
  mode:"cumulative", pins:Array.isArray(stored.pins) ? stored.pins.slice(0,6) : [],
  compare:[], sweep:null, sweepFactor:"capacity", sweepMetric:"hit_rate", step:0, playing:false,
  archiveFactor:"capacity", archiveTrace:"all", archivePage:0, archiveSort:"trace_file"
};
function persist(){ try{localStorage.setItem("cachelab-state",JSON.stringify({config:state.config,pins:state.pins}));}catch(_){} }
function toast(msg){ const el=$("#toast"); el.textContent=msg; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),3200); }
async function api(path, body){
  const r=await fetch(path,body === undefined ? {} : {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await r.json(); if(!r.ok) throw Error(data.error || "Request failed"); return data;
}
function traceLabel(name){
  const item=state.catalog.find(x=>x.trace_file===name);
  if(!item) return name;
  const labels={ijk:"Matrix · ijk",ikj:"Matrix · ikj",array:"Array traversal",linked_list:"Linked list",linear:"Linear search",binary:"Binary search"};
  return (labels[item.variant] || item.variant) + (item.family==="custom" ? "" : " · "+fmt(item.input_size));
}
function traceOptions(selected){
  const groups={matrix:"Matrix multiplication",traversal:"Data structures",search:"Search",custom:"Imported"};
  return Object.entries(groups).map(([family,label])=>{
    const items=state.catalog.filter(x=>x.family===family);
    return items.length ? `<optgroup label="${label}">${items.map(x=>`<option value="${esc(x.trace_file)}" ${x.trace_file===selected?"selected":""}>${esc(traceLabel(x.trace_file))}</option>`).join("")}</optgroup>` : "";
  }).join("");
}
function nav(){
  $("#navigation").innerHTML=`<div class="nav-group">${views.map(([id,label,ic])=>`<button class="nav-link ${state.view===id?"active":""}" data-view="${id}" aria-label="${label}" title="${label}" ${state.view===id?'aria-current="page"':""}>${icon(ic)}<span>${label}</span></button>`).join("")}</div>`;
  $("#crumb").textContent=views.find(v=>v[0]===state.view)[1];
}
function go(view){
  if(!views.some(v=>v[0]===view)) return;
  stopPlay(); state.view=view; location.hash=view; $("#sidebar").classList.remove("open"); render(); window.scrollTo(0,0);
  if(view==="trace"){
    const old=state.run?.config, c=state.config;
    const changed=!old||state.run.trace!==state.trace||["capacity","block_size","organization","policy","seed"].some(k=>old[k]!==c[k])||
      (c.organization==="set_associative"&&old.ways!==c.ways);
    if(changed)runCurrent(true);
  }
}
function art(){
  const point=(x,y,z)=>[150+(x-y)*10,37+(x+y)*4.6-z*13];
  const pts=p=>p.map(a=>a.join(",")).join(" ");
  const layers=[0,1,2,3,4];
  let shapes="";
  for(const z of layers){
    const a=point(0,0,z),b=point(10,0,z),c=point(10,10,z),d=point(0,10,z);
    const low=p=>[p[0],p[1]+5];
    shapes+=`<polygon points="${pts([d,c,low(c),low(d)])}" fill="#163549" stroke="#43839b" stroke-width=".8"/><polygon points="${pts([b,c,low(c),low(b)])}" fill="#17344b" stroke="#43839b" stroke-width=".8"/><polygon points="${pts([a,b,c,d])}" fill="url(#plane)" stroke="#57deda" stroke-width="1.1"/>`;
    for(let i=1;i<10;i++){
      shapes+=`<polyline points="${pts([point(i,0,z),point(i,10,z)])}" stroke="#5ba7b8" stroke-opacity=".48" stroke-width=".7" fill="none"/><polyline points="${pts([point(0,i,z),point(10,i,z)])}" stroke="#5ba7b8" stroke-opacity=".48" stroke-width=".7" fill="none"/>`;
    }
    for(let x=0;x<10;x++) for(let y=0;y<10;y++) if((x*7+y*11+z*3)%13<3){
      shapes+=`<polygon points="${pts([point(x+.1,y+.1,z),point(x+.9,y+.1,z),point(x+.9,y+.9,z),point(x+.1,y+.9,z)])}" fill="${z===4?"#6ff9e6":"#5abacb"}" opacity="${z===4?.82:.5}"/>`;
    }
  }
  return `<svg viewBox="0 -10 300 190" aria-hidden="true"><defs><linearGradient id="plane" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#27445c"/><stop offset="1" stop-color="#112839"/></linearGradient></defs><g opacity=".48" stroke="#58d7df" stroke-width=".7" fill="none"><path d="M27 103h27l16 9M227 41h23l20-12M228 141h26l14-8"/><circle cx="26" cy="103" r="2"/><circle cx="270" cy="29" r="2"/><circle cx="268" cy="133" r="2"/></g>${shapes}</svg>`;
}
function btn(label, action, ic, cls=""){
  return `<button type="button" class="btn ${cls}" data-action="${action}">${ic?icon(ic):""}${label}</button>`;
}
function head(kicker,title,desc){
  return `<div class="page-head"><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${desc}</p></div>`;
}
function panelHead(title,sub,extra=""){
  return `<div class="panel-head"><div><h2>${title}</h2><p>${sub}</p></div>${extra}</div>`;
}
function insight(text){return `<div class="insight">${icon("bulb")}<span>${text}</span></div>`;}
function configPanel(){
  const c=state.config;
  const opt=(v,label,current)=>`<option value="${esc(v)}" ${String(v)===String(current)?"selected":""}>${esc(label)}</option>`;
  const list=(id,values)=>`<datalist id="${id}">${values.map(n=>`<option value="${n}"></option>`).join("")}</datalist>`;
  return `<section class="panel config-panel">${panelHead("Control deck","Configure the next simulation",'<span class="tag">LIVE</span>')}
    <form id="configForm">
      <div class="field"><label for="traceSelect">Workload trace</label><select id="traceSelect" name="trace">${traceOptions(state.trace)}</select></div>
      <div class="field"><label for="presetSelect">Quick preset</label><select id="presetSelect"><option value="">Custom configuration</option>${presets.map((p,i)=>opt(i,p[0],"")).join("")}</select></div>
      <div class="config-divider"></div>
      <div class="field-grid">
        <div class="field"><label for="capacity">Capacity · B</label><input id="capacity" name="capacity" type="number" min="16" max="1048576" list="capacities" value="${esc(c.capacity)}" required>${list("capacities",[1024,4096,16384,65536,262144,1048576])}</div>
        <div class="field"><label for="block">Block · B</label><input id="block" name="block_size" type="number" min="1" max="4096" list="blocks" value="${esc(c.block_size)}" required>${list("blocks",[16,32,64,128,256])}</div>
      </div>
      <div class="field"><label for="org">Cache organization</label><select id="org" name="organization">${[["direct_mapped","Direct mapped"],["set_associative","Set associative"],["fully_associative","Fully associative"]].map(([v,l])=>opt(v,l,c.organization)).join("")}</select></div>
      <div class="field-grid">
        <div class="field"><label for="ways">Ways</label><input id="ways" name="ways" type="number" min="1" max="16384" list="wayOptions" value="${esc(c.ways)}" required ${c.organization!=="set_associative"?"disabled":""}>${list("wayOptions",[1,2,4,8,16])}</div>
        <div class="field"><label for="policy">Replacement</label><select id="policy" name="policy">${["LRU","FIFO","Random"].map(v=>opt(v,v,c.policy)).join("")}</select></div>
      </div>
      <div class="field"><label for="seed">Random seed</label><input id="seed" name="seed" type="number" min="0" max="2147483647" value="${esc(c.seed)}" required><small>Seed makes random replacement reproducible.</small></div>
      <div class="config-summary" id="configSummary">${esc(configSummary(c))}</div>
      <button class="btn primary full" type="submit" ${state.busy?"disabled":""}>${icon("play")}${state.busy?"Simulating…":"Run simulation"}</button>
    </form>
    <div class="action-row">${btn("Import trace","import","upload","small")}${btn("Pin setup","pin","pin","small")}</div>
  </section>`;
}
function configSummary(c){
  const lines=c.capacity/c.block_size;
  const ways=c.organization==="direct_mapped"?1:c.organization==="fully_associative"?lines:c.ways;
  if(!Number.isInteger(lines)||lines<1||!Number.isInteger(ways)||ways<1||lines%ways!==0||lines>65536||ways>16384&&c.organization==="set_associative")
    return "Capacity must contain a whole number of blocks and ways, up to 65,536 lines.";
  return fmt(lines)+" lines · "+fmt(lines/ways)+" sets";
}
function updateConfigSummary(){
  const el=$("#configSummary");if(el)el.textContent=configSummary(configFromForm());
}
function metrics(){
  const r=state.run;
  const data=[
    ["Hit rate",r?pct(r.hit_rate):"—","target",colors[0],"Cache efficiency"],
    ["Miss rate",r?pct(r.miss_rate):"—","miss",colors[2],"Memory fetches"],
    ["Accesses",r?fmt(r.total_accesses):"—","trace",colors[1],"Total references"],
    ["Cache lines",r?fmt(r.lines):"—","chip",colors[3],r?fmt(r.sets)+" sets":"Set count"]
  ];
  return `<div class="metric-grid">${data.map(([l,v,ic,col,sub])=>`<div class="metric" style="--accent:${col}"><div class="metric-top"><span>${l}</span><span class="metric-icon">${icon(ic)}</span></div><div class="metric-value">${v}</div><small>${sub}</small></div>`).join("")}</div>`;
}
function timelineChart(r){
  if(!r) return '<div class="empty">Run a simulation to see its access timeline.</div>';
  const values=r.timeline || [];
  const W=620,H=230,L=43,R=12,T=15,B=30, w=W-L-R,h=H-T-B;
  let hits=0,total=0;
  const data=values.map(b=>{hits+=b.hits;total+=b.accesses;return state.mode==="cumulative" ? hits/total : b.hits/b.accesses;});
  const x=i=>L+(data.length<=1?0:i*w/(data.length-1)), y=v=>T+(1-v)*h;
  const line=data.map((v,i)=>`${i?"L":"M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  const area=line+` L${x(data.length-1)},${T+h} L${L},${T+h} Z`;
  const grid=[0,.25,.5,.75,1].map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#29364d" stroke-dasharray="3 4"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" fill="#91a1ba" font-size="11">${v*100}%</text>`).join("");
  const ticks=[0,.25,.5,.75,1].map(v=>`<text x="${L+v*w}" y="${H-6}" text-anchor="${v===0?"start":v===1?"end":"middle"}" fill="#91a1ba" font-size="11">${Math.round(v*100)}%</text>`).join("");
  const points=data.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="transparent"><title>Segment ${i+1}: ${pct(v)} hits</title></circle>`).join("");
  return `<div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Hit rate across the trace"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#50e4e1" stop-opacity=".32"/><stop offset="1" stop-color="#50e4e1" stop-opacity=".02"/></linearGradient></defs>${grid}<path d="${area}" fill="url(#area)"/><path d="${line}" stroke="#50e4e1" stroke-width="2.4" stroke-linejoin="round" fill="none"/>${points}${ticks}</svg></div>
  <div class="chart-legend"><span><i class="legend-dot" style="--accent:#50e4e1"></i>Hit rate</span><span>Horizontal axis · progress through trace</span></div>`;
}
function timelinePanel(){
  return `<section class="panel">${panelHead("Access timeline",state.run?esc(traceLabel(state.run.trace)):"Waiting for a run",`<div class="segmented"><button data-mode="cumulative" class="${state.mode==="cumulative"?"selected":""}">Cumulative</button><button data-mode="window" class="${state.mode==="window"?"selected":""}">Segments</button></div>`)}
    ${timelineChart(state.run)}
    ${state.run?insight(runInsight(state.run)):""}
  </section>`;
}
function runInsight(r){
  const c=r.config;
  if(r.trace.includes("matrix_ijk")) return "In ijk order, B is read down columns. Set mapping can concentrate these accesses and evict useful lines.";
  if(r.trace.includes("matrix_ikj")) return "The inner j loop walks adjacent B and C elements, creating strong spatial locality.";
  if(r.trace.startsWith("array")) return "Array traversal reads adjacent integers. Each fetched block can serve several subsequent accesses.";
  if(r.trace.includes("linked_list")) return "The list follows shuffled node addresses. Pointer reads may hit the same block as the node value.";
  if(r.trace.includes("binary")) return "Binary search uses few references and revisits upper search positions. Compare access counts as well as hit rates.";
  if(r.trace.includes("linear")) return "Linear search streams through contiguous elements. Repeated queries can reuse part of the dataset.";
  return `This run used ${fmt(c.capacity)} bytes and ${fmt(r.sets)} sets. Inspect individual mappings in Trace explorer.`;
}
function occupancyPanel(){
  const r=state.run;
  const cells=r?(r.occupancy||[]):[];
  return `<section class="panel">${panelHead("Cache occupancy","Final state · grouped by set index",btn("Inspect","open-trace","layers","small"))}
    <div class="heat-grid">${cells.map(g=>{const f=g.used/g.total;return `<div class="heat-cell ${f?"used":""}" style="--alpha:${.18+.75*f}" title="Sets ${g.start}–${g.end}: ${g.used}/${g.total} lines"></div>`;}).join("")}</div>
    <div class="stat-line"><span>Occupied lines</span><strong>${r?fmt(cells.reduce((a,g)=>a+g.used,0))+" / "+fmt(r.lines):"—"}</strong></div>
    <p class="subtle">Brighter cells indicate greater occupancy. Hover for set ranges.</p>
  </section>`;
}
function mappingSummary(){
  const r=state.run;
  return `<section class="panel">${panelHead("Run details","Configuration snapshot")}
    ${r?[["Organization",r.config.organization.replaceAll("_"," ")],["Associativity",fmt(r.config.ways)+" way"],["Block size",fmt(r.config.block_size)+" B"],["Replacement",r.config.policy],["Reads / writes",fmt(r.reads)+" / "+fmt(r.writes)]].map(([l,v])=>`<div class="stat-line"><span>${l}</span><strong>${esc(v)}</strong></div>`).join(""):'<div class="empty">No run yet.</div>'}
    <div class="action-row">${btn("Export run","export-run","download","small")}${btn("Compare","pin-compare","compare","small")}</div>
  </section>`;
}
function overview(){
  return `<section class="hero"><div class="hero-copy"><div class="eyebrow">MEMORY OBSERVATORY</div><h1>Memory, in motion.</h1><p>Explore cache behavior in real time. Tune configurations, inspect memory traces and discover the patterns behind every hit.</p><div class="hero-actions">${btn("Open compare lab","open-compare","compare","primary")}${btn("Explore trends","open-trends","trace","ghost")}</div></div><div class="hero-art">${art()}</div></section>
    <div class="section-heading"><div><h2>Live session</h2><p class="muted">${state.run?esc(traceLabel(state.run.trace)):"Starting simulation"}</p></div><span class="tag">${icon("spark")} Current run</span></div>
    ${metrics()}<div class="dashboard-grid"><div class="stack">${timelinePanel()}${occupancyPanel()}</div>${configPanel()}</div>
    <div class="bottom-grid">${mappingSummary()}</div>`;
}
function simulator(){
  return head("EXPERIMENT WORKSPACE","Cache simulator","Configure a cache and run any recorded workload. Changes apply when you run the simulation.")+
    `<div class="layout-two">${configPanel()}<div class="stack">${metrics()}${timelinePanel()}${occupancyPanel()}${mappingSummary()}</div></div>`;
}
function defaultPins(){
  return [
    {name:"Balanced 4-way",trace:state.trace,config:{...initialConfig}},
    {name:"Direct mapped",trace:state.trace,config:{...initialConfig,organization:"direct_mapped",ways:1}},
    {name:"Fully associative",trace:state.trace,config:{...initialConfig,organization:"fully_associative"}}
  ];
}
function compareView(){
  if(!state.pins.length) state.pins=defaultPins();
  const results=state.compare;
  return head("SIDE-BY-SIDE ANALYSIS","Compare lab","Run up to six configurations against the same or different traces. Pin a setup from the control deck or edit each card.")+
    `<div class="toolbar">${btn("Add configuration","add-pin","plus")}${btn("Run comparison","run-compare","play","primary")}${btn("Reset presets","reset-pins","layers")}${results.length?btn("Export CSV","export-compare","download"):""}</div>
    <div class="pin-grid">${state.pins.map((p,i)=>`<section class="panel pin-card" style="--accent:${colors[i] }">
      <div class="pin-head"><span class="pin-index">0${i+1}</span><button class="icon-btn" data-action="remove-pin" data-index="${i}" aria-label="Remove configuration">${icon("close")}</button></div>
      <h3>${esc(p.name)}</h3><p class="subtle">${esc(traceLabel(p.trace))}</p>
      <div class="stat-line"><span>Capacity</span><strong>${fmt(p.config.capacity)} B</strong></div>
      <div class="stat-line"><span>Block / ways</span><strong>${fmt(p.config.block_size)} B / ${p.config.organization==="fully_associative"?"Full":p.config.organization==="direct_mapped"?"1":p.config.ways}</strong></div>
      <div class="stat-line"><span>Policy</span><strong>${esc(p.config.policy)}</strong></div>
      ${btn("Edit setup","edit-pin","sliders","small") .replace('data-action="edit-pin"',`data-action="edit-pin" data-index="${i}"`)}
    </section>`).join("")}</div>
    <section class="panel" style="margin-top:16px">${panelHead("Comparison results","Hit rate and access counts from a cold cache for each setup")}
    ${results.length?barResults(results,state.pins.map(p=>p.name)):'<div class="empty">Run the comparison to populate the results.</div>'}
    </section>`;
}
function barResults(results,labels,metric="hit_rate"){
  return results.map((r,i)=>`<div class="comparison-row"><span>${esc(labels[i] || r.trace)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(0,Math.min(100,100*r[metric]))}%;background:${colors[i%colors.length]}"></div></div><strong class="mono">${pct(r[metric])}</strong></div>`).join("")+
    `<div class="table-wrap" style="margin-top:18px"><table><thead><tr><th>Setup</th><th>Accesses</th><th>Hits</th><th>Misses</th><th>Hit rate</th></tr></thead><tbody>${results.map((r,i)=>`<tr><td>${esc(labels[i] || r.trace)}</td><td>${fmt(r.total_accesses)}</td><td class="hit">${fmt(r.hits)}</td><td class="miss">${fmt(r.misses)}</td><td>${pct(r.hit_rate)}</td></tr>`).join("")}</tbody></table></div>`;
}
const sweepValues={
  capacity:[4096,16384,65536,262144], block_size:[16,32,64,128],
  ways:[1,2,4,8,"full"], policy:["LRU","FIFO","Random"]
};
function sweepJobs(factor){
  const base={...state.config};
  if(factor==="workloads"){
    const groups=new Map();
    for(const item of state.catalog.filter(x=>x.family!=="custom")){
      const key=item.family+"/"+item.variant,old=groups.get(key);
      if(!old||Number(item.input_size)>Number(old.input_size))groups.set(key,item);
    }
    return [...groups.values()].slice(0,12).map(item=>({
      label:traceLabel(item.trace_file),trace:item.trace_file,config:{...base}
    }));
  }
  // Use a valid 4-way baseline for factors that depend on line count.
  if(factor==="interaction"){
    const jobs=[];
    for(const capacity of [4096,65536]) for(const block_size of [16,64]) for(const ways of [1,4]){
      jobs.push({label:`${capacity/1024} KiB / ${block_size} B / ${ways} way`,trace:state.trace,
        config:{...base,capacity,block_size,organization:"set_associative",ways}});
    }
    return jobs;
  }
  return sweepValues[factor].map(v=>{
    let config={...base};
    if(factor==="ways") config={...config,organization:v==="full"?"fully_associative":v===1?"direct_mapped":"set_associative",ways:v==="full"?1:v};
    else config[factor]=v;
    return {label:factor==="capacity"?fmt(v/1024)+" KiB":factor==="block_size"?v+" B":factor==="ways"?v==="full"?"Full":v+" way":v,trace:state.trace,config};
  });
}
function linePlot(labels,values){
  const W=650,H=255,L=47,R=18,T=20,B=42,w=W-L-R,h=H-T-B;
  const x=i=>L+(labels.length===1?0:i*w/(labels.length-1)),y=v=>T+(1-v)*h;
  const grid=[0,.25,.5,.75,1].map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#29364d" stroke-dasharray="3 4"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" fill="#91a1ba" font-size="11">${v*100}%</text>`).join("");
  const path=values.map((v,i)=>`${i?"L":"M"}${x(i)},${y(v)}`).join(" ");
  return `<div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sweep results">${grid}<path d="${path}" stroke="#50e4e1" stroke-width="3" fill="none" stroke-linejoin="round"/>
    ${values.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#50e4e1" stroke="#10202d" stroke-width="2"><title>${esc(labels[i])}: ${pct(v)}</title></circle><text x="${x(i)}" y="${Math.max(12,y(v)-10)}" font-size="11" fill="#e8f0ff" text-anchor="middle">${pct(v)}</text><text x="${x(i)}" y="${H-14}" font-size="11" fill="#91a1ba" text-anchor="middle">${esc(labels[i])}</text>`).join("")}</svg></div>`;
}
function trendsView(){
  const s=state.sweep, factor=state.sweepFactor;
  return head("PARAMETER ANALYSIS","Trend explorer","Measure how a workload responds as cache settings change. Sweeps use the current control-deck configuration as their baseline.")+
    `<section class="panel">${panelHead("Sweep controls","Choose a variable or explore a crossed experiment")}
      <div class="toolbar"><select class="control" id="sweepTrace" aria-label="Workload trace">${traceOptions(state.trace)}</select>
      <select class="control" id="sweepFactor" aria-label="Analysis type">${[["capacity","Capacity"],["block_size","Block size"],["ways","Associativity"],["policy","Replacement policy"],["interaction","Capacity × block × ways"],["workloads","Workload ranking"]].map(([v,l])=>`<option value="${v}" ${v===factor?"selected":""}>${l}</option>`).join("")}</select>
      ${btn("Run sweep","run-sweep","play","primary")}${s?btn("Export CSV","export-sweep","download"):""}</div>
      <p class="subtle">Baseline: ${fmt(state.config.capacity)} B capacity · ${fmt(state.config.block_size)} B blocks · ${esc(state.config.policy)}. Change the baseline in Simulator.</p>
    </section>
    <section class="panel" style="margin-top:15px">${panelHead("Measured response",s?s.factor==="workloads"?"Largest input per workload":"Live results for "+esc(traceLabel(s.trace)):"Run a sweep to calculate the response",
      s&&s.factor!=="interaction"?`<div class="segmented"><button data-metric="hit_rate" class="${state.sweepMetric==="hit_rate"?"selected":""}">Hit rate</button><button data-metric="miss_rate" class="${state.sweepMetric==="miss_rate"?"selected":""}">Miss rate</button></div>`:"")}
      ${s ? s.factor==="interaction"?interactionTable(s):s.factor==="workloads"?ranking(s):linePlot(s.jobs.map(j=>j.label),s.results.map(r=>r[state.sweepMetric])) : '<div class="empty">Select a parameter and run the sweep.</div>'}
      ${s&&s.factor!=="interaction"&&s.factor!=="workloads"?insight(sweepInsight(s)):""}
      ${s?resultsTable(s.results,s.jobs.map(j=>j.label)):""}
    </section>`;
}
function sweepInsight(s){
  const rates=s.results.map(r=>r[state.sweepMetric]),high=Math.max(...rates),low=Math.min(...rates);
  const best=state.sweepMetric==="hit_rate"?high:low;
  return `The best measured ${state.sweepMetric==="hit_rate"?"hit":"miss"} rate is ${pct(best)} at ${esc(s.jobs[rates.indexOf(best)].label)}. The spread is ${(100*(high-low)).toFixed(2)} percentage points. Other settings and workloads can change the ranking.`;
}
function ranking(s){
  const rows=s.results.map((r,i)=>({r,label:s.jobs[i].label})).sort((a,b)=>b.r[state.sweepMetric]-a.r[state.sweepMetric]);
  return rows.map(({r,label},i)=>`<div class="comparison-row"><span>${esc(label)}</span><div class="bar-track"><div class="bar-fill" style="width:${100*r[state.sweepMetric]}%;background:${colors[i%colors.length]}"></div></div><strong class="mono">${pct(r[state.sweepMetric])}</strong></div>`).join("")+
    insight("Rates describe the fraction of references that hit or miss. Compare total accesses in the table to understand the work performed.");
}
function interactionTable(s){
  return `<div class="table-wrap"><table><thead><tr><th>Capacity</th><th>Block</th><th>1 way</th><th>4 ways</th></tr></thead><tbody>
    ${[4096,65536].flatMap((cap,ci)=>[16,64].map((b,bi)=>{
      const i=ci*4+bi*2;
      return `<tr><td>${cap/1024} KiB</td><td>${b} B</td>${[i,i+1].map(k=>`<td><span class="heat-value" style="--alpha:${.12+.6*s.results[k].hit_rate}">${pct(s.results[k].hit_rate)}</span></td>`).join("")}</tr>`;
    })).join("")}</tbody></table></div>`;
}
function resultsTable(results,labels){
  return `<div class="table-wrap" style="margin-top:15px"><table><thead><tr><th>Setting</th><th>Accesses</th><th>Hits</th><th>Misses</th><th>Hit rate</th></tr></thead><tbody>${results.map((r,i)=>`<tr><td>${esc(labels[i])}</td><td>${fmt(r.total_accesses)}</td><td class="hit">${fmt(r.hits)}</td><td class="miss">${fmt(r.misses)}</td><td>${pct(r.hit_rate)}</td></tr>`).join("")}</tbody></table></div>`;
}
function traceView(){
  const r=state.run, preview=r?.preview || [], i=Math.min(state.step,Math.max(0,preview.length-1)), e=preview[i];
  const start=Math.max(0,Math.min(i-5,preview.length-12));
  return head("REFERENCE INSPECTOR","Trace explorer","Step through the first 256 references and inspect how each byte address maps to a cache set and tag.")+
    `<section class="panel">${panelHead("Trace playback","The current simulator configuration is used for mapping")}
      <div class="toolbar"><select class="control" id="inspectTrace">${traceOptions(state.trace)}</select>${btn("Load trace","load-trace","play","primary")}${btn("Import","import","upload")}</div>
      ${e?`<div class="trace-nav">
        <button class="icon-btn" data-action="step-back" aria-label="Previous reference">‹</button>
        <button class="icon-btn" data-action="toggle-play" aria-label="Toggle playback">${icon(state.playing?"pause":"play")}</button>
        <button class="icon-btn" data-action="step-next" aria-label="Next reference">›</button>
        <input id="stepRange" aria-label="Reference number" type="range" min="0" max="${preview.length-1}" value="${i}">
        <span class="mono">${i+1} / ${preview.length}</span></div>
        <div class="mapping-card"><div><small>Byte address</small><strong>${esc(e.address)}</strong></div><div><small>Set index</small><strong>${fmt(e.index)}</strong></div><div><small>Tag</small><strong>${fmt(e.tag)}</strong></div>
        <div><small>Operation</small><strong>${e.op==="R"?"Read":"Write"}</strong></div><div><small>Outcome</small><strong class="${e.hit?"hit":"miss"}">${e.hit?"HIT":"MISS"}</strong></div><div><small>Set occupancy</small><strong>${e.occupied}</strong></div></div>
        ${insight(`Block = floor(address / ${r.config.block_size}) = ${fmt(e.block)}. Set = block mod ${fmt(r.sets)}. Tag = floor(block / ${fmt(r.sets)}).`)}
        <div class="stat-line"><span>Evicted tag</span><strong>${e.evicted===null?"None":fmt(e.evicted)}</strong></div>
        <div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>Step</th><th>Op</th><th>Address</th><th>Set</th><th>Tag</th><th>Outcome</th></tr></thead><tbody>
        ${preview.slice(start,start+12).map(x=>`<tr class="${x.step===i+1?"selected-row":""}" data-action="jump-step" data-index="${x.step-1}" tabindex="0"><td>${x.step}</td><td>${x.op}</td><td class="mono">${esc(x.address)}</td><td>${x.index}</td><td>${x.tag}</td><td class="${x.hit?"hit":"miss"}">${x.hit?"Hit":"Miss"}</td></tr>`).join("")}</tbody></table></div>`
        :'<div class="empty">Load a trace to begin.</div>'}
    </section>`;
}
function archiveRows(){
  const rows=state.results.filter(r=>r.experiment===state.archiveFactor&&(state.archiveTrace==="all"||r.trace_file===state.archiveTrace));
  return rows.sort((a,b)=>state.archiveSort==="hit_rate"?Number(b.hit_rate)-Number(a.hit_rate):a.trace_file.localeCompare(b.trace_file));
}
function archiveView(){
  const rows=archiveRows(),pageSize=25,pages=Math.max(1,Math.ceil(rows.length/pageSize));
  state.archivePage=Math.min(state.archivePage,pages-1);
  const start=state.archivePage*pageSize;
  return head("EXPERIMENT LIBRARY","Results archive","Browse the reproducible CSV from the project experiments. Filter and export the visible selection.")+
    `<section class="panel">${panelHead("Recorded experiments",fmt(rows.length)+" matching rows")}
    <div class="toolbar">
      <select class="control" id="archiveFactor">${["capacity","block_size","associativity","replacement","random_seed","interaction"].map(v=>`<option ${v===state.archiveFactor?"selected":""} value="${v}">${v.replaceAll("_"," ")}</option>`).join("")}</select>
      <select class="control" id="archiveTrace"><option value="all">All traces</option>${state.catalog.filter(x=>x.family!=="custom").map(x=>`<option value="${esc(x.trace_file)}" ${x.trace_file===state.archiveTrace?"selected":""}>${esc(traceLabel(x.trace_file))}</option>`).join("")}</select>
      <select class="control" id="archiveSort"><option value="trace_file" ${state.archiveSort==="trace_file"?"selected":""}>Trace name</option><option value="hit_rate" ${state.archiveSort==="hit_rate"?"selected":""}>Highest hit rate</option></select>
      ${btn("Export filtered","export-archive","download")}</div>
    <div class="table-wrap"><table><thead><tr><th>Trace</th><th>Value</th><th>Accesses</th><th>Hits</th><th>Misses</th><th>Hit rate</th></tr></thead><tbody>
    ${rows.slice(start,start+pageSize).map(r=>`<tr><td>${esc(traceLabel(r.trace_file))}</td><td>${esc(r.tested_value)}</td><td>${fmt(r.total_accesses)}</td><td class="hit">${fmt(r.hits)}</td><td class="miss">${fmt(r.misses)}</td><td>${pct(r.hit_rate)}</td></tr>`).join("") || '<tr><td colspan="6">No matching rows.</td></tr>'}
    </tbody></table></div><div class="trace-nav"><button class="btn small" data-action="prev-page" ${state.archivePage===0?"disabled":""}>Previous</button><span class="muted">Page ${state.archivePage+1} of ${pages}</span><button class="btn small" data-action="next-page" ${state.archivePage>=pages-1?"disabled":""}>Next</button></div>
    </section>`;
}
function render(){
  nav();
  const pages={overview,simulator,compare:compareView,trends:trendsView,trace:traceView,results:archiveView};
  $("#main").innerHTML=pages[state.view]();
}
function modal(title,html){
  $("#modalContent").innerHTML=`<div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-action="close-modal" aria-label="Close">${icon("close")}</button></div>${html}`;
  if(!$("#modal").open) $("#modal").showModal();
}
function closeModal(){if($("#modal").open) $("#modal").close();}
function showImport(){
  modal("Import a memory trace",`<form id="importForm">
    <div class="field"><label for="importName">Display name</label><input id="importName" value="Custom trace" maxlength="60" required></div>
    <div class="field"><label for="traceFile">Choose a .trace or .txt file</label><input type="file" id="traceFile" accept=".trace,.txt,.csv"></div>
    <div class="field"><label for="traceText">Or paste references</label><textarea id="traceText" placeholder="R,0x1000&#10;W,0x1004" required></textarea><small>One R or W and byte address per line. Maximum 100,000 references.</small></div>
    <button class="btn primary full" type="submit">${icon("upload")}Import and run</button></form>`);
}
let editingPin=-1;
function editPin(index){
  editingPin=index;
  const p=index>=0?state.pins[index]:{name:"Custom setup",trace:state.trace,config:{...state.config}};
  const c=p.config;
  modal(index>=0?"Edit comparison setup":"Add comparison setup",`<form id="pinForm">
    <div class="field"><label for="pinName">Name</label><input id="pinName" value="${esc(p.name)}" maxlength="35" required></div>
    <div class="field"><label for="pinTrace">Trace</label><select id="pinTrace">${traceOptions(p.trace)}</select></div>
    <div class="field-grid"><div class="field"><label for="pinCap">Capacity · B</label><input id="pinCap" type="number" min="16" max="1048576" value="${c.capacity}" required></div>
    <div class="field"><label for="pinBlock">Block · B</label><input id="pinBlock" type="number" min="1" max="4096" value="${c.block_size}" required></div></div>
    <div class="field"><label for="pinOrg">Organization</label><select id="pinOrg">${[["direct_mapped","Direct mapped"],["set_associative","Set associative"],["fully_associative","Fully associative"]].map(([v,l])=>`<option value="${v}" ${v===c.organization?"selected":""}>${l}</option>`).join("")}</select></div>
    <div class="field-grid"><div class="field"><label for="pinWays">Ways</label><input id="pinWays" type="number" min="1" max="16384" value="${c.ways}" required></div>
    <div class="field"><label for="pinPolicy">Policy</label><select id="pinPolicy">${["LRU","FIFO","Random"].map(v=>`<option ${v===c.policy?"selected":""}>${v}</option>`).join("")}</select></div></div>
    <button class="btn primary full" type="submit">Save setup</button></form>`);
}
function help(){
  modal("CacheLab guide",`<div class="stack">
    <p class="subtle"><b>Simulator</b> runs a trace with your cache settings. The timeline shows hit rate over the trace and occupancy shows the final cache state.</p>
    <p class="subtle"><b>Compare lab</b> runs multiple setups side by side. Use Pin setup to save your current configuration.</p>
    <p class="subtle"><b>Trend explorer</b> runs parameter sweeps and crossed experiments. <b>Trace explorer</b> shows the address, set and tag for each reference.</p>
    <p class="subtle"><b>Results archive</b> contains the project’s saved experiments. Import your own trace using the control deck.</p>
    <p class="subtle">Shortcuts · Ctrl/⌘ K opens the command palette. Escape closes dialogs.</p>
    ${btn("Got it","close-modal","arrow","primary")}</div>`);
}
function commands(){
  modal("Go to workspace",`<div class="field"><input id="commandSearch" placeholder="Search views…" autocomplete="off"></div><div class="command-list" id="commandList">
    ${views.map(([id,l])=>`<button data-view="${id}">${esc(l)}</button>`).join("")}</div>`);
  $("#commandSearch").focus();
}
function download(name,text,type="text/plain"){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function csvExport(name,rows){
  if(!rows.length){toast("No results to export");return;}
  const keys=Object.keys(rows[0]).filter(k=>!["timeline","preview","occupancy","config"].includes(k));
  const cell=v=>'"'+String(v??"").replaceAll('"','""')+'"';
  download(name,[keys.map(cell).join(","),...rows.map(r=>keys.map(k=>cell(r[k])).join(","))].join("\n"),"text/csv");
}
function configFromForm(){
  const form=$("#configForm"); if(!form) return state.config;
  const f=new FormData(form);
  return {capacity:Number(f.get("capacity")),block_size:Number(f.get("block_size")),
    organization:f.get("organization"),ways:Number(f.get("ways") || state.config.ways || 4),
    policy:f.get("policy"),seed:Number(f.get("seed"))};
}
async function runCurrent(silent=false){
  if(state.busy) return;
  if($("#configForm")){
    if(!$("#configForm").reportValidity())return;
    state.config=configFromForm();state.trace=$("#traceSelect").value;
  }
  stopPlay();state.busy=true;
  const submit=$("#configForm button[type=submit]"); if(submit){submit.disabled=true;submit.textContent="Simulating…";}
  try{
    const r=await api("/api/run",{trace:state.trace,config:state.config});
    state.run=r;state.step=0;persist();render();if(!silent)toast("Simulation complete");
  }catch(e){toast(e.message);render();}
  finally{state.busy=false;const b=$("#configForm button[type=submit]");if(b){b.disabled=false;b.innerHTML=icon("play")+"Run simulation";}}
}
async function runCompare(){
  if(!state.pins.length){toast("Add a configuration first");return;}
  toast("Running comparison…");
  try{state.compare=await api("/api/batch",{jobs:state.pins});render();toast("Comparison complete");}catch(e){toast(e.message);}
}
async function runSweep(){
  const factor=state.sweepFactor, jobs=sweepJobs(factor);
  toast("Running parameter sweep…");
  try{const results=await api("/api/batch",{jobs});state.sweep={factor,jobs,results,trace:state.trace};render();toast("Sweep complete");}catch(e){toast(e.message);}
}
let playTimer;
function stopPlay(){state.playing=false;clearInterval(playTimer);}
function stepTo(n){
  const max=Math.max(0,(state.run?.preview?.length || 1)-1);
  state.step=Math.max(0,Math.min(max,n));render();
}
function addPin(compare=false){
  if($("#configForm")){state.config=configFromForm();state.trace=$("#traceSelect").value;}
  if(state.pins.length>=6){toast("Compare lab holds up to six setups");return;}
  state.pins.push({name:"Pinned setup "+(state.pins.length+1),trace:state.trace,config:{...state.config}});
  state.compare=[];persist();toast("Setup pinned");
  if(compare) go("compare");
}
document.addEventListener("click",async ev=>{
  if($("#sidebar").classList.contains("open")&&!ev.target.closest("#sidebar, #menuBtn"))$("#sidebar").classList.remove("open");
  const view=ev.target.closest("[data-view]");
  if(view){ev.preventDefault();closeModal();go(view.dataset.view);return;}
  const mode=ev.target.closest("[data-mode]");
  if(mode){state.mode=mode.dataset.mode;render();return;}
  const metric=ev.target.closest("[data-metric]");
  if(metric){state.sweepMetric=metric.dataset.metric;render();return;}
  const el=ev.target.closest("[data-action]");if(!el) return;
  const action=el.dataset.action, i=Number(el.dataset.index);
  const routes={"open-compare":"compare","open-trends":"trends","open-trace":"trace"};
  if(routes[action]){go(routes[action]);return;}
  switch(action){
    case "close-modal":closeModal();break;
    case "import":showImport();break;
    case "pin":addPin();break;
    case "pin-compare":addPin(true);break;
    case "add-pin":if(state.pins.length<6)editPin(-1);else toast("Maximum six setups");break;
    case "edit-pin":editPin(i);break;
    case "remove-pin":
      state.pins.splice(i,1);state.compare=[];persist();
      if(!state.pins.length){go("simulator");toast("All comparison setups removed");}else render();
      break;
    case "reset-pins":state.pins=defaultPins();state.compare=[];persist();render();toast("Presets restored");break;
    case "run-compare":await runCompare();break;
    case "run-sweep":await runSweep();break;
    case "load-trace":state.trace=$("#inspectTrace").value;await runCurrent();break;
    case "step-back":stopPlay();stepTo(state.step-1);break;
    case "step-next":stopPlay();stepTo(state.step+1);break;
    case "jump-step":stopPlay();stepTo(i);break;
    case "toggle-play":
      if(state.playing){stopPlay();render();}
      else{
        if(!state.run?.preview?.length) break;
        if(state.step>=state.run.preview.length-1) state.step=0;
        state.playing=true;render();
        playTimer=setInterval(()=>{
          if(state.step>=state.run.preview.length-1){stopPlay();render();}
          else stepTo(state.step+1);
        },400);
      }break;
    case "prev-page":state.archivePage=Math.max(0,state.archivePage-1);render();break;
    case "next-page":state.archivePage++;render();break;
    case "export-run":
      if(state.run) csvExport("cachelab-run.csv",[{trace:state.run.trace,...state.run.config,...Object.fromEntries(Object.entries(state.run).filter(([k])=>["total_accesses","hits","misses","hit_rate","miss_rate","reads","writes","sets","lines"].includes(k)))}]);
      break;
    case "export-compare":csvExport("cachelab-comparison.csv",state.compare.map((r,j)=>({name:state.pins[j].name,trace:r.trace,...r.config,total_accesses:r.total_accesses,hits:r.hits,misses:r.misses,hit_rate:r.hit_rate,miss_rate:r.miss_rate})));break;
    case "export-sweep":
      if(state.sweep)csvExport("cachelab-sweep.csv",state.sweep.results.map((r,j)=>({setting:state.sweep.jobs[j].label,trace:r.trace,...r.config,total_accesses:r.total_accesses,hits:r.hits,misses:r.misses,hit_rate:r.hit_rate,miss_rate:r.miss_rate})));break;
    case "export-archive":csvExport("cachelab-archive.csv",archiveRows());break;
  }
});
document.addEventListener("submit",async ev=>{
  const id=ev.target.id;
  if(!["configForm","importForm","pinForm"].includes(id))return;
  ev.preventDefault();
  if(id==="configForm"){await runCurrent();return;}
  if(id==="importForm"){
    try{
      const meta=await api("/api/import",{name:$("#importName").value,text:$("#traceText").value});
      if(!state.catalog.some(x=>x.trace_file===meta.trace_file))state.catalog.push(meta);
      state.trace=meta.trace_file;closeModal();go("simulator");await runCurrent();
    }catch(e){toast(e.message);}
  }
  if(id==="pinForm"){
    const p={name:$("#pinName").value,trace:$("#pinTrace").value,config:{
      capacity:Number($("#pinCap").value),block_size:Number($("#pinBlock").value),
      organization:$("#pinOrg").value,ways:Number($("#pinWays").value),
      policy:$("#pinPolicy").value,seed:7}};
    const c=p.config,lines=c.capacity/c.block_size;
    if(!Number.isInteger(lines)||(c.organization==="set_associative"&&lines%c.ways!==0)||lines>65536){
      toast("Capacity must contain a whole number of blocks and ways");return;
    }
    if(editingPin<0)state.pins.push(p);else state.pins[editingPin]=p;
    state.compare=[];persist();closeModal();render();toast("Comparison setup saved");
  }
});
document.addEventListener("change",async ev=>{
  const el=ev.target,id=el.id;
  if(id==="presetSelect"&&el.value!==""){
    state.trace=$("#traceSelect").value;state.config={...presets[Number(el.value)][1]};render();toast("Preset loaded. Run to apply.");return;
  }
  if(id==="org"){const ways=$("#ways");ways.disabled=el.value!=="set_associative";updateConfigSummary();return;}
  if(["capacity","block","ways"].includes(id)){updateConfigSummary();return;}
  if(id==="stepRange"){stopPlay();stepTo(Number(el.value));$("#stepRange")?.focus();return;}
  if(id==="traceSelect"){await runCurrent();return;}
  if(id==="sweepTrace"){state.trace=el.value;state.sweep=null;render();return;}
  if(id==="sweepFactor"){state.sweepFactor=el.value;state.sweep=null;render();return;}
  if(id==="archiveFactor"){state.archiveFactor=el.value;state.archivePage=0;render();return;}
  if(id==="archiveTrace"){state.archiveTrace=el.value;state.archivePage=0;render();return;}
  if(id==="archiveSort"){state.archiveSort=el.value;state.archivePage=0;render();return;}
  if(id==="traceFile"&&el.files[0]){
    if(el.files[0].size>3*1024*1024){toast("File exceeds 3 MiB");return;}
    $("#traceText").value=await el.files[0].text();
    $("#importName").value=el.files[0].name.slice(0,60);
  }
});
document.addEventListener("input",ev=>{
  if(["capacity","block","ways"].includes(ev.target.id))updateConfigSummary();
  if(ev.target.id==="commandSearch"){
    const q=ev.target.value.toLowerCase();
    $$("#commandList button").forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(q));
  }
});
document.addEventListener("keydown",ev=>{
  if(ev.key==="Escape")$("#sidebar").classList.remove("open");
  if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==="k"){ev.preventDefault();commands();}
  if((ev.key==="Enter"||ev.key===" ")&&ev.target.matches("tr[data-action]")){ev.preventDefault();ev.target.click();}
});
$("#searchBtn").innerHTML=icon("search")+"<span>Go to</span><kbd>Ctrl K</kbd>";
$("#searchBtn").addEventListener("click",commands);
$("#helpBtn").innerHTML=icon("help");$("#helpBtn").addEventListener("click",help);
$("#menuBtn").innerHTML=icon("menu");$("#menuBtn").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
window.addEventListener("hashchange",()=>{
  const view=location.hash.slice(1);
  if(views.some(v=>v[0]===view)&&state.view!==view){stopPlay();state.view=view;render();}
});
async function init(){
  const view=location.hash.slice(1);if(views.some(v=>v[0]===view))state.view=view;
  render();
  try{
    [state.catalog,state.results]=await Promise.all([api("/api/catalog"),api("/api/results")]);
    if(!state.catalog.some(x=>x.trace_file===state.trace))state.trace=state.catalog[0].trace_file;
    state.pins=state.pins.filter(p=>state.catalog.some(x=>x.trace_file===p.trace));
    $("#engineStatus").textContent="Connected · local";
    render();await runCurrent(true);
  }catch(e){$("#engineStatus").textContent="Connection unavailable";toast("Start gui_server.py to connect");}
}
init();
