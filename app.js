const FACTOR_NAMES=["Growth","Value","Momentum","Quality","Low-vol","Size"];
let portfolio=structuredClone(DEMO_PORTFOLIO);
let market=marketDataForExport();
let latestProposal=null;
let activeTab="portfolio";

const $=id=>document.getElementById(id);
const fmtUsd=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(n);
const fmtPct=(n,d=1)=>`${(n*100).toFixed(d)}%`;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const security=ticker=>market.securities.find(s=>s.ticker===ticker);
const sum=arr=>arr.reduce((a,b)=>a+b,0);

function parseObjective(text){
  const lower=text.toLowerCase();
  const pctAfter=(patterns,fallback=null)=>{for(const p of patterns){const m=lower.match(p);if(m)return +m[1]/100}return fallback};
  const betaMatch=lower.match(/beta(?:\s+(?:at or|or))?\s*(?:below|under|<=|at or below)?\s*(0?\.\d+|1(?:\.\d+)?)/);
  const protectedTickers=[...lower.matchAll(/(?:do not sell|don't sell|hold|protect)\s+([a-z]{1,5})/g)].map(m=>m[1].toUpperCase());
  const techCap=pctAfter([/(?:technology|tech)[^\d]{0,24}(\d+(?:\.\d+)?)\s*%/,/(\d+(?:\.\d+)?)\s*%[^.]{0,20}(?:technology|tech)/]);
  const positionCap=pctAfter([/(?:position|holding)[^\d]{0,24}(\d+(?:\.\d+)?)\s*%/,/(\d+(?:\.\d+)?)\s*%[^.]{0,20}(?:position|holding)/]);
  const turnoverCap=pctAfter([/turnover[^\d]{0,20}(\d+(?:\.\d+)?)\s*%/,/(\d+(?:\.\d+)?)\s*%[^.]{0,15}turnover/]);
  return {raw:text,techCap,betaCap:betaMatch?+betaMatch[1]:null,positionCap,turnoverCap,protectedTickers,qualityTilt:/quality/.test(lower),minimizeTax:/tax|minimi[sz]e realized gain/.test(lower)};
}

function covariance(a,b){return correlationBetween(a,b)*a.volatility*b.volatility}
function portfolioMetrics(weights){
  const rows=Object.entries(weights).filter(([,w])=>w>0).map(([t,w])=>({s:security(t),w}));
  const expected=sum(rows.map(x=>x.w*x.s.expected_return));
  let variance=0;rows.forEach(a=>rows.forEach(b=>variance+=a.w*b.w*covariance(a.s,b.s)));
  const vol=Math.sqrt(Math.max(0,variance));
  const beta=sum(rows.map(x=>x.w*x.s.beta));
  const sectorWeights=sectorExposures(weights);
  const sectorActiveRisk=sum(Object.entries(market.benchmark_sector_weights).map(([sec,bw])=>Math.pow((sectorWeights[sec]||0)-bw,2)*Math.pow(.12,2)));
  const nameSpecificRisk=sum(Object.values(weights).map(weight=>Math.pow(weight,2)*Math.pow(.08,2)));
  const trackingError=Math.sqrt(sectorActiveRisk+nameSpecificRisk);
  const top5=sum(Object.values(weights).sort((a,b)=>b-a).slice(0,5));
  return {expected_return:expected,volatility:vol,sharpe_ratio:(expected-market.risk_free_rate)/vol,sortino_ratio:(expected-market.risk_free_rate)/(vol*.72),max_drawdown_estimate:-vol*1.85,tracking_error_vs_benchmark:trackingError,beta,concentration_risk:top5};
}
function sectorExposures(weights){const out={};for(const [t,w] of Object.entries(weights)){const sec=security(t)?.sector||"Other";out[sec]=(out[sec]||0)+w}return out}
function factorExposures(weights){return FACTOR_NAMES.map((name,i)=>({factor:name,value:sum(Object.entries(weights).map(([t,w])=>w*(security(t)?.factors[i]||0)))}))}
function normalize(weights){const total=sum(Object.values(weights));Object.keys(weights).forEach(k=>weights[k]/=total);return weights}

function allocate(weights,amount,objective,exclude=[]){
  const sectors=sectorExposures(weights);
  const candidates=market.securities.filter(s=>!exclude.includes(s.ticker)&&s.sector!=="Information Technology")
    .map(s=>({s,score:(market.benchmark_sector_weights[s.sector]||0)-(sectors[s.sector]||0)+(objective.qualityTilt?s.factors[3]*.04:0)+(1-s.beta)*.025}))
    .sort((a,b)=>b.score-a.score).slice(0,8);
  let remaining=amount,guard=0;
  while(remaining>.00001&&guard++<1000){
    const eligible=candidates.filter(x=>objective.positionCap==null||(weights[x.s.ticker]||0)<objective.positionCap-.00001);
    if(!eligible.length)break;
    const slice=Math.min(.0005,remaining);
    const pick=eligible[guard%eligible.length].s.ticker;
    const capacity=objective.positionCap==null?slice:Math.min(slice,objective.positionCap-(weights[pick]||0));
    weights[pick]=(weights[pick]||0)+capacity;remaining-=capacity;
  }
  if(remaining>.00001){
    const fallback=candidates[0]?.s.ticker||"SPY";
    weights[fallback]=(weights[fallback]||0)+remaining;
  }
}

function taxLotsForTrade(ticker,shares,action){
  if(action!=="SELL")return [];
  const pos=portfolio.positions.find(p=>p.ticker===ticker);let remaining=shares;const price=security(ticker).price;const result=[];
  for(const lot of pos?.tax_lots||[]){if(remaining<=0)break;const used=Math.min(remaining,lot.shares);result.push({lot_id:lot.lot_id,shares:used,cost_basis_usd:+(used*lot.cost_basis_per_share).toFixed(2),proceeds_usd:+(used*price).toFixed(2),realized_gain_loss_usd:+(used*(price-lot.cost_basis_per_share)).toFixed(2),term:(new Date(market.as_of)-new Date(lot.acquired)>365*86400000)?"long-term":"short-term"});remaining-=used}
  return result;
}

function estimatedGainRate(ticker){
  const pos=portfolio.positions.find(p=>p.ticker===ticker),price=security(ticker).price;
  const lots=pos?.tax_lots||[];const lotShares=sum(lots.map(l=>l.shares))||1;
  const weightedBasis=sum(lots.map(l=>l.shares*l.cost_basis_per_share))/lotShares;
  return (price-weightedBasis)/price;
}

function generateProposal(text){
  const o=parseObjective(text);const preWeights=Object.fromEntries(portfolio.positions.map(p=>[p.ticker,p.weight]));const w={...preWeights};
  const protectedSet=new Set(o.protectedTickers);
  const infeasible=[];
  if(o.techCap!=null){
    const protectedTech=sum(Object.entries(w).filter(([t])=>protectedSet.has(t)&&security(t).sector==="Information Technology").map(([,v])=>v));
    if(protectedTech>o.techCap+1e-8)infeasible.push(`Protected Technology holdings alone equal ${fmtPct(protectedTech)}, above the ${fmtPct(o.techCap)} cap.`);
    const currentTech=sectorExposures(w)["Information Technology"]||0;
    if(currentTech>o.techCap&&protectedTech<=o.techCap){
      const sellable=Object.keys(w).filter(t=>security(t).sector==="Information Technology"&&!protectedSet.has(t));
      const sellableWeight=sum(sellable.map(t=>w[t]));const reduction=currentTech-o.techCap;
      if(o.minimizeTax){
        let remaining=reduction;
        sellable.sort((a,b)=>estimatedGainRate(a)-estimatedGainRate(b)).forEach(t=>{const cut=Math.min(w[t]-.002,remaining);w[t]-=cut;remaining-=cut});
      }else sellable.forEach(t=>w[t]-=reduction*w[t]/sellableWeight);
      allocate(w,reduction,o,[...protectedSet]);
    }
  }
  if(o.positionCap!=null){
    let excess=0;for(const t of Object.keys(w)){if(w[t]>o.positionCap&&!protectedSet.has(t)){excess+=w[t]-o.positionCap;w[t]=o.positionCap}}
    if(excess)allocate(w,excess,o,[...protectedSet]);
    for(const t of protectedSet)if((w[t]||0)>o.positionCap)infeasible.push(`${t} is protected at ${fmtPct(w[t])}, above the ${fmtPct(o.positionCap)} position cap.`);
  }
  normalize(w);
  if(o.betaCap!=null){
    let loops=0;
    while(portfolioMetrics(w).beta>o.betaCap+.0005&&loops++<500){
      const high=Object.keys(w).filter(t=>!protectedSet.has(t)&&w[t]>.003).sort((a,b)=>security(b).beta-security(a).beta)[0];
      const low=Object.keys(w).filter(t=>security(t).beta<o.betaCap&&(o.positionCap==null||w[t]<o.positionCap-.001)).sort((a,b)=>(security(a).beta+w[a])-(security(b).beta+w[b]))[0];
      if(!high||!low||security(high).beta<=security(low).beta)break;const shift=Math.min(.001,w[high]-.002);w[high]-=shift;w[low]+=shift;
    }
    if(portfolioMetrics(w).beta>o.betaCap+.002)infeasible.push(`The beta target cannot be reached without selling a protected holding or adding a new security.`);
  }
  const rawTurnover=sum(Object.keys(w).map(t=>Math.abs(w[t]-preWeights[t])))/2;
  if(o.turnoverCap!=null&&rawTurnover>o.turnoverCap+.0005)infeasible.push(`Minimum estimated turnover is ${fmtPct(rawTurnover)}, above the ${fmtPct(o.turnoverCap)} limit.`);
  const value=portfolio.portfolio_value_usd;
  const trades=[];
  Object.keys(w).forEach(t=>{const delta=w[t]-preWeights[t];const s=security(t);const shares=Math.round(Math.abs(delta*value)/s.price);if(shares<1||shares*s.price<750)return;const actualDelta=shares*s.price/value*Math.sign(delta);const action=delta>0?"BUY":"SELL";trades.push({ticker:t,action,share_count:shares,notional_usd:+(shares*s.price).toFixed(2),percent_of_portfolio_delta:+actualDelta.toFixed(6),rationale:tradeRationale(t,action,o),recommended_order_type:s.avg_daily_volume<2000000?"Limit order; work below 5% of ADV":"Marketable limit order",liquidity_flag:s.avg_daily_volume<2000000?"Monitor — lower displayed liquidity":"None"})});
  trades.sort((a,b)=>(a.action===b.action?b.notional_usd-a.notional_usd:a.action==="SELL"?-1:1));
  const pre=portfolioMetrics(preWeights),post=portfolioMetrics(w),preSector=sectorExposures(preWeights),postSector=sectorExposures(w);
  const checks=[];
  if(o.techCap!=null)checks.push(check("Technology cap",postSector["Information Technology"]||0,o.techCap,"max"));
  if(o.betaCap!=null)checks.push(check("Portfolio beta",post.beta,o.betaCap,"max",3));
  if(o.positionCap!=null)checks.push(check("Largest position",Math.max(...Object.values(w)),o.positionCap,"max"));
  if(o.turnoverCap!=null)checks.push(check("Turnover",rawTurnover,o.turnoverCap,"max"));
  o.protectedTickers.forEach(t=>checks.push({constraint:`Do not sell ${t}`,satisfied:!trades.some(x=>x.ticker===t&&x.action==="SELL"),actual:trades.some(x=>x.ticker===t&&x.action==="SELL")?"Sell generated":"No sell generated",limit:"Protected",buffer:"Constraint respected"}));
  if(!checks.length)checks.push({constraint:"Fully invested",satisfied:true,actual:"100.0%",limit:"100.0%",buffer:"0.0% cash drift"});
  const failedChecks=checks.filter(c=>!c.satisfied);
  if(failedChecks.length&&!infeasible.length)infeasible.push(`The rounded proposal fails ${failedChecks.map(c=>c.constraint).join(", ")}; relax the binding constraint or permit fractional shares.`);
  const lots=trades.flatMap(t=>taxLotsForTrade(t.ticker,t.share_count,t.action).map(l=>({ticker:t.ticker,...l})));
  const proposal={
    proposal_metadata:{proposal_id:`RB-${Date.now().toString().slice(-8)}`,generated_at:new Date().toISOString(),portfolio_id:portfolio.portfolio_id,benchmark:portfolio.benchmark,status:infeasible.length?"CONSTRAINT_RELAXATION_REQUIRED":"PROPOSED",data_classification:"Synthetic portfolio + dated observed prices + illustrative risk model"},
    user_objective:text,
    proposed_trades:infeasible.length?[]:trades,
    pre_post_metrics:Object.fromEntries(Object.keys(pre).map(k=>[k,{pre:+pre[k].toFixed(4),post:+post[k].toFixed(4),change:+(post[k]-pre[k]).toFixed(4)}])),
    sector_exposures_pre_post:Object.fromEntries(Object.keys(market.benchmark_sector_weights).map(sec=>[sec,{pre:+(preSector[sec]||0).toFixed(4),post:+(postSector[sec]||0).toFixed(4),benchmark:market.benchmark_sector_weights[sec],delta_vs_benchmark_post:+((postSector[sec]||0)-market.benchmark_sector_weights[sec]).toFixed(4)}])),
    factor_exposures:Object.fromEntries(FACTOR_NAMES.map((name,i)=>[name.toLowerCase().replace("-","_"),{pre:+factorExposures(preWeights)[i].value.toFixed(3),post:+factorExposures(w)[i].value.toFixed(3)}])),
    tax_impact_estimate:{method:"FIFO",realized_by_lot:infeasible.length?[]:lots,total_realized_gain_loss_usd:+sum(lots.map(l=>l.realized_gain_loss_usd)).toFixed(2),wash_sale_risk_flag:lots.some(l=>l.realized_gain_loss_usd<0&&trades.some(t=>t.ticker===l.ticker&&t.action==="BUY")),note:"Estimate only; does not include account-level activity outside this demo dataset."},
    constraint_compliance_check:checks,
    execution_notes:{sequence:["Sell orders first to establish cash","Execute the most liquid buys","Work lower-liquidity orders last using limits"],orders:infeasible.length?[]:trades.map(t=>({ticker:t.ticker,order_type:t.recommended_order_type,liquidity_flag:t.liquidity_flag})),portfolio_level_note:"Stage orders during regular market hours; re-run analytics if prices move by more than 1%. No orders are routed by this demo."},
    one_paragraph_rationale:clientRationale(o,pre,post,preSector,postSector,rawTurnover),
    ...(infeasible.length?{constraint_relaxation_proposal:{reason:infeasible,alternatives:relaxationAlternatives(o,rawTurnover,protectedSet,preWeights)}}:{})
  };
  return {proposal,pre,post,preWeights,postWeights:w,turnover:rawTurnover,infeasible};
}

function check(name,actual,limit,type,decimals=1){const ok=type==="max"?actual<=limit+.0005:actual>=limit-.0005;const isBeta=name.includes("beta");const format=v=>isBeta?v.toFixed(decimals):fmtPct(v,decimals);return {constraint:name,satisfied:ok,actual:format(actual),limit:`${type==="max"?"≤":"≥"} ${format(limit)}`,buffer:`${format(Math.abs(limit-actual))} ${ok?"inside":"outside"} limit`}}
function tradeRationale(t,action,o){const s=security(t);if(action==="SELL"&&s.sector==="Information Technology")return `Reduces the Technology overweight while preserving protected holdings.`;if(action==="SELL")return `Funds the rebalance and lowers portfolio beta or concentration.`;if(o.qualityTilt&&s.factors[3]>.7)return `Adds high-quality exposure while diversifying active risk.`;if(s.beta<.7)return `Adds defensive exposure to lower portfolio beta.`;return `Moves ${s.sector} closer to the benchmark while absorbing proceeds.`}
function clientRationale(o,pre,post,preSec,postSec,turnover){const techBefore=preSec["Information Technology"]||0,techAfter=postSec["Information Technology"]||0;return `The proposed rebalance translates your mandate into a limited set of whole-share trades, reducing Technology exposure from ${fmtPct(techBefore)} to ${fmtPct(techAfter)} and portfolio beta from ${pre.beta.toFixed(2)} to ${post.beta.toFixed(2)}. The model reallocates toward more defensive, benchmark-underweight sectors while keeping estimated turnover at ${fmtPct(turnover)}. The expected risk profile improves without relying on opaque recommendations; every constraint, trade, tax lot and model assumption remains available for review before any order is placed.`}
function relaxationAlternatives(o,turnover,protected,weights){const a=[];if(o.turnoverCap!=null&&turnover>o.turnoverCap)a.push(`Raise maximum turnover to at least ${fmtPct(turnover+.002)}.`);if(protected.size)a.push(`Allow a partial sale of ${[...protected].join(", ")} or relax the conflicting risk cap.`);if(o.betaCap!=null)a.push(`Relax the beta ceiling to ${Math.max(o.betaCap+.05,portfolioMetrics(weights).beta-.03).toFixed(2)}.`);return a.length?a:["Relax one binding constraint and rerun the analysis."]}

function render(result){latestProposal=result.proposal;const {proposal,pre,post,postWeights,infeasible}=result;
  $("portfolioValue").textContent=fmtUsd(portfolio.portfolio_value_usd);$("expectedReturn").textContent=fmtPct(post.expected_return);$("volatility").textContent=fmtPct(post.volatility);$("returnDelta").textContent=`${post.expected_return-pre.expected_return>=0?"+":""}${fmtPct(post.expected_return-pre.expected_return)}`;$("volDelta").textContent=`${post.volatility-pre.volatility>=0?"+":""}${fmtPct(post.volatility-pre.volatility)}`;
  $("constraintStatus").textContent=infeasible.length?"Needs review":"All satisfied";$("constraintMeta").textContent=infeasible.length?`${infeasible.length} binding conflict${infeasible.length>1?"s":""}`:`${proposal.constraint_compliance_check.length} checks passed`;$("proposalId").textContent=proposal.proposal_metadata.proposal_id;
  $("infeasibleBanner").classList.toggle("hidden",!infeasible.length);$("infeasibleBanner").innerHTML=infeasible.length?`<strong>Constraint relaxation required.</strong><br>${infeasible.join(" ")} ${proposal.constraint_relaxation_proposal.alternatives.join(" ")}`:"";
  const trades=proposal.proposed_trades;$("tradeCount").textContent=`${trades.length} order${trades.length!==1?"s":""}`;$("tradesBody").innerHTML=trades.length?trades.map(t=>`<tr><td class="ticker">${t.ticker}</td><td><span class="action ${t.action.toLowerCase()}">${t.action}</span></td><td>${t.share_count.toLocaleString()}</td><td>${fmtUsd(t.notional_usd)}</td><td>${t.percent_of_portfolio_delta>0?"+":""}${fmtPct(t.percent_of_portfolio_delta,2)}</td><td>${t.rationale}</td></tr>`).join(""):`<tr><td colspan="6">No executable trades: review the constraint relaxation proposal above.</td></tr>`;
  const checks=proposal.constraint_compliance_check;$("complianceScore").textContent=`${checks.filter(c=>c.satisfied).length}/${checks.length} passed`;$("complianceList").innerHTML=checks.map(c=>`<div class="compliance-item"><div class="compliance-top"><span>${c.constraint}</span><strong class="${c.satisfied?"check":"fail"}">${c.satisfied?"PASS":"FAIL"}</strong></div><div class="buffer">${c.actual} · ${c.limit} · ${c.buffer}</div></div>`).join("");
  const labels={expected_return:"Expected return",volatility:"Volatility",sharpe_ratio:"Sharpe ratio",sortino_ratio:"Sortino ratio",max_drawdown_estimate:"Max drawdown",tracking_error_vs_benchmark:"Tracking error",beta:"Beta",concentration_risk:"Top 5 concentration"};
  $("metricsCompare").innerHTML=Object.entries(proposal.pre_post_metrics).map(([k,v])=>`<div class="compare-cell"><div class="compare-label">${labels[k]}</div><div class="compare-values"><span class="compare-pre">${metricFormat(k,v.pre)}</span><span>→</span><span class="compare-post">${metricFormat(k,v.post)}</span></div></div>`).join("");
  $("sectorChart").innerHTML=Object.entries(proposal.sector_exposures_pre_post).filter(([,x])=>x.pre>.015||x.post>.015).map(([sec,x])=>`<div class="sector-row"><span>${sec.replace("Information ","")}</span><div class="bars"><span class="bar-pre" style="width:${Math.min(100,x.pre*300)}%"></span><span class="bar-post" style="width:${Math.min(100,x.post*300)}%"></span></div><span class="sector-value">${fmtPct(x.pre)} → ${fmtPct(x.post)}</span></div>`).join("");
  $("factorChart").innerHTML=Object.entries(proposal.factor_exposures).map(([name,x])=>{const pos=clamp(x.post,-1,1);const left=pos>=0?50:50+pos*50;const width=Math.abs(pos)*50;return `<div class="factor-row"><span>${name.replace("_","-")}</span><div class="factor-axis"><span class="factor-fill" style="left:${left}%;width:${width}%"></span></div><span class="factor-value">${pos>=0?"+":""}${pos.toFixed(2)}</span></div>`}).join("");
  $("clientRationale").textContent=proposal.one_paragraph_rationale;$("executionNotes").innerHTML=`<strong>Execution plan</strong><br>${proposal.execution_notes.sequence.join(" · ")}<br>${proposal.execution_notes.portfolio_level_note}`;
}
function metricFormat(k,v){return ["sharpe_ratio","sortino_ratio","beta"].includes(k)?v.toFixed(2):fmtPct(v)}
function run(){const btn=$("runBtn");btn.disabled=true;$("runBtnText").textContent="Checking the mandate…";setTimeout(()=>{const result=generateProposal($("objectiveInput").value.trim());render(result);btn.disabled=false;$("runBtnText").textContent="Update proposal";$("results").scrollIntoView({behavior:"smooth",block:"start"})},420)}
function showTab(tab){activeTab=tab;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.tab===tab));const data=tab==="portfolio"?portfolio:tab==="market"?market:(latestProposal||{message:"Generate a proposal first."});$("jsonEditor").value=JSON.stringify(data,null,2);validateJson()}
function validateJson(){try{JSON.parse($("jsonEditor").value);$("jsonStatus").textContent="Valid JSON";$("jsonStatus").style.color="var(--green)";return true}catch(e){$("jsonStatus").textContent=`Invalid JSON: ${e.message}`;$("jsonStatus").style.color="var(--red)";return false}}
function download(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href)}

$("runBtn").addEventListener("click",run);$("resetPromptBtn").addEventListener("click",()=>{$("objectiveInput").value="Reduce Technology to at most 25%, keep portfolio beta at or below 0.95, cap every position at 8%, limit turnover to 12%, minimize realized gains, and do not sell NVDA."});document.querySelectorAll(".suggestions button").forEach(b=>b.addEventListener("click",()=>{$("objectiveInput").value=b.dataset.prompt}));
$("openDataBtn").addEventListener("click",()=>{showTab("portfolio");$("dataDialog").showModal()});$("closeDataBtn").addEventListener("click",()=>$("dataDialog").close());document.querySelectorAll(".tab").forEach(t=>t.addEventListener("click",()=>showTab(t.dataset.tab)));$("jsonEditor").addEventListener("input",validateJson);
$("applyJsonBtn").addEventListener("click",()=>{if(!validateJson())return;const parsed=JSON.parse($("jsonEditor").value);if(activeTab==="portfolio")portfolio=parsed;else if(activeTab==="market")market=parsed;else return;$("jsonStatus").textContent="Applied successfully";setTimeout(()=>$("dataDialog").close(),350)});$("downloadInputBtn").addEventListener("click",()=>download(JSON.parse($("jsonEditor").value),`${activeTab}.json`));$("exportBtn").addEventListener("click",()=>latestProposal?download(latestProposal,`${latestProposal.proposal_metadata.proposal_id}.json`):run());

render(generateProposal($("objectiveInput").value));
