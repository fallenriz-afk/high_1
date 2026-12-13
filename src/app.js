"use strict";
(() => {
const C = Credit;
const D = C.data;
const screen = document.querySelector("#screen");
const modal = document.querySelector("#modal");
const key = "my-credit-192-v1";
const labels = {start:"학교 유형 선택",career:"관심 직업 입력",major:"희망 학과 탐색",voc:"전공 학과 선택",jobs:"직업과 진로 탐색",certs:"자격증 탐색",browse:"과목 탐색",design:"학기별 설계",check:"학점 확인",result:"설계서 미리보기"};
const common = ["browse","design","check","result"];
const routes = () => ["start",...(plan.schoolType === "vocational" ? ["voc","jobs","certs"] : ["career","major"]),...common];
const timeOptions = ["미정","1학년","2학년","3학년","졸업 이후"];
const disclaimer = "모의 설계용 · 실제 개설 과목 및 학점은 진학 학교에서 확인";
let plan = C.newPlan();
let step = "start";
let semester = 1;
let filters = {q:"",group:"",type:"",recommended:false,basket:false};
let noticeTimer;
let opener;
const e = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const btn = (action,label,config={}) => `<button type="button" data-action="${action}"${config.id === undefined ? "" : ` data-id="${e(config.id)}"`}${config.class ? ` class="${config.class}"` : ""}${config.pressed === undefined ? "" : ` aria-pressed="${config.pressed}"`}${config.disabled ? " disabled" : ""}${config.aria ? ` aria-label="${e(config.aria)}"` : ""}>${label}</button>`;
const intro = (title,desc,options={}) => `<section class="intro${options.center ? " center" : ""}">${options.eyebrow ? `<span class="eyebrow">${options.eyebrow}</span>` : ""}<h1>${title}</h1><p>${desc}</p></section>`;
const colors = type => `--bg:${D.types[type][1]};--ink:${D.types[type][2]}`;
const badge = type => `<span class="badge type" style="${colors(type)}">${D.types[type][0]}</span>`;
const legend = () => `<div class="legend" aria-label="과목 유형 범례">${Object.keys(D.types).map(badge).join("")}</div>`;
const external = (url,label) => {
  let endpoint;
  try { endpoint = new URL(url); } catch { return e(label); }
  if (endpoint.protocol !== "https:" || !["www.moe.go.kr","www.hscredit.kr","www.q-net.or.kr","www.kca.kr","www.komir.or.kr","license.korcham.net","www.career.go.kr","info.career.go.kr","www.ice.go.kr","www.data.go.kr","www.hifive.go.kr","onmadang.or.kr"].includes(endpoint.hostname)) return e(label);
  return `<a class="official" href="${e(endpoint.href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${e(label)} ↗</a>`;
};
function notify(message) {
  document.querySelector("#notice").textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => document.querySelector("#notice").textContent = "",4300);
}
let resetReference = false;
try {
  const saved = JSON.parse(sessionStorage.getItem(key) || "null");
  if (saved?.plan.schemaVersion === 1
    && ["","general","vocational"].includes(saved.plan.schoolType)
    && Array.isArray(saved.plan.assignments) && Array.isArray(saved.plan.activityCreditsBySemester)
    && Array.isArray(saved.plan.basket) && Array.isArray(saved.plan.universityMajorIds)
    && saved.plan.certificateGoals) {
    plan = saved.plan;
    if (plan.profileId === "simulation" || C.referenceFor(plan)) {
      step = saved.step === "reflect" ? "result" : routes().includes(saved.step) ? saved.step : "start";
      semester = Number.isInteger(saved.semester) && saved.semester >= 1 && saved.semester <= 6 ? saved.semester : 1;
    } else {
      const base = C.setProfile(plan,plan.schoolType,plan.vocationalMajorId);
      plan = {...plan,profileId:base.profileId,schoolChoices:{},basket:[],assignments:base.assignments,activityCreditsBySemester:base.activityCreditsBySemester};
      step = plan.schoolType === "vocational" ? "voc" : "start";
      resetReference = true;
      notify("이전에 선택한 편제가 삭제됐어요. 학교 편제를 다시 골라 주세요.");
    }
  }
} catch { notify("이전 설계를 불러오지 못했어요. 새 설계를 시작합니다."); }
let storageWarning = false;
function save() {
  try { sessionStorage.setItem(key, JSON.stringify({plan:{...plan,updatedAt:new Date().toISOString()},step,semester})); }
  catch {
    if (!storageWarning) notify("이 탭에서만 설계를 유지할 수 있어요. 새로고침하면 내용이 사라질 수 있어요.");
    storageWarning = true;
  }
}
function go(next) {
  if (next === "result" && planBlockers(C.validate(plan)).length) return;
  step = next;
  save();
  render();
  window.scrollTo(0,0);
  screen.focus({preventScroll:true});
}
function openDialog(title,body) {
  opener = document.activeElement;
  modal.innerHTML = `<h2 id="modal-title">${title}</h2>${body}`;
  modal.showModal();
  modal.querySelector("button")?.focus();
}
modal.addEventListener("close",() => {
  if (opener?.isConnected) opener.focus();
  else screen.focus({preventScroll:true});
});
modal.addEventListener("keydown",event => {
  if (event.key !== "Tab") return;
  const items = [...modal.querySelectorAll("button:not(:disabled), a[href], select, summary")].filter(item => item.getClientRects().length);
  if (!items.length) return;
  const first = items[0];
  const last = items.at(-1);
  if (event.shiftKey && document.activeElement === first) {event.preventDefault();last.focus();}
  if (!event.shiftKey && document.activeElement === last) {event.preventDefault();first.focus();}
});
function confirmChange(title,message,action,id) {
  openDialog(title,`<p>${message}</p><div class="actions">${btn("close","취소")}${btn(action,"확인",{class:"primary",id})}</div>`);
}
const labelOption = (id,label,current) => `<option value="${e(id)}"${id===current ? " selected" : ""}>${e(label)}</option>`;
function start() {
  const cards = [
    ["general","일반고","관심 직업에서 대학 학과를 탐색하고<br>진로에 맞춰 고등학교 과목을 골라요.","▤","직업 · 대학 학과 탐색"],
    ["vocational","마이스터고·특성화고","관심 있는 고교 학과를 고르고<br>관련 직업과 자격증을 함께 탐색해요.","⚙","고교 전공 · 자격증 탐색"]
  ];
  return intro("어떤 고등학교를 생각하고 있나요?","학교 유형을 선택하고 나만의 3년 학업 계획을 만들어 보세요.",{center:true,eyebrow:"2027학년도 입학생"})
    + `<div class="grid start-grid">${cards.map(([id,name,desc,icon,action])=>btn("school",
      `<span class="art" aria-hidden="true"><i class="orbit"></i><i class="orbit two"></i><i class="glyph"><span>${icon}</span></i><i class="spark">✦</i><i class="spark second">✧</i></span>
      <span class="route-body"><span class="radio" aria-hidden="true">✓</span><strong class="route-title">${name}</strong><span class="route-copy">${desc}</span><span class="route-action">${action}<b aria-hidden="true">→</b></span></span>`,
      {id,class:`route ${id==="general"?"general":"special"}`,pressed:plan.schoolType===id})).join("")}</div>
      <p class="start-note">가상 학교 모의 설계 · 실제 학교 편제는 2027학년도 자료 확보 후 적용할 수 있어요.</p>`;
}
const matchLabels = {exact:"직업명·별칭 일치",similar:"유사 직업명",group:"같은 직무 분야"};
const careerGroupNames = Object.fromEntries(D.careerGroups.map(group=>[group.id,group.name]));
function matchedJobs(matches,selectedId,action) {
  return `<div class="grid">${matches.map(item=>btn(action,
    `<span class="badge">${matchLabels[item.match]}</span><strong>${e(item.name)}</strong><small>${e(item.groups.map(id=>careerGroupNames[id]).join(" · "))}${item.desc?"<br>"+e(item.desc):""}</small>`,
    {id:item.id,class:"choice",pressed:selectedId===item.id})).join("")}</div>`;
}
function noCareerMatch() {
  if (!plan.careerText.trim()) return "";
  const query = e(plan.careerText.trim());
  return `<p class="banner">‘${query}’와 연결할 직업을 찾지 못했어요. ‘전기 설비’, ‘동물 돌봄’, ‘영상 편집’처럼 직무 분야나 하는 일을 입력해 보세요.</p>`;
}
function jobCatalogResults() {
  if (!C.normalize(plan.careerText)) return "";
  const matches = C.findCareers(plan.careerText);
  return matches.length ? matchedJobs(matches,plan.careerId,"career-pick") : noCareerMatch();
}
function career() {
  return intro("어떤 일을 해 보고 싶나요?","직업 이름이나 관심 있는 일을 입력하고, 추천 결과에서 골라 보세요.")
    + generalSchoolPicker()
    + `<section class="panel"><h2>관심 직업 검색</h2>
    <div class="filters">
      <input type="search" id="job-catalog-query" aria-label="관심 직업 검색" data-field="careerText" maxlength="120" placeholder="예: 교사, 간호사, 게임 만드는 사람" value="${e(plan.careerText)}">
      ${btn("undecided","아직 잘 모르겠어요")}
    </div>
    <div id="job-catalog-results">${jobCatalogResults()}</div>
    <p class="muted">한국고용정보원 워크넷 공개 직업분류와 앱의 진로 탐색 목록을 함께 검색해요.</p>
    <div class="actions">${external("https://www.career.go.kr/cloud/w/job/list","커리어넷 직업백과 열기")}${external("https://www.data.go.kr/data/15119096/fileData.do","워크넷 직업분류 출처")}</div></section>`;
}
function majorCard(item) {
  const pick = btn("major-pick",`<span class="badge">${item.reason?(item.keyword?"전공 키워드 일치":item.linked?"관련 학과":item.fieldSuggestion?"직무 분야 탐색":"유사 전공"):item.field}</span><strong>${e(item.name)}</strong><small>${e(item.desc || item.area || "")}${item.reason?"<br>"+e(item.keyword?item.reason:item.fieldSuggestion?"직무 분야 · "+item.reason:"연결 직업 · "+item.reason):""}</small>`,
    {id:item.id,class:"choice",pressed:plan.universityMajorIds.includes(item.id)});
  if (!item.careerNetSources?.length) return pick;
  const levels=[...new Set(item.careerNetSources.map(source=>source.level))].join(" · ");
  return `<div class="major-option">${pick}<div class="major-option-meta"><span class="meta">${levels}</span>
    ${btn("major-info","학과 정보",{id:item.id,aria:item.name+" 학과 정보"})}</div></div>`;
}
function describeMajor(id) {
  const item=D.majors.find(major=>major.id===id);
  if (!item?.careerNetSources?.length) return;
  const details=item.careerNetDetails;
  const jobs=details?.careers || D.careers.filter(job=>job.majors.includes(id)).map(job=>job.name).slice(0,6);
  const subjects=item.subjects.map(id=>C.byId[id]?.name).filter(Boolean);
  const sources=details ? [`${D.sources[details.sourceId].name} · 인쇄 ${details.printedPages}쪽 (PDF ${details.pages}쪽)`]
    : item.careerNetSources.map(source=>`${D.sources[source.sourceId].name} · PDF 목차 ${source.pages}쪽 · ${source.level}`);
  openDialog(e(item.name),`<p><span class="badge">${e(item.field)}계열</span> ${e(item.area || "")}</p>
    ${item.desc?`<p>${e(item.desc)}</p>`:""}
    ${details?.study.length?`<h3>대학에서 배우는 내용</h3><p>${e(details.study.join(" · "))}</p>`:""}
    ${jobs.length?`<h3>연결해 볼 직업</h3><p>${e(jobs.join(" · "))}</p>`:""}
    ${subjects.length?`<h3>고교 탐색 과목 예시</h3><p>${e(subjects.join(" · "))}</p>`:""}
    ${details?.activity?`<h3>탐색 활동</h3><p>${e(details.activity)}</p>`:""}
    <p class="muted">${sources.map(e).join("<br>")}</p>
    <div class="actions">${external(details?.profileUrl || D.sources[item.careerNetSources[0].sourceId].url,details?"커리어넷 학과 상세":"커리어넷 학과 목록")}${btn("close","닫기")}</div>`);
}
const catalogLimit = 18;
let majorCatalog = {query:"",field:"",limit:catalogLimit};
function majorMatchesInCatalog() {
  const query = C.normalize(majorCatalog.query);
  return D.majors.filter(item=>!majorCatalog.field || item.field===majorCatalog.field)
    .map(item=>{
      const name = C.normalize(item.name);
      const aliases = (item.aliases || []).map(C.normalize);
      const rank = !query ? 1 : name===query || aliases.includes(query) ? 4 : name.includes(query) ? 3
        : aliases.some(alias=>alias.includes(query)) ? 2 : C.normalize(item.field+" "+(item.area || "")).includes(query) ? 1 : 0;
      return {item,rank};
    }).filter(row=>row.rank>0)
    .sort((a,b)=>b.rank-a.rank || a.item.name.localeCompare(b.item.name,"ko"))
    .map(row=>row.item);
}
function majorCatalogResults() {
  const items=majorMatchesInCatalog();
  if (!items.length) return '<p class="empty" role="status">해당하는 학과가 없어요. 검색어를 줄이거나 ‘모든 계열’을 선택해 주세요.</p>';
  const visible = items.slice(0,majorCatalog.limit);
  return `<p class="muted" role="status">${items.length}개 학과 중 ${visible.length}개 표시</p>
    <div class="grid major-catalog-grid">${visible.map(majorCard).join("")}</div>
    ${visible.length<items.length?`<div class="actions">${btn("more-majors","학과 더 보기",{class:"secondary"})}</div>`:""}`;
}
function majorCatalogPanel() {
  const fields=[...new Set(D.majors.map(item=>item.field))].sort((a,b)=>a.localeCompare(b,"ko"));
  return `<section class="panel" id="all-majors" tabindex="-1"><h2>전체 학과 목록 <span class="badge">${D.majors.length}개</span></h2>
    <p class="muted">학과 이름을 검색하거나 계열을 골라 이 앱에 등록된 학과를 모두 살펴볼 수 있어요.</p>
    <div class="filters">
      <input type="search" id="major-query" aria-label="학과 이름 검색" data-major-filter="query" placeholder="예: 경영, 반도체, 간호" maxlength="100" value="${e(majorCatalog.query)}">
      <select id="major-field" aria-label="학과 계열" data-major-filter="field">${labelOption("","모든 계열",majorCatalog.field)}${fields.map(field=>labelOption(field,field,majorCatalog.field)).join("")}</select>
    </div>
    <div id="major-catalog-results">${majorCatalogResults()}</div></section>`;
}
function major() {
  const matches = C.findCareers(plan.careerText,plan.careerId);
  const direct = matches.filter(item=>item.match!=="group");
  const selectedId = matches.some(item=>item.id===plan.careerId) ? plan.careerId : direct.length===1 ? direct[0].id : "";
  const suggestions = C.careerMajors(matches,selectedId,plan.careerText);
  const chosen = D.majors.filter(item=>plan.universityMajorIds.includes(item.id));
  return intro("희망 학과를 찾아볼까요?","직업으로 추천받거나 전체 학과에서 관심 있는 곳을 최대 3개 골라 보세요.")
  + `<section class="panel"><h2>내가 고른 학과 <span class="badge">${chosen.length} / 3</span></h2><div class="chips">
    ${chosen.length?chosen.map(item=>btn("major-pick",item.name+" ×",{id:item.id,aria:item.name+" 선택 해제"})).join(""):'<span class="muted">아직 고른 학과가 없어요.</span>'}
    ${btn("show-major-catalog","전체 "+D.majors.length+"개 학과 보기")}${btn("major-clear","미결정으로 계속")}</div></section>`
  + (matches.length ? `<section class="panel"><h2>‘${e(plan.careerText.trim())}’와 가까운 직업</h2>
    <p class="muted">직업을 고르면 그 직업과 관련된 학과가 먼저 표시돼요.</p>${matchedJobs(matches,selectedId,"job-match")}</section>` : noCareerMatch())
  + (suggestions.length ? `<section class="panel"><h2>관련 학과 추천</h2>
    <p class="muted">대학별 학과명과 권장 과목은 해당 대학에서 확인하세요.</p><div class="grid">${suggestions.map(majorCard).join("")}</div></section>` : "")
  + majorCatalogPanel()
  + `<div class="actions">${external("https://www.career.go.kr/cloud/w/job/list","커리어넷에서 직업 더 찾아보기")}${external("https://www.career.go.kr/cloud/m/major/uList","커리어넷에서 대학별 학과 찾아보기")}</div>`;
}
function vocationalCareerPreview() {
  const matches = C.findCareers(plan.careerText,plan.careerId);
  if (!matches.length) return noCareerMatch();
  const direct = matches.filter(item=>item.match!=="group");
  const selected = plan.careerId || (direct.length===1 ? direct[0].id : "");
  const majors = C.careerMajors(matches,selected).slice(0,5);
  return `<section class="panel"><h2>가까운 직업</h2>${matchedJobs(matches.slice(0,6),selected,"voc-job-match")}
    <h3>관련 대학 학과</h3><div class="chips">${majors.map(item=>btn("college-example",item.name,{id:item.name,pressed:plan.collegeText===item.name})).join("")}</div></section>`;
}
const currentReference = () => C.referenceFor(plan);
const referenceLabel = "2026학년도 입학생 편제 참고 · 2027학년도 모의 설계";
function vocational() {
  const profiles = Object.entries(D.schoolProfiles).filter(([,profile])=>profile.major===plan.vocationalMajorId);
  return intro("어떤 전공을 탐색할까요?","마이스터고·특성화고에서 관심 있는 전공을 하나 선택해 주세요.")
  + `<div class="grid">${D.vocational.map(item=>btn("voc-major",
    `<span class="badge" aria-hidden="true">${item.icon}</span><strong>${item.name}</strong><small>${item.desc}</small>`,
    {id:item.id,class:"choice",pressed:plan.vocationalMajorId===item.id})).join("")}</div>
    ${profiles.length ? `<section class="panel school-plans"><h2>진학 학교 편제 선택</h2><p class="muted">${referenceLabel}</p>
    <div class="grid">${profiles.map(([id,profile])=>btn("school-plan",`<strong>${profile.school}</strong><small>${profile.department}</small>`,{id,class:"choice",pressed:plan.profileId===id})).join("")}
    ${btn("school-plan","가상 학교에서 자유 설계",{id:"simulation",class:"choice",pressed:plan.profileId==="simulation"})}</div></section>` : ""}
    <p class="start-note">직업교육 중심 특성화고 기본형 · 교육감 지정 예외 학교는 별도 확인 필요</p>`;
}
const currentMajor = () => D.vocational.find(item=>item.id===plan.vocationalMajorId);
function vocationalGuide(guide) {
  const reference=currentReference();
  const school=guide.school?.id===plan.profileId ? guide.school : null;
  const selectable=new Set(reference?.choices.flatMap(group=>group.options.flatMap(option=>option.courses)) || []);
  const courseBlock=names=>{
    if (!reference) return `<p class="muted">관련 과목 예시 · ${names.map(e).join(" · ")}</p>`;
    const courses=reference.courses.filter(course=>names.includes(course.name));
    if (!courses.length) return "";
    const grouped=new Map();
    for (const course of courses) {
      const entry=grouped.get(course.name) || {terms:new Set(),selectable:true};
      for (const [index,credit] of course.credits.entries()) if (credit) entry.terms.add(index);
      entry.selectable &&= selectable.has(course.id);
      grouped.set(course.name,entry);
    }
    return `<ul class="guide-courses">${[...grouped.entries()].map(([name,entry])=>`<li><strong>${e(name)}</strong> <span class="muted">${[...entry.terms].sort((a,b)=>a-b).map(i=>C.semesters[i]).join(" · ")}${entry.selectable?" · 선택 후보":""}</span></li>`).join("")}</ul>`;
  };
  const schoolLabel=reference?`${reference.school} · ${reference.department}`:"";
  return `<p>${e(guide.intro)}</p>
    ${reference?`<p class="muted">${e(schoolLabel)} · 2026학년도 입학생 참고 편제</p>`:""}
    ${school?`<p>${e(school.text)}</p>`:""}
    <h3>배우는 내용과 관련 과목</h3>
    <div class="guide-grid">${guide.tracks.map(([title,desc,names])=>`<section class="guide-track"><h4>${e(title)}</h4><p>${e(desc)}</p>${courseBlock(names)}</section>`).join("")}</div>
    <h3>진출 직업과 대학 학과 예시</h3>
    <p>${guide.jobs.map(e).join(" · ")}</p>
    <p class="muted">${guide.majorIds.map(id=>e(D.majors.find(item=>item.id===id)?.name)).join(" · ")}</p>
    <h3>입학 전 해 볼 활동</h3><p>${e(guide.project)}</p>
    <div class="actions">${external(guide.url,"커리어넷 고등학교 학과 안내 · "+guide.title)}
    ${guide.support?external(guide.support.url,guide.support.name):""}
    ${school?external(school.url,"한강미디어고 학과 소개 · 하이파이브"):""}</div>`;
}
function jobs() {
  const item = currentMajor();
  return intro("졸업 후 어떤 길을 생각하고 있나요?",`${item.name} 관련 직업을 살펴보고 관심 있는 진로를 기록해 보세요.`)
  + `<section class="panel" id="voc-guide"><h2>${e(currentReference()?.department || item.name)} 전공 안내</h2>${vocationalGuide(item.guide)}</section>
  <section class="panel"><h2>관련 직업 탐색 후보</h2><div class="chips">${[...new Set([...item.jobs,...item.guide.jobs])].map(name=>btn("example",name,{id:name,pressed:plan.careerText===name})).join("")}</div>
  <label class="stack">관심 직업<input class="wide" data-field="careerText" maxlength="120" value="${e(plan.careerText)}" placeholder="직업 이름 또는 하고 싶은 일"></label>
  <label class="stack">졸업 후 진로<select data-field="postSchoolGoal">${["","취업","대학 진학","선취업 후진학","미결정"].map(goal=>labelOption(goal,goal||"선택해 주세요",plan.postSchoolGoal)).join("")}</select></label>
  ${(plan.collegeText || ["대학 진학","선취업 후진학"].includes(plan.postSchoolGoal)) ? `<label class="stack">희망 대학 학과<input class="wide" data-field="collegeText" maxlength="120" value="${e(plan.collegeText)}" placeholder="${item.college}"></label>${btn("college-example",`탐색 후보 · ${item.college}`,{id:item.college})}` : ""}</section><div id="voc-career-preview">${vocationalCareerPreview()}</div>`;
}
let certQuery="";
const legacyGoals=()=>D.certificates.filter(cert=>Object.hasOwn(plan.certificateGoals,cert.id) && !C.craftCatalog.some(item=>item.id===cert.id));
function certRows(items) {
  return items.map(({cert,reason})=>{
    const selected=Object.hasOwn(plan.certificateGoals,cert.id);
    return `<div class="cert-row"><div><strong>${e(cert.name)}</strong><small>${e(reason || cert.field || "기존 목표")}</small>${cert.related?`<small>연계 과목 · ${e(cert.related)}</small>`:""}</div>
      ${btn("cert-info","자격증 설명",{id:cert.id,aria:cert.name+" 설명 보기"})}
      ${btn("cert-pick",selected?"목표에서 빼기":"목표로 선택",{id:cert.id,pressed:selected})}
      ${selected?`<label>희망 취득 시기 <select data-cert="${e(cert.id)}">${timeOptions.map(time=>labelOption(time,time,plan.certificateGoals[cert.id])).join("")}</select></label>`:""}</div>`;
  }).join("");
}
function certList() {
  const query=C.normalize(certQuery);
  const results=C.craftCatalog.filter(cert=>C.normalize(cert.name+" "+cert.field).includes(query));
  return `<p class="muted">${results.length}개 종목</p>${results.length?certRows(results.map(cert=>({cert}))):"<p>검색 결과가 없어요. 종목명이나 직무분야를 짧게 입력해 보세요.</p>"}`;
}
function certs() {
  const recommended=C.craftRecommendations(plan);
  const selected=[...C.craftCatalog.filter(cert=>Object.hasOwn(plan.certificateGoals,cert.id)),...legacyGoals()];
  return intro("어떤 기능사를 준비하고 싶나요?","관심 있는 자격을 목표로 선택하고 희망 취득 시기를 정해 보세요.")
    + `<section class="panel"><h2>진로 연계 추천</h2>${recommended.length?certRows(recommended):"<p>현재 진로와 직접 연결되는 기능사를 찾지 못했어요. 아래 전체 목록에서 관심 분야를 살펴보세요.</p>"}</section>
    ${selected.length?`<section class="panel"><h2>선택한 목표 · ${selected.length}개</h2>${certRows(selected.map(cert=>({cert})))}</section>`:""}
    <section class="panel"><h2>전체 기능사</h2><label class="stack">종목명 또는 직무분야<input class="wide" type="search" data-cert-query="1" value="${e(certQuery)}" placeholder="예: 전기, 미용, 제과"></label>
    <p class="muted">2026년 기준 · ${external("https://www.q-net.or.kr/crf005.do?jobSearch=N","큐넷 종목별 안내")} · ${external("https://www.kca.kr/contentsView.do?pageId=www25","방송·통신 자격 안내")} · ${external("https://www.komir.or.kr/kor/contents/198","광업자원 자격 안내")}</p>
    <div id="cert-list">${certList()}</div></section>`;
}
const searchItems = () => C.subjectsFor(plan);
const assigned = id => C.assignmentsFor(plan).find(item=>item.subjectId===id);
const generalSchool = () => C.generalSchoolFor(plan);
const offeringFor = id => C.schoolOffering(plan,id);
const jointCourseLink = () => external("https://onmadang.or.kr/safety/jointcurricula.html","충남 공동교육과정 안내");
const jointCourses = () => plan.jointCourses || [];
const jointPlanButton = id => btn("joint-plan","공동교육과정 계획에 담기",{id,aria:C.byId[id].name+" 공동교육과정 계획에 담기"});
function configureJointCourse(id) {
  const entry = C.jointAssignment(plan,id);
  openDialog(C.byId[id].name+" · 공동교육과정",
    `<p>실제 수강할 강좌에 맞춰 학기와 학점을 수정할 수 있어요.</p>
    <label class="stack">이수 예정 학기<select id="joint-term">${C.jointTerms(plan,id).map(term=>labelOption(String(term),C.semesters[term-1],String(entry?.semesterId ?? semester))).join("")}</select></label>
    <label class="stack">강좌 학점<input id="joint-credit" type="number" min="1" max="5" step="1" required value="${entry?.plannedCredits ?? ""}"></label>
    ${jointCourseLink()}<div class="actions">${btn("close","닫기")}${btn("joint-save","학기와 학점 반영",{id,class:"primary"})}</div>`);
}
const schoolBasis = "2026학년도 입학생 편제 참고 · 2027학년도 실제 개설 및 신청 일정은 학교에서 확인";
function generalSchoolPicker() {
  if (plan.schoolType !== "general") return "";
  const school = generalSchool();
  return `<section class="panel general-school-picker"><h2>진학 학교</h2><div class="actions" aria-label="일반고 선택">
  ${Object.entries(D.generalSchools).map(([id,item])=>btn("general-school",e(item.school),{id,pressed:plan.generalSchoolId===id})).join("")}
  ${btn("general-school","학교 미정",{id:"",pressed:!school})}</div>
  <p class="muted">${school?schoolBasis:"학교를 선택하면 편제표의 학기와 학점으로 추천해요."}</p>
  ${school?.note?`<p class="muted">${e(school.note)}</p>`:""}</section>`;
}
function schoolCourseSummary(id) {
  const offering = offeringFor(id);
  if (!offering) return "2026학년도 편제표에 없음 · 공동교육과정 확인";
  return offering.credits.flatMap((credit,index)=>credit ? [C.semesters[index]+" · "+credit+"학점"] : []).join(" / ");
}
function referenceBanner() {
  const profile=currentReference();
  return profile ? `<div class="banner"><strong>${profile.school} · ${profile.department}</strong><br>${referenceLabel}</div>` : "";
}
function schoolChoices() {
  const profile=currentReference();
  if (!profile) return "";
  return `<section class="panel school-plans" id="school-choices"><h2>편제 선택 과목</h2><p class="muted">${profile.choices.length?"과목을 고르면 편제표에 적힌 학기와 학점으로 배정돼요.":"편제에 기재된 과목이 학기별로 배정되었어요."}</p>
    ${profile.choices.map(group=>`<div class="school-choice" id="choice-${group.id}" tabindex="-1"><h3>${group.name} <span class="badge">${group.simulationLimit?"모의 선택 "+C.referencePicks(plan,group).length+" / "+group.simulationLimit:"택 1"}</span></h3>
      ${group.simulationLimit?`<p class="muted">${e(profile.notes[0])}</p>`:""}
      <div class="chips">${group.options.map(option=>{
        const courses = option.courses.map(id=>profile.courses.find(course=>course.id===id));
        return btn("plan-option",courses.map(course=>`${course.name} <span class="meta">${course.credits.reduce((a,b)=>a+b,0)}학점</span>`).join(" + "),
          {id:group.id+":"+option.id,pressed:C.referencePicks(plan,group).includes(option)});
      }).join("")}</div></div>`).join("")}</section>`;
}
function subjectCards() {
  const recommended = C.recommendations(plan);
  const q = C.normalize(filters.q);
  const items = searchItems().filter(item=>(!q||C.normalize(item.name).includes(q))
    && (!filters.group||item.group===filters.group) && (!filters.type||item.type===filters.type)
    && (!filters.recommended||recommended[item.id]) && (!filters.basket||plan.basket.includes(item.id)));
  if (!items.length) return '<p class="empty">조건에 맞는 과목이 없어요. 검색어와 필터를 바꿔 보세요.</p>';
  return items.map(item=>{
    const entry = assigned(item.id);
    const inBasket = plan.basket.includes(item.id);
    const inJoint = jointCourses().includes(item.id);
    const label = entry ? C.semesters[entry.semesterId-1]+" 배정" : inJoint ? "공동교육과정 계획에 담음" : inBasket ? "✓ 담음" : item.credits===null ? "배정 확인 필요" : "＋ 담기";
    return `<article class="subject" style="${colors(item.type)}"><div>${badge(item.type)}</div><h3>${item.name}</h3><div class="muted">${D.groups[item.group]} · ${generalSchool()?schoolCourseSummary(item.id):item.credits===null?"학점 정보 확인 중":item.credits+"학점 (모의)"}
    ${recommended[item.id]?"<br>★ 진로 연계 탐색 후보":""}${item.profileId?`<br>${C.semesters[item.semesterId-1]} · ${entry?"배정됨":"선택 후보"}`:entry&&item.defaultSemester?"<br>모의 편성 기본 과목":""}</div>
    <p class="subject-description">${e(C.courseDescription(item))}</p>
    <div class="actions">${btn("info","ⓘ 설명",{id:item.id,aria:item.name+" 설명"})}${item.profileId?"":btn("basket",label,{id:item.id,pressed:inBasket||inJoint,disabled:!!entry||inJoint||item.credits===null})}</div></article>`;
  }).join("");
}
function basketPanel(canAssign) {
  return `<aside class="panel side"><div class="basket-heading"><h2>장바구니 <span class="badge">${plan.basket.length}</span></h2>
  ${plan.basket.length?btn("basket-clear-prompt","비우기",{aria:"장바구니 비우기"}):""}</div><p class="muted">학기에 배정한 과목의 학점이 합계에 반영돼요.</p>
  ${canAssign && plan.basket.length ? `<div class="actions basket-distribute">${btn("distribute-preview","자동 배정 미리보기")}</div>` : ""}
  ${plan.basket.length ? `<div class="stack-list">${plan.basket.map(id=>{
    const name=C.byId[id].name;
    const joint=generalSchool()&&!offeringFor(id);
    const available=canAssign && C.placementTerms(plan,id).some(term=>term.semesterId===semester);
    const remove = btn("basket","장바구니에서 빼기",{id,aria:name+" 장바구니에서 빼기"});
    return `<div class="row basket-row${joint?" joint-basket-row":""}"><div class="basket-course"><div class="basket-course-name" title="${e(name)}">${e(name)}</div>${generalSchool()?`<div class="meta">${schoolCourseSummary(id)}</div>`:""}</div>
    ${joint?`<div class="actions">${remove}${jointPlanButton(id)}</div>`:!canAssign?remove:btn("assign","이 학기에 담기",{id,aria:name+" 이 학기에 담기",disabled:!available})}</div>`;
  }).join("")}</div>`
  : '<p class="empty">아직 담은 과목이 없어요.</p>'}
  ${jointCourses().length?`<section class="joint-course-list"><h3>공동교육과정 계획</h3><p class="muted">신청 예정 과목이에요. 강좌 개설과 신청 일정을 확인하세요.</p>
    <div class="stack-list">${jointCourses().map(id=>{
      const entry = C.jointAssignment(plan,id);
      const name = e(C.byId[id].name);
      return `<div class="row basket-row joint-basket-row"><div class="basket-course"><div class="basket-course-name" title="${name}">${name}</div><div class="meta">${entry?`${C.semesters[entry.semesterId-1]} · ${entry.plannedCredits}학점`:"학기·학점 입력 대기"}</div></div>
      <div class="actions">${btn("joint-undo","장바구니로",{id,aria:C.byId[id].name+" 장바구니로 옮기기"})}${btn("joint-config",entry?"학기·학점 수정":"학기·학점 입력",{id})}</div></div>`;
    }).join("")}</div>${jointCourseLink()}</section>`:""}</aside>`;
}
function showDistribution() {
  const {placements,remaining,external} = C.distributeBasket(plan);
  const groups = C.semesters.map((label,index) => {
    const items = placements.filter(item => item.semesterId === index+1);
    if (!items.length) return "";
    return `<section><h3>${label}</h3><ul>${items.map(item => {
      const notes = [
        ...item.after.map(id => C.byId[id].name+" 이후"),
        ...item.before.map(id => C.byId[id].name+" 이전")
      ];
      return `<li>${e(C.byId[item.subjectId].name)} · ${item.plannedCredits}학점${notes.length ? ` <small class="muted">(${e(notes.join(" · "))})</small>` : ""}</li>`;
    }).join("")}</ul></section>`;
  }).join("");
  openDialog("추천 학기 배정",`<p>${generalSchool()?"학교 편제의 개설 학기와 선택군별 과목 수를 반영했어요. 배정 후에도 편제에서 가능한 학기로 옮길 수 있어요.":"과목의 권장 학습 순서와 학기별 학점을 고려했어요. 배정 후에도 학기를 바꿀 수 있어요."}</p>
  ${groups||'<p class="empty">자동으로 배정할 수 있는 과목이 없어요.</p>'}
  ${remaining.length ? `<p class="muted">학습 순서나 선택군에서 고를 수 있는 과목 수 때문에 배정하지 못한 과목은 장바구니에 남겨요. ${e(remaining.map(id => C.byId[id].name).join(", "))}</p>` : ""}
  ${external.length ? `<section><h3>공동교육과정 확인</h3><p>학교 편제표에 없는 과목은 장바구니에 남겨요. ${e(external.map(id => C.byId[id].name).join(", "))}</p>${jointCourseLink()}</section>` : ""}
  <div class="actions">${btn("close","닫기")}${placements.length ? btn("distribute-apply",placements.length+"과목 자동 배정",{class:"primary"}) : ""}</div>`);
}
function browse() {
  const items = searchItems();
  const reference=currentReference();
  return intro("고등학교 과목을 살펴보세요",reference?"학교 편제에서 운영하는 과목을 확인하고 선택 과목을 학기에 배정하세요.":"궁금한 과목의 설명을 읽고, 듣고 싶은 과목을 장바구니에 담아 보세요.")
  + generalSchoolPicker() + referenceBanner() + schoolChoices()
  + `<div class="${reference?"":"layout"}"><section><div class="filters"><input id="query" data-filter="q" aria-label="과목 검색" placeholder="과목 이름 검색" maxlength="100" value="${e(filters.q)}">
  <select data-filter="group" aria-label="교과군">${labelOption("","모든 교과군",filters.group)}${Object.entries(D.groups).filter(([id])=>items.some(item=>item.group===id)).map(([id,name])=>labelOption(id,name,filters.group)).join("")}</select>
  <select data-filter="type" aria-label="과목 유형">${labelOption("","모든 유형",filters.type)}${Object.entries(D.types).filter(([id])=>items.some(item=>item.type===id)).map(([id,[name]])=>labelOption(id,name,filters.type)).join("")}</select>
  ${reference?"":btn("filter","★ 진로 연계",{id:"recommended",pressed:filters.recommended})+btn("filter","담은 과목",{id:"basket",pressed:filters.basket})}</div>
  ${legend()}<div id="subject-list" class="subject-grid">${subjectCards()}</div></section>${reference?"":basketPanel(false)}</div>`;
}
function describe(id) {
  const item = C.byId[id];
  const majors = C.recommendations(plan)[id];
  const sources = item.sourceIds.map(sourceId=>{
    const source = D.sources[sourceId];
    return source.url ? external(source.url,source.name) : e(source.name);
  }).join("<br>");
  const learningGuide = item.group === "voc" || item.name.startsWith("성공적인 직업 생활")
    ? external(D.sources.moe.url,"교육부 · 전문 교과 교육과정")
    : external("https://www.hscredit.kr/curriculum/subjectInfo","고교학점제 · 과목별 상세안내");
  const disabled = item.credits === null || !!assigned(id);
  const school = generalSchool();
  const joint = school && !offeringFor(id);
  const inJoint = jointCourses().includes(id);
  const inBasket = plan.basket.includes(id);
  openDialog(item.name,`<p>${badge(item.type)} <span class="badge">${school?schoolCourseSummary(id):item.credits===null?"학점 확인 필요":item.credits+"학점 (모의)"}</span></p>
  <h3>무엇을 배우나요?</h3><p>${e(C.courseDescription(item))}</p>
  ${school&&!offeringFor(id)?`<h3>공동교육과정으로 알아보기</h3><p>소속 학교에서 개설하지 않는 과목은 여러 학교가 함께 운영하는 수업에서 들을 수 있어요. 온마당과 소속 학교에서 강좌 개설 여부와 신청 기간을 확인하세요.</p>${jointCourseLink()}`:""}
  ${item.profileId?`<p class="muted">${C.semesters[item.semesterId-1]} · 2026학년도 편제 운영학점${item.note?"<br>"+e(item.note):""}</p>`:""}${majors ? `<p>★ 진로 연계 탐색 후보 · ${majors.join(", ")}</p>` : ""}<p class="muted">학습 순서 · ${D.prerequisites.filter(relation=>relation.to===id).map(relation=>C.byId[relation.from].name+" 먼저 탐색 권장").join(", ") || "확인 필요"}</p>
  <details><summary>출처와 자료 상태</summary><p>${school?e(school.source)+"<br>":""}${learningGuide}<br>${item.chapter ? e(item.chapter)+" · PRD의 과목 후보<br>" : ""}${sources}</p></details>
  <div class="actions">${btn("close","닫기")}${inJoint?btn("joint-undo","장바구니로 옮기기",{id}):item.profileId?"":btn("dialog-basket",disabled ? assigned(id)?"학기 배정됨":"배정 확인 필요" : inBasket?"장바구니에서 빼기":"과목 담기",{id,disabled,class:joint?"":"primary"})}${joint&&inBasket?jointPlanButton(id):""}</div>`);
}
function creditTotals(result) {
  return [["전체","total"],["교과","subject"],["창체","activity"]].map(([label,key]) =>
    ({label,actual:result[key],required:D.rules.target[key]}));
}
function creditShortfalls(result) {
  return [...creditTotals(result),...result.groups].filter(({actual,required})=>actual<required);
}
function planBlockers(result) {
  return result.issues.filter(issue=>issue.severity==="ERROR" || issue.ruleId==="R006");
}
function metrics(result) {
  return `<div class="metrics">${creditTotals(result).map(({label,actual,required})=>`<div class="metric"><span>${label} 계획 학점</span><strong>${actual} <small class="muted">/ ${required}</small></strong></div>`).join("")}</div>`;
}
function groupRows(result) {
  return `<div class="stack-list">${result.groups.map(group=>`<div class="row"><span>${group.label}</span><span class="badge">${group.actual} / ${group.required} · ${group.actual>=group.required?"충족":(group.required-group.actual)+" 부족"}</span></div>`).join("")}</div>`;
}
function termSubjects(index) {
  return C.assignmentsFor(plan).filter(item=>item.semesterId===index && C.byId[item.subjectId]);
}
function schoolTermChoices() {
  const school = generalSchool();
  if (!school) return "";
  const courseGroups = Object.entries(school.offerings).reduce((groups,[id,offering])=>{
    const group = offering.groups?.[semester];
    if (group) (groups[group] ??= []).push(id);
    return groups;
  },{});
  if (!Object.keys(courseGroups).length) return "";
  const recommended = C.recommendations(plan);
  return `<section class="panel school-term-choices"><h2>이 학기 선택 과목</h2>${Object.entries(courseGroups).map(([group,ids],index)=>{
    const limit = school.limits[group];
    const count = ids.filter(id=>assigned(id)?.semesterId===semester).length;
    return `<section class="school-term-group"><h3>선택군 ${index+1} <span class="badge">${count} / ${limit}과목</span></h3>
      <div class="school-term-grid">${ids.map(id=>{
        const item=C.byId[id];
        const entry=assigned(id);
        const selected=entry?.semesterId===semester;
        const label=selected?"선택 해제":entry?C.semesters[entry.semesterId-1]+" 배정됨":"선택";
        return `<div class="school-term-option"><strong>${e(item.name)}</strong>
          <span class="muted">${school.offerings[id].credits[semester-1]}학점${recommended[id]?" · ★ 진로 연계":""}</span>
          <div class="actions">${btn("school-term-pick",label,{id,pressed:selected,aria:item.name+" "+label,disabled:!selected&&(!!entry||count>=limit)})}
          ${btn("info","ⓘ",{id,aria:item.name+" 설명"})}</div></div>`;
      }).join("")}</div></section>`;
  }).join("")}</section>`;
}
function design(result) {
  const term = result.terms[semester-1];
  const reference=currentReference();
  return intro("3년의 학업 계획을 세워 보세요",reference?"편제의 기본 과목과 내가 고른 과목을 학기별로 확인하세요.":"학기를 선택하고 장바구니에 담긴 과목을 배정하세요.")
    + generalSchoolPicker() + referenceBanner() + (currentMajor()?`<div class="actions">${btn("voc-guide","전공 안내 다시 보기")}</div>`:"") + metrics(result) + (reference?`<p><span class="badge">전문 교과 ${result.groups.find(group=>group.label==="전문 교과").actual} / 80학점</span></p>`:"") + schoolChoices() + `<div class="${reference?"":"layout"}"><section>
    <div class="tabs" aria-label="학기 선택">${C.semesters.map((label,index)=>btn("semester",`${label} · ${result.terms[index].total}`,{id:index+1,pressed:semester===index+1})).join("")}</div>
    ${legend()}<section class="panel"><h2>${C.semesters[semester-1]} <span class="badge">${term.total}학점 배정</span></h2>
    <div class="stack-list">${termSubjects(semester).map(({subjectId,plannedCredits,joint})=>{
      const item = C.byId[subjectId];
      const fixed = reference || offeringFor(subjectId)?.fixed;
      const canMove = !fixed && C.placementTerms(plan,subjectId).some(term=>term.semesterId!==semester);
      return `<div class="row" id="subject-${subjectId}" tabindex="-1"><div>${badge(item.type)} <strong>${item.name}</strong> · ${plannedCredits}학점
      ${joint?'<div class="meta">공동교육과정 · 이수 예정</div>':fixed?'<div class="meta">학교 지정 과목 · 편제 학기 고정</div>':item.defaultSemester?'<div class="meta">모의 편성 기본 과목</div>':""}</div><div class="actions">
      ${btn("info","ⓘ",{id:subjectId,aria:item.name+" 설명"})}${joint?btn("joint-config","학기·학점 수정",{id:subjectId}):canMove?btn("move","옮기기",{id:subjectId,aria:item.name+" 옮기기"}):""}${joint?btn("joint-undo","장바구니로",{id:subjectId}):fixed?"":btn("remove","삭제",{id:subjectId,aria:item.name+" 삭제"})}</div></div>`;
    }).join("")}
    <div class="row">${badge("ACTIVITY")}<span>${term.activity}학점 · 모의 배당</span></div></div></section>
    ${schoolTermChoices()}
    <details class="panel"><summary>교과군별 학점 확인</summary>${groupRows(result)}${plan.schoolType==="general"?`<p>국어·수학·영어 합계 ${result.kme}학점</p>`:""}</details>
    </section>${reference?"":basketPanel(true)}</div>`;
}
function check(result) {
  const shortfalls = creditShortfalls(result);
  const fixes = planBlockers(result).filter(issue=>!["R002","R003","R004","R005"].includes(issue.ruleId)
    && !(issue.ruleId==="R007"&&issue.group==="voc"));
  return intro("계획 학점을 확인해 보세요","전체 학점과 교과군별 계획 학점을 살펴보세요.")
    + referenceBanner() + metrics(result)
    + (shortfalls.length ? `<p class="banner" id="credit-shortfall">최소 학점을 모두 채우면 설계서를 볼 수 있어요.<br>${shortfalls.map(({label,actual,required})=>`${label} ${required-actual}학점 부족`).join(" · ")}</p>` : "")
    + (fixes.length ? `<div class="banner" id="plan-blockers"><strong>설계서를 보기 전에 배정을 수정해 주세요.</strong><ul>${fixes.map(issue=>`<li>${e(issue.message)}</li>`).join("")}</ul>${btn("goto","학기별 설계로 돌아가기",{id:"design"})}</div>` : "")
    + `<section class="panel"><h2>교과군별 최소 학점</h2>${groupRows(result)}
    ${plan.schoolType==="general"?`<p class="muted">국어·수학·영어 합계 ${result.kme}학점 · 현재 계획의 상한 ${result.kmeLimit}학점</p>`:""}</section>`;
}
function certificateLines() {
  return [...C.craftCatalog,...legacyGoals()].filter(item=>Object.hasOwn(plan.certificateGoals,item.id)).map(item=>item.name+" · "+plan.certificateGoals[item.id]);
}
function report(result) {
  const title = currentMajor() ? "나의 진로·학업·자격 취득 설계서" : "나의 진로·학업 설계서";
  const college = currentMajor() ? plan.collegeText
    : D.majors.filter(item=>plan.universityMajorIds.includes(item.id)).map(item=>item.name).join(", ");
  const career = D.careers.find(item=>item.id===plan.careerId)?.name || plan.careerText;
  const profile=currentReference();
  const school=generalSchool();
  return { title, disclaimer, basis:profile?referenceLabel:school?schoolBasis:"가상 학교 모의 검증", draft:result.draft, status:result.status, name:plan.name,
    lines:[[`입학 연도`,`${plan.entryYear}학년도`],
      ["학교 유형",currentMajor()?(profile?.schoolKind || (profile?"특성화고":"마이스터고·특성화고"))+` · ${currentMajor().name}`:"일반고"],
      ...(profile?[["참고 학교·학과",profile.school+" · "+profile.department],["편제 출처",profile.source]]:[]),
      ...(profile?.choices.some(group=>group.simulationLimit)?[["전공 선택 모의 배정 근거",profile.notes[0]]]:[]),
      ...(school?[["진학 학교",school.school],["편제 출처",school.source]]:[]),
      ["희망 직업",career||"미정"],["희망 대학 학과",college||"미정"],
      ...(currentMajor()?[["졸업 후 진로",plan.postSchoolGoal||"미정"]]:[])],
    credits:result, terms:C.semesters.map((title,index)=>({title,items:termSubjects(index+1).map(item=>{
      const subject=C.byId[item.subjectId];
      return {...subject,name:subject.name+(item.joint?" (공동교육과정)":""),credits:item.plannedCredits};
    }),...result.terms[index]})),
    cert:currentMajor() ? certificateLines() : null,
    story:C.careerStory(plan,career,college),
    version:D.rules.version, date:D.rules.checkedAt, types:D.types};
}
function preview(result) {
  const output = report(result);
  return `<article class="preview"><div class="no-print">${intro(output.title,"설계를 다시 확인하고 이미지로 저장하세요.")}</div><h1 class="print-only">${output.title}</h1>
    <p class="banner">${output.basis}</p>
    <div class="actions no-print">${btn("pdf","PDF 저장",{class:"primary"})}${btn("print","인쇄")}${btn("goto","과목 배정 수정",{id:"design"})}</div>
    <section class="panel"><h2>나의 진로 계획</h2><label class="stack no-print">이름 (선택)<input data-field="name" maxlength="40" value="${e(plan.name)}" autocomplete="off"></label>
    <p class="print-only" id="print-student-name">${output.name?`이름 · ${e(output.name)}`:""}</p><p>${output.lines.map(([key,value])=>`${key} · ${e(value)}`).join("<br>")}</p></section>
    <section class="panel"><h2>과목으로 그리는 진로 이야기</h2>${output.story.length
      ? output.story.map(paragraph=>`<p>${e(paragraph)}</p>`).join("")
      : '<p class="muted">희망 직업이나 학과를 정하고 선택 과목을 배정하면 진로 이야기를 만들 수 있어요.</p>'}</section>
    ${metrics(result)}${legend()}<div class="grid">${output.terms.map(term=>`<section class="panel"><h3>${term.title} · ${term.total}학점</h3><div class="stack-list">
    ${term.items.map(item=>`<div class="row"><span>${badge(item.type)} ${item.name}</span><strong>${item.credits}학점</strong></div>`).join("")}
    <div class="row">${badge("ACTIVITY")}<strong>${term.activity}학점</strong></div></div></section>`).join("")}</div>
    <section class="panel"><h2>교과군별 학점</h2>${groupRows(result)}</section>
    ${output.cert?`<section class="panel"><h2>자격증 목표</h2><p>${e(output.cert.join("\n")||"미정")}</p></section>`:""}
    <p class="muted">${disclaimer}</p><div class="no-print">${btn("reset-prompt","새 학생 초기화")}</div></article>`;
}
const views = {start,career,major,voc:vocational,jobs,certs,browse,design,check,result:preview};
function render() {
  const result = C.validate(plan);
  const blocked = planBlockers(result).length > 0;
  if (step==="result" && blocked) {
    step="check";
    save();
  }
  const path = routes();
  const index = path.indexOf(step);
  document.body.classList.toggle("voc",plan.schoolType==="vocational");
  document.querySelector("#progress").innerHTML = `<span class="step">단계 ${index+1} / ${path.length}</span>
    <span class="progress-name">${labels[step]}</span><span class="segments" aria-hidden="true">${path.map((_,i)=>`<i class="${i===index?"now":i<index?"past":""}"></i>`).join("")}</span>`;
  const previous = index ? btn("prev","← 이전",{class:"secondary"}) : "";
  const disabled = (step==="start"&&!plan.schoolType)||(step==="voc"&&!plan.vocationalMajorId)||(step==="check"&&blocked);
  document.querySelector("#navigation").innerHTML = previous+(step==="result"?"":btn("next",step==="check"?"설계서 보기 →":"다음 단계 →",{class:"primary",disabled}));
  screen.innerHTML = views[step](result);
}
function rerender(action,id) {
  const inCatalog = document.activeElement?.closest("#major-catalog-results");
  save();
  render();
  const container = inCatalog ? document.querySelector("#major-catalog-results") : document;
  const target = [...(container || document).querySelectorAll("button[data-action]")].find(item=>item.dataset.action===action&&item.dataset.id===id&&!item.disabled);
  (target || screen).focus({preventScroll:true});
}
function changeSchool(id) {
  plan = C.setProfile(plan,id);
  semester = 1;
  filters = {q:"",group:"",type:"",recommended:false,basket:false};
  rerender("school",id);
}
function changeMajor(id) {
  plan = C.setProfile(plan,"vocational",id);
  semester = 1;
  filters = {q:"",group:"",type:"",recommended:false,basket:false};
  rerender("voc-major",id);
}
function changeReference(id) {
  plan = {...C.setProfile(plan,"vocational",plan.vocationalMajorId,id), careerText:plan.careerText,
    collegeText:plan.collegeText, postSchoolGoal:plan.postSchoolGoal, certificateGoals:plan.certificateGoals};
  semester=1;
  filters={q:"",group:"",type:"",recommended:false,basket:false};
  rerender("school-plan",id);
}
function toggleBasket(id) {
  if (currentReference()) return;
  const item = C.byId[id];
  if (!C.allowed(item,plan)||item.credits===null||assigned(id)||jointCourses().includes(id)) return;
  const exists = plan.basket.includes(id);
  plan.basket = exists ? plan.basket.filter(value=>value!==id) : [...plan.basket,id];
  notify(exists?"장바구니에서 과목을 뺐어요.":"장바구니에 과목을 담았어요.");
  rerender("basket",id);
}
function updateField(event) {
  const {dataset,value} = event.target;
  if (dataset.certQuery) {
    certQuery=value;
    document.querySelector("#cert-list").innerHTML=certList();
  } else if (dataset.majorFilter) {
    majorCatalog[dataset.majorFilter]=value;
    majorCatalog.limit=catalogLimit;
    document.querySelector("#major-catalog-results").innerHTML=majorCatalogResults();
  } else if (dataset.filter) {
    filters[dataset.filter] = value;
    document.querySelector("#subject-list").innerHTML = subjectCards();
  } else if (dataset.field) {
    plan[dataset.field] = value;
    if (dataset.field==="careerText") {
      plan.careerId = "";
      const jobResults = document.querySelector("#job-catalog-results");
      const vocPreview = document.querySelector("#voc-career-preview");
      if (jobResults) jobResults.innerHTML=jobCatalogResults();
      if (vocPreview) vocPreview.innerHTML=vocationalCareerPreview();
    }
    if (dataset.field==="name") {
      const printedName = document.querySelector("#print-student-name");
      if (printedName) printedName.textContent = value ? "이름 · "+value : "";
    }
    save();
    if (dataset.field==="postSchoolGoal") rerender();
  } else if (dataset.cert) {
    plan.certificateGoals[dataset.cert] = value;
    for (const select of document.querySelectorAll("select[data-cert]")) {
      if (select.dataset.cert===dataset.cert) select.value=value;
    }
    save();
  }
}
document.addEventListener("input",event=>{ if (event.target.matches("input,textarea")) updateField(event); });
document.addEventListener("change",event=>{ if (event.target.matches("select[data-field],select[data-filter],select[data-cert],select[data-major-filter]")) updateField(event); });
document.querySelector("#home").addEventListener("click",()=>go("start"));
document.addEventListener("click",async event=>{
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const {action,id} = button.dataset;
  const path = routes();
  const index = path.indexOf(step);
  switch(action) {
    case "prev": go(path[index-1]); break;
    case "next": go(path[index+1]); break;
    case "goto": go(id); break;
    case "close": modal.close(); break;
    case "school":
      if (plan.schoolType===id) break;
      if (plan.schoolType) confirmChange("학교 유형을 바꿀까요?","관심 직업, 선택 과목과 학기 배정, 자격증 목표를 새 학교 유형에 맞춰 다시 설정해요.","school-confirm",id);
      else changeSchool(id);
      break;
    case "school-confirm": modal.close(); changeSchool(id); break;
    case "general-school":
      if ((plan.generalSchoolId || "") === id) break;
      plan = C.setGeneralSchool(plan,id);
      rerender(action,id);
      break;
    case "voc-major":
      if (plan.vocationalMajorId===id) break;
      if (plan.vocationalMajorId) confirmChange("전공 학과를 바꿀까요?","관심 직업, 선택 과목과 학기 배정, 자격증 목표를 새 학과에 맞춰 다시 설정해요.","major-confirm",id);
      else changeMajor(id);
      break;
    case "major-confirm": modal.close(); changeMajor(id); break;
    case "school-plan":
      if (plan.profileId===id) break;
      if (currentReference() || plan.basket.length || plan.assignments.some(item=>!C.byId[item.subjectId]?.defaultSemester)) {
        confirmChange("참고 편제를 바꿀까요?","지금까지 배정한 과목과 편제 선택을 새로 시작해요.","school-plan-confirm",id);
      } else changeReference(id);
      break;
    case "school-plan-confirm": modal.close(); changeReference(id); break;
    case "plan-option": {
      const [groupId,optionId]=id.split(":");
      const group=currentReference()?.choices.find(item=>item.id===groupId);
      if (!group?.options.some(option=>option.id===optionId)) break;
      plan.schoolChoices ??= {};
      if (group.simulationLimit) {
        const ids=C.referencePicks(plan,group).map(option=>option.id);
        if (!ids.includes(optionId) && ids.length>=group.simulationLimit) {
          notify("다른 과목을 고르려면 선택한 과목을 먼저 해제해 주세요."); break;
        }
        plan.schoolChoices[groupId]=ids.includes(optionId)?ids.filter(value=>value!==optionId):[...ids,optionId];
      } else plan.schoolChoices[groupId]=optionId;
      rerender(action,id);
      notify("학기별 과목 배정을 반영했어요.");
      break;
    }
    case "example":
      plan.careerText=id; plan.careerId=""; rerender(action,id); break;
    case "undecided":
      plan.careerText=""; plan.careerId=""; go("major"); break;
    case "career-pick": {
      const job=D.careers.find(item=>item.id===id);
      if (!job) break;
      if (!C.findCareers(plan.careerText).some(candidate=>candidate.id===id)) plan.careerText=job.name;
      plan.careerId=id;
      go("major"); break;
    }
    case "voc-job-match":
    case "job-match": plan.careerId=id; rerender(action,id); break;
    case "major-info": describeMajor(id); break;
    case "voc-guide": {
      const major=currentMajor();
      if (major?.guide) openDialog(e(currentReference()?.department || major.name)+" 전공 안내",vocationalGuide(major.guide)+`<div class="actions">${btn("close","닫기")}</div>`);
      break;
    }
    case "show-major-catalog":
      document.querySelector("#all-majors").scrollIntoView({block:"start"});
      document.querySelector("#major-query").focus({preventScroll:true});
      break;
    case "more-majors": {
      const firstNew=majorCatalog.limit;
      majorCatalog.limit+=catalogLimit;
      const results=document.querySelector("#major-catalog-results");
      results.innerHTML=majorCatalogResults();
      results.querySelectorAll('[data-action="major-pick"]')[firstNew]?.focus();
      break;
    }
    case "major-clear":
      plan.universityMajorIds=[]; go("browse"); break;
    case "major-pick": {
      const previous=Object.keys(C.recommendations(plan));
      if (plan.universityMajorIds.includes(id)) plan.universityMajorIds=plan.universityMajorIds.filter(value=>value!==id);
      else if (plan.universityMajorIds.length<3) plan.universityMajorIds.push(id);
      else {notify("희망 학과는 최대 3개까지 선택할 수 있어요.");break;}
      const current=Object.keys(C.recommendations(plan));
      const added=current.filter(item=>!previous.includes(item)).length;
      const removed=previous.filter(item=>!current.includes(item)).length;
      notify("진로 연계 후보 · "+added+"개 추가, "+removed+"개 제외");
      rerender(action,id); break;
    }
    case "college-example": plan.collegeText=id; rerender(action,id); break;
    case "cert-info": {
      const cert=C.craftCatalog.find(item=>item.id===id) || legacyGoals().find(item=>item.id===id);
      if (cert) openDialog(e(cert.name),`<p>${e(cert.desc)}</p><div class="actions">${btn("close","닫기")}</div>`);
      break;
    }
    case "cert-pick":
      if (Object.hasOwn(plan.certificateGoals,id)) delete plan.certificateGoals[id];
      else plan.certificateGoals[id]="미정";
      rerender(action,id); break;
    case "filter": filters[id]=!filters[id]; rerender(action,id); break;
    case "info": describe(id); break;
    case "dialog-basket": modal.close(); toggleBasket(id); break;
    case "basket": toggleBasket(id); break;
    case "basket-clear-prompt":
      if (plan.basket.length) confirmChange("장바구니를 비울까요?",`담아 둔 과목 ${plan.basket.length}개가 장바구니에서 빠져요.`,"basket-clear");
      break;
    case "basket-clear":
      plan.basket=[];
      if (modal.open) modal.close();
      rerender();
      notify("장바구니를 비웠어요.");
      break;
    case "joint-plan": {
      if (!generalSchool() || offeringFor(id) || !plan.basket.includes(id) || jointCourses().includes(id)) break;
      const entry = C.defaultJointAssignment(plan,id,step==="design" ? semester : undefined);
      if (!entry) {
        notify("2~3학년의 공동교육과정 배정 가능 학기가 모두 찼어요.");
        break;
      }
      plan.jointCourses = [...jointCourses(),id];
      plan.jointAssignments = {...plan.jointAssignments,[id]:entry};
      plan.basket = plan.basket.filter(value=>value!==id);
      if (modal.open) modal.close();
      if (step==="design") semester=entry.semesterId;
      notify(`${C.semesters[entry.semesterId-1]}에 공동교육과정 ${entry.plannedCredits}학점을 배정했어요.`);
      rerender("joint-config",id);
      break;
    }
    case "joint-config":
      if (jointCourses().includes(id) && generalSchool() && !offeringFor(id)) configureJointCourse(id);
      break;
    case "joint-save": {
      if (!jointCourses().includes(id) || !generalSchool() || offeringFor(id)) break;
      const field=modal.querySelector("#joint-credit");
      const plannedCredits=field.valueAsNumber;
      const semesterId=Number(modal.querySelector("#joint-term").value);
      if (!field.reportValidity() || !Number.isSafeInteger(plannedCredits) || plannedCredits < 1 || plannedCredits > 5
        || !C.jointTerms(plan,id).includes(semesterId)) break;
      plan.jointAssignments={...plan.jointAssignments,[id]:{semesterId,plannedCredits}};
      if (step==="design") semester=semesterId;
      modal.close();
      notify("공동교육과정 "+plannedCredits+"학점을 모의 설계에 반영했어요.");
      rerender("joint-config",id);
      break;
    }
    case "joint-undo":
      if (!jointCourses().includes(id)) break;
      plan.jointCourses = jointCourses().filter(value=>value!==id);
      if (plan.jointAssignments) delete plan.jointAssignments[id];
      if (!plan.basket.includes(id)) plan.basket.push(id);
      if (modal.open) modal.close();
      rerender("joint-plan",id);
      break;
    case "semester": semester=Number(id); rerender(action,id); break;
    case "school-term-pick": {
      if (!offeringFor(id)?.groups?.[semester]) break;
      const entry = assigned(id);
      if (entry?.semesterId===semester) {
        plan.assignments = plan.assignments.filter(item=>item.subjectId!==id);
      } else {
        const slot = C.placementTerms(plan,id).find(term=>term.semesterId===semester);
        if (entry || !slot) break;
        plan.assignments.push({subjectId:id,semesterId:semester,plannedCredits:slot.credits});
        plan.basket = plan.basket.filter(value=>value!==id);
      }
      rerender(action,id);
      break;
    }
    case "distribute-preview": showDistribution(); break;
    case "distribute-apply": {
      const {placements} = C.distributeBasket(plan);
      if (!placements.length) break;
      const ids = new Set(placements.map(item=>item.subjectId));
      plan.assignments.push(...placements.map(({subjectId,semesterId,plannedCredits})=>({subjectId,semesterId,plannedCredits})));
      plan.basket = plan.basket.filter(id=>!ids.has(id));
      semester = Math.min(...placements.map(item=>item.semesterId));
      modal.close();
      notify(placements.length+"과목을 추천 학기에 배정했어요.");
      rerender(); screen.focus(); break;
    }
    case "assign": {
      if (currentReference() || !plan.basket.includes(id) || assigned(id) || !C.allowed(C.byId[id],plan) || C.byId[id].credits===null) break;
      const slot = C.placementTerms(plan,id).find(term=>term.semesterId===semester);
      if (!slot) break;
      plan.assignments.push({subjectId:id,semesterId:semester,plannedCredits:slot.credits});
      plan.basket=plan.basket.filter(value=>value!==id);
      notify(C.semesters[semester-1]+"에 배정했어요.");
      rerender(); document.querySelector("#subject-"+id)?.focus(); break;
    }
    case "remove":
      if (currentReference() || offeringFor(id)?.fixed) break;
      plan.assignments=plan.assignments.filter(item=>item.subjectId!==id);
      if (!plan.basket.includes(id)) plan.basket.push(id);
      notify("학기에서 빼고 장바구니로 옮겼어요.");
      rerender("assign",id); break;
    case "move":
      if (currentReference() || offeringFor(id)?.fixed) break;
      openDialog(C.byId[id].name+" 옮기기",`<label class="stack">옮길 학기<select id="move-target">${C.placementTerms(plan,id).map(({semesterId})=>labelOption(String(semesterId),C.semesters[semesterId-1],String(semester))).join("")}</select></label>
      <div class="actions">${btn("close","취소")}${btn("move-confirm","옮기기",{id,class:"primary"})}</div>`);
      break;
    case "move-confirm": {
      const target=Number(modal.querySelector("#move-target").value);
      const item=assigned(id);
      const slot=C.placementTerms(plan,id).find(term=>term.semesterId===target);
      if (currentReference() || offeringFor(id)?.fixed || !item || !slot) break;
      item.semesterId=target;
      item.plannedCredits=slot.credits;
      semester=target; modal.close(); rerender("move",id); break;
    }
    case "reset-prompt":
      confirmChange("새 학생의 설계를 시작할까요?","현재 학생의 이름과 계획이 이 기기의 앱 세션에서 삭제돼요.","reset"); break;
    case "reset":
      majorCatalog={query:"",field:"",limit:catalogLimit};
      modal.close(); plan=C.newPlan(); step="start"; semester=1;
      filters={q:"",group:"",type:"",recommended:false,basket:false};
      try {sessionStorage.removeItem(key);} catch {}
      render();window.scrollTo(0,0);screen.focus();notify("새 설계를 시작할 수 있어요."); break;
    case "print": window.print(); break;
    case "pdf":
      button.disabled=true;
      try {await CreditExport.save(report(C.validate(plan)));notify("설계서를 PDF 한 파일로 만들었어요.");}
      catch {notify("PDF를 만들지 못했어요. 잠시 후 다시 시도해 주세요.");}
      finally {button.disabled=false;}
      break;
  }
});
if ((!plan.schoolType&&step!=="start") || (plan.schoolType==="vocational"&&!currentMajor()&&!["start","voc"].includes(step))) step="start";
let filledJointAssignments = false;
for (const id of jointCourses()) {
  if (Object.hasOwn(plan.jointAssignments || {},id)) continue;
  const entry=C.defaultJointAssignment(plan,id);
  if (!entry) continue;
  plan.jointAssignments={...plan.jointAssignments,[id]:entry};
  filledJointAssignments=true;
}
if (resetReference || filledJointAssignments) save();
render();
})();
