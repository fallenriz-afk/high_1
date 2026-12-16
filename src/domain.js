"use strict";
globalThis.Credit = (() => {
  const data = globalThis.CREDIT_DATA;
  const schoolProfiles = data.schoolProfiles;
  const courseDescriptions = new Map([
    ...data.subjects.filter(subject => subject.desc).map(subject => [subject.name, subject.desc]),
    ...Object.entries(data.courseDescriptions)
  ]);
  const courseDescription = subject => courseDescriptions.get(subject.name.replace(/\s*\(기술·가정 대체\)$/, ""));
  const referenceOfferings = Object.fromEntries(Object.entries(schoolProfiles).map(([profileId,profile]) => [profileId,
    profile.courses.flatMap(course => course.credits.flatMap((credits,index) => credits ? [{
      ...course, id:`${profileId}-${course.id}-${index+1}`, courseId:course.id, profileId, credits, semesterId:index+1,
      status:"simulation", sourceIds:[profileId]
    }] : []))]));
  const referenceFor = plan => plan.schoolType === "vocational" && schoolProfiles[plan.profileId]?.major === plan.vocationalMajorId
    ? schoolProfiles[plan.profileId] : null;
  const byId = Object.assign(Object.create(null),Object.fromEntries([...data.subjects,...Object.values(referenceOfferings).flat()].map(subject => [subject.id, subject])));
  const allowed = (subject, plan) => subject && (referenceFor(plan) ? subject.profileId === plan.profileId :
    !subject.profileId && (!subject.generalOnly || plan.schoolType === "general")
    && (subject.group !== "voc" || (plan.schoolType === "vocational" && (!subject.major || subject.major === plan.vocationalMajorId))));
  const subjectsFor = plan => referenceFor(plan) ? referenceOfferings[plan.profileId] : data.subjects.filter(subject => allowed(subject,plan));
  const generalSchoolFor = plan => plan.schoolType === "general" && Object.hasOwn(data.generalSchools,plan.generalSchoolId)
    ? data.generalSchools[plan.generalSchoolId] : null;
  const schoolOffering = (plan,id) => generalSchoolFor(plan)?.offerings[id];
  function jointCreditSuggestion(plan,id) {
    if (!generalSchoolFor(plan) || !allowed(byId[id],plan) || schoolOffering(plan,id)) return null;
    const examples = data.jointCreditExamples;
    const course = examples.courses[id];
    if (course) return {credits:course[0],label:course[1]+" 공동교육과정",source:examples.source};
    const other = Object.values(data.generalSchools).find(school=>school.offerings[id]);
    const credits = [...new Set(other?.offerings[id].credits.filter(Boolean))];
    return credits.length===1 ? {credits:credits[0],label:other.school+" 2026학년도 입학생 교내 편제"} : null;
  }
  function placementTerms(plan,id,assignments = plan.assignments) {
    const school = generalSchoolFor(plan);
    if (!school) return [1,2,3,4,5,6].map(semesterId => ({semesterId,credits:byId[id].credits}));
    const offering = schoolOffering(plan,id);
    if (!offering) return [];
    return offering.credits.flatMap((credits,index) => {
      if (!credits) return [];
      const semesterId = index+1;
      const group = offering.groups?.[semesterId];
      const used = group && assignments.filter(item => item.subjectId !== id && item.semesterId === semesterId
        && school.offerings[item.subjectId]?.groups?.[semesterId] === group).length;
      return group && used >= school.limits[group] ? [] : [{semesterId,credits}];
    });
  }
  function referencePicks(plan,group) {
    const saved=plan.schoolChoices?.[group.id];
    const ids=Array.isArray(saved)?saved:[saved];
    return group.options.filter(option=>ids.includes(option.id)).slice(0,group.simulationLimit || 1);
  }
  function assignmentsFor(plan) {
    const reference = referenceFor(plan);
    if (!reference) return [...plan.assignments,...(plan.jointCourses || []).flatMap(subjectId => {
      const entry = jointAssignment(plan,subjectId);
      return entry ? [{subjectId,...entry,joint:true}] : [];
    })];
    const electiveIds = new Set(reference.choices.flatMap(group => group.options.flatMap(option => option.courses)));
    const selectedIds = new Set(reference.choices.flatMap(group =>
      referencePicks(plan,group).flatMap(option=>option.courses)));
    return referenceOfferings[plan.profileId]
      .filter(item => !electiveIds.has(item.courseId) || selectedIds.has(item.courseId))
      .map(item => ({subjectId:item.id,semesterId:item.semesterId,plannedCredits:item.credits}));
  }
  function jointAssignment(plan,id) {
    if (!generalSchoolFor(plan) || schoolOffering(plan,id) || !allowed(byId[id],plan)) return null;
    const entry = plan.jointAssignments?.[id];
    if (!entry || !Number.isInteger(entry.semesterId) || !semesters[entry.semesterId-1]
      || !Number.isSafeInteger(entry.plannedCredits) || entry.plannedCredits < 1 || entry.plannedCredits > 5) return null;
    return entry;
  }
  function jointTerms(plan,id) {
    return [1,2,3,4,5,6].filter(term=>(plan.jointCourses || [])
      .filter(other=>other!==id && jointAssignment(plan,other)?.semesterId===term).length<2);
  }
  function defaultJointAssignment(plan,id,preferredSemester) {
    if (!generalSchoolFor(plan) || !allowed(byId[id],plan) || schoolOffering(plan,id)) return null;
    const loads = validate(plan).terms;
    const available = jointTerms(plan,id).filter(term=>term>=3);
    if (!available.length) return null;
    const semesterId = available.includes(preferredSemester) ? preferredSemester
      : available.reduce((best,term)=>loads[term-1].total < loads[best-1].total ? term : best);
    return {semesterId,plannedCredits:jointCreditSuggestion(plan,id)?.credits ?? 3};
  }
  const semesters = Array.from({length:6}, (_, index) => `${Math.floor(index / 2) + 1}학년 ${index % 2 + 1}학기`);
  function newPlan() {
    return {schemaVersion:1, profileId:"simulation", generalSchoolId:"", entryYear:2027, schoolType:"", vocationalMajorId:"",
      name:"", careerText:"", careerId:"", universityMajorIds:[], collegeText:"", postSchoolGoal:"",
      basket:[], jointCourses:[], jointAssignments:{}, assignments:[], activityCreditsBySemester:[3,3,3,3,3,3], certificateGoals:{}};
  }
  function setProfile(plan, schoolType, major = "", profileId = "simulation") {
    const updated = {...plan, profileId, generalSchoolId:"", schoolChoices:{}, schoolType, vocationalMajorId:major, basket:[], jointCourses:[], jointAssignments:{}, assignments:[], certificateGoals:{},
      activityCreditsBySemester:[3,3,3,3,3,3],
      
      careerId:"", careerText:"", universityMajorIds:[], collegeText:"", postSchoolGoal:""};
    const reference = referenceFor(updated);
    if (reference) return {...updated, activityCreditsBySemester:[...reference.activity]};
    updated.profileId = "simulation";
    updated.assignments = data.subjects.filter(subject => subject.defaultSemester && allowed(subject,updated))
      .map(subject => ({subjectId:subject.id, semesterId:subject.defaultSemester, plannedCredits:subject.credits}));
    return updated;
  }
  function setGeneralSchool(plan,id) {
    if (plan.schoolType !== "general" || (id && !Object.hasOwn(data.generalSchools,id))) return plan;
    const updated = {...plan,generalSchoolId:id,assignments:[],basket:[...plan.basket],jointCourses:[],jointAssignments:{}};
    const school = generalSchoolFor(updated);
    for (const subjectId of plan.jointCourses || []) {
      (school && !schoolOffering(updated,subjectId) ? updated.jointCourses : updated.basket).push(subjectId);
      if (updated.jointCourses.includes(subjectId) && jointAssignment(plan,subjectId)) updated.jointAssignments[subjectId] = jointAssignment(plan,subjectId);
    }
    const fixed = school
      ? Object.entries(school.offerings).filter(([,offering]) => offering.fixed)
        .map(([subjectId,offering]) => ({subjectId,semesterId:offering.credits.findIndex(Boolean)+1,plannedCredits:offering.credits.find(Boolean)}))
      : setProfile(newPlan(),"general").assignments;
    updated.assignments.push(...fixed);
    const present = new Set(fixed.map(item => item.subjectId));
    for (const item of plan.assignments) {
      const {subjectId,semesterId} = item;
      if (present.has(subjectId) || !allowed(byId[subjectId],updated)) continue;
      if (schoolOffering(plan,subjectId)?.fixed || byId[subjectId].defaultSemester) continue;
      const slot = placementTerms(updated,subjectId).find(term => term.semesterId === semesterId);
      if (slot) {
        updated.assignments.push({...item,plannedCredits:slot.credits});
        present.add(subjectId);
      } else updated.basket.push(subjectId);
    }
    updated.basket = [...new Set(updated.basket)].filter(subjectId => !present.has(subjectId));
    return updated;
  }
  const suggestedSequences = [
    ["algebra","calculus","calculus2"], ["english1","english2"], ["physics","em"],
    ["bio","cell"], ["info","ai"], ["info","data"], ["stats","data"],
    ["reading","debate"], ["reading","reading-project"], ["society","social-issues"],
    ["art","art-make"], ["music","music-listen"]
  ];
  function distributeBasket(plan) {
    const placements = [], remaining = [], external = [];
    if (referenceFor(plan)) return {placements,remaining,external};
    const school = generalSchoolFor(plan);

    const scheduled = new Map(assignmentsFor(plan).map(({subjectId,semesterId}) => [subjectId,semesterId]));
    const terms = validate(plan).terms;
    const loads = terms.map(term => term.total);
    const pe = terms.map(term=>term.pe);
    const pending = new Set([...new Set(plan.basket)].filter(id => {
      const subject = byId[id];
      if (!allowed(subject,plan) || subject.status !== "simulation" || !Number.isInteger(subject.credits)
        || subject.credits <= 0 || scheduled.has(id)) return false;
      if (school && !schoolOffering(plan,id)) {
        external.push(id);
        return false;
      }
      return true;
    }));
    const relations = [
      ...suggestedSequences.flatMap(sequence => sequence.slice(1).map((to,index) => ({from:sequence[index],to}))),
      ...data.prerequisites.filter(relation => relation.approved)
    ];
    const edges = [...new Map(relations.map(edge => [edge.from+"/"+edge.to,edge])).values()];
    const incoming = id => edges.filter(edge => edge.to === id);
    const available = id => placementTerms(plan,id,[...plan.assignments,...placements]);
    function latest(id, path = new Set()) {
      if (scheduled.has(id)) return scheduled.get(id);
      if (path.has(id)) return 0;
      const next = new Set([...path,id]);
      return Math.min(Math.max(0,...available(id).map(term => term.semesterId)),...edges.filter(edge => edge.from === id && (pending.has(edge.to) || scheduled.has(edge.to)))
        .map(edge => latest(edge.to,next) - (edge.concurrent ? 0 : 1)));
    }
    while (pending.size) {
      const ready = [...pending].filter(id => incoming(id).every(edge => !pending.has(edge.from)))
        .map(id => ({id,end:latest(id)}))
        .sort((a,b) => a.end-b.end || byId[b.id].credits-byId[a.id].credits || a.id.localeCompare(b.id));
      if (!ready.length) break;
      const {id,end} = ready[0];
      pending.delete(id);
      const prior = incoming(id).filter(edge => scheduled.has(edge.from));
      const blocked = incoming(id).some(edge => remaining.includes(edge.from));
      const isPE = byId[id].group==="pe";
      const start = Math.max(school || isPE ? 1 : byId[id].defaultSemester || 3,...prior.map(edge => scheduled.get(edge.from) + (edge.concurrent ? 0 : 1)));
      const slot = available(id).filter(term => term.semesterId >= start && term.semesterId <= end)
        .sort((a,b) => (isPE ? Number(!!pe[a.semesterId-1])-Number(!!pe[b.semesterId-1]) : 0)
          || loads[a.semesterId-1]+a.credits-loads[b.semesterId-1]-b.credits || a.semesterId-b.semesterId)[0];
      if (blocked || !slot) {
        remaining.push(id);
        continue;
      }
      const {semesterId,credits} = slot;
      loads[semesterId-1] += credits;
      if (isPE) pe[semesterId-1] += credits;
      scheduled.set(id,semesterId);
      placements.push({subjectId:id,semesterId,plannedCredits:credits,
        after:prior.map(edge => edge.from), before:edges.filter(edge => edge.from === id && scheduled.has(edge.to)).map(edge => edge.to)});
    }
    return {placements,remaining:[...remaining,...pending],external};
  }
  function validate(plan, rules = data.rules, prerequisites = data.prerequisites) {
    const issues = [];
    const add = (ruleId, severity, message, extra = {}) => issues.push({ruleId,severity,message,sourceIds:["guide","moe"],...extra});
    const byGroup = Object.fromEntries(Object.keys(data.groups).map(group => [group,0]));
    const selected = new Map();
    const terms = Array.from({length:6}, () => ({subject:0,activity:0,total:0,pe:0,joint:0}));
    const usedGroups = new Map();
    const reference = referenceFor(plan);
    const school = generalSchoolFor(plan);
    for (const assignment of assignmentsFor(plan)) {
      const {subjectId, semesterId, plannedCredits} = assignment;
      const subject = byId[subjectId];
      const extra = {subjectId, semesterId};
      if (!allowed(subject,plan) || !Number.isInteger(semesterId) || semesterId < 1 || semesterId > 6
        || !Number.isInteger(plannedCredits) || plannedCredits <= 0) {
        add("R001","ERROR",`${subject?.name || "과목 ID"} · 과목, 학기 또는 학점 데이터 오류`,extra);
        continue;
      }
      if (subject.status !== "simulation" || subject.credits === null) {
        add("R014","UNKNOWN",`${subject.name} · 배정 학점이 확인되지 않았어요.`,extra);
        continue;
      }
      const expected = assignment.joint ? plannedCredits : school ? schoolOffering(plan,subjectId)?.credits[semesterId-1] : subject.credits;
      if (!expected || plannedCredits !== expected) {
        add("R007","ERROR",`${subject.name} · 편성 학기 또는 학점이 일치하지 않아요.`,{...extra,actual:plannedCredits,required:expected});
        continue;
      }
      if (selected.has(subjectId)) {
        add("R009","ERROR",`${subject.name} · 두 번 배정되었어요.`,extra);
        continue;
      }
      const group = schoolOffering(plan,subjectId)?.groups?.[semesterId];
      if (group) {
        const used = (usedGroups.get(group) || 0)+1;
        if (used > school.limits[group]) {
          add("R011","ERROR",`${semesters[semesterId-1]} · ${subject.name} 선택군의 배정 과목 수가 한도를 넘었어요.`,extra);
          continue;
        }
        usedGroups.set(group,used);
      }
      const term = terms[semesterId-1];
      if (assignment.joint && ++term.joint>2) {
        add("R015","ERROR",`${semesters[semesterId-1]} 공동교육과정이 기본 한도인 2과목을 넘었어요.`,extra);
        continue;
      }
      selected.set(subjectId,semesterId);
      term.subject += plannedCredits;
      if (subject.group==="pe") term.pe += plannedCredits;
      byGroup[subject.group] += plannedCredits;
    }
    for (const [index,term] of terms.entries()) {
      const credit = (reference?.activity || plan.activityCreditsBySemester)[index];
      if (Number.isInteger(credit) && credit >= 0) term.activity = credit;
      else add("R001","ERROR","창의적 체험활동의 학점 데이터 오류",{semesterId:index+1});
      term.total = term.subject + term.activity;
    }
    const subject = terms.reduce((sum,term) => sum + term.subject,0);
    const activity = terms.reduce((sum,term) => sum + term.activity,0);
    const total = subject + activity;
    function minimum(ruleId, label, actual, required, extra = {}) {
      if (actual < required) add(ruleId,"ERROR",`${label} ${actual}학점 / 필요 ${required}학점 · ${required - actual}학점 부족`,{actual,required,...extra});
    }
    minimum("R002","교과",subject,rules.target.subject);
    minimum("R003","창의적 체험활동",activity,rules.target.activity);
    minimum("R004","전체",total,rules.target.total);
    const groups = (rules.minimums[plan.schoolType] || []).map(([label, baseMinimum,...keys]) => {
      const required = school?.minimumOverrides?.[keys[0]] ?? baseMinimum;
      const actual = keys.reduce((sum,key) => sum + byGroup[key],0);
      minimum(keys[0] === "voc" ? "R007" : "R005",label,actual,required,{group:keys[0]});
      return {label,actual,required};
    });
    for (const common of subjectsFor(plan).filter(item => item.type === "COMMON")) {
      if (!selected.has(common.id)) {
        const alternate = /^(math|eng)/.test(common.id);
        add("R006",alternate?"UNKNOWN":"ERROR",
          `${common.name} 누락${alternate ? " · 대체 과목 적용 조건 확인 필요" : ""}`,{subjectId:common.id,semesterId:common.defaultSemester});
      }
    }
    if (school) {
      for (const [id,offering] of Object.entries(school.offerings)) {
        if (offering.fixed && byId[id].type!=="COMMON" && !selected.has(id)) {
          add("R011","ERROR",`학교 지정 과목 ‘${byId[id].name}’을 배정해 주세요.`,{subjectId:id});
        }
      }
    }
    const kme = byGroup.kor + byGroup.math + byGroup.eng;
    const kmeLimit = 81 + Math.floor(Math.max(0,subject-174)/2);
    if (plan.schoolType === "general") {
      if (kme > kmeLimit) add("R008","ERROR",`국어·수학·영어 ${kme}학점 / 상한 ${kmeLimit}학점`,{actual:kme,required:kmeLimit});
      for (const [index,term] of terms.entries()) {
        if (!term.pe) add("R012","ERROR",`${semesters[index]}에 체육 과목을 배정해 주세요.`,{semesterId:index+1});
      }
    } else if (plan.schoolType==="vocational" && terms.some(term=>!term.pe)) {
      add("R012","UNKNOWN","체육 미편성 학기의 현장실습 예외 적용 여부를 확인해 주세요.");
    }
    for (const relation of prerequisites) {
      if (!selected.has(relation.to)) continue;
      const before = selected.get(relation.from);
      const after = selected.get(relation.to);
      if (before !== undefined && (before < after || (relation.concurrent && before === after))) continue;
      const severity = !relation.approved ? "UNKNOWN" : relation.required ? "ERROR" : "ADVISORY";
      add("R010",severity,`${byId[relation.from]?.name} → ${byId[relation.to]?.name} 학습 순서 확인`,{subjectId:relation.to,semesterId:after,sourceIds:relation.sourceIds || ["guide"]});
    }
    if (reference) {
      const extra = {sourceIds:[plan.profileId]};
      for (const group of reference.choices) {
        if (!referencePicks(plan,group).length) {
          add("R011","ERROR",`${group.name} · 과목 또는 코스를 하나 선택해 주세요.`,{...extra,choiceGroup:group.id});
        }
      }
      add("R011","UNKNOWN",`${reference.school} ${reference.department} · 2026학년도 입학생 편제 참고, 2027학년도 편제 확인 필요`,extra);
      for (const note of reference.notes) add("R014","UNKNOWN",note,extra);
    }
    if (terms.some(term=>term.joint)) add("R015","UNKNOWN","공동교육과정 강좌의 실제 개설, 학점과 승인 여부는 학교에서 확인해 주세요.");
    for (const id of plan.jointCourses || []) {
      if (!jointAssignment(plan,id)) add("R015","ERROR",`${byId[id]?.name || "공동교육과정 과목"}의 학기와 학점을 확인해 주세요.`,{subjectId:id});
    }
    if (rules.sourceStatus !== "verified") add("R014","UNKNOWN","2027학년도 적용 지침과 과목·선이수 자료 대조 필요");
    if (terms.some(term => !term.subject)) add("R013","ADVISORY","과목이 비어 있는 학기가 있어요.");
    const order = {ERROR:0,UNKNOWN:1,ADVISORY:2};
    issues.sort((a,b) => order[a.severity] - order[b.severity]);
    const severity = issues[0]?.severity;
    const status = {ERROR:"수정 필요",UNKNOWN:"확인 필요",ADVISORY:"기준 충족 · 진로 보완 권장"}[severity] || "검증 기준 충족";
    return {issues,terms,subject,activity,total,kme,kmeLimit,groups,status,draft:severity === "ERROR" || severity === "UNKNOWN"};
  }
  const normalize = text => text.normalize("NFKC").toLocaleLowerCase("ko").replace(/[^\p{L}\p{N}]/gu,"");
  function oneEdit(a,b) {
    if (a.length < 2 || Math.abs(a.length-b.length)>1) return false;
    if (a.length === b.length) return [...a].filter((char,index) => char !== b[index]).length <= 1;
    const [short,long] = a.length < b.length ? [a,b] : [b,a];
    let index = 0;
    while (index < short.length && short[index] === long[index]) index++;
    return short.slice(index) === long.slice(index + 1);
  }
  function scoreCareer(key, career) {
    const title = normalize(career.name);
    const aliases = career.aliases.map(normalize);
    if (key === title) return 1000;
    if (aliases.includes(key)) return 900;
    const terms = [title,...aliases];
    const contained = terms.filter(term => term.length >= 3 && key.includes(term));
    if (contained.length) return 400 + Math.max(...contained.map(term => term.length));
    if (key.length >= 2 && terms.some(term => term.includes(key))) return 300;
    if (key.length >= 4 && terms.some(term =>
      oneEdit(key,term) || (key.length === term.length && oneEdit(key.normalize("NFD"),term.normalize("NFD"))))) return 250;
    return 0;
  }
  function findCareers(text, preferredId = "") {
    const key = normalize(text);
    if (!key) return [];
    const ranked = data.careers.map(career => ({career,score:scoreCareer(key,career)}))
      .sort((first,second) => second.score - first.score);
    const best = ranked[0].score;
    const matches = best ? ranked.filter(item => item.score === best).map(({career})=>({
      ...career, match:best >= 900 ? "exact" : "similar"
    })) : [];
    const keywords = data.careerGroups.flatMap(group => {
      const terms = [...group.keywords,group.name].map(normalize);
      const found = terms.filter(term => term === key || (term.length >= 2 && key.includes(term)));
      return found.length ? [{id:group.id, length:Math.max(...found.map(term=>term.length))}] : [];
    }).sort((first,second)=>second.length-first.length);
    const anchor = matches.find(item=>item.id===preferredId);
    const topGroups = keywords.filter(group=>group.length===keywords[0]?.length).map(group=>group.id);
    const groupQuery = best <= 300 && keywords[0]?.length===key.length;
    const groups = new Set(anchor?.groups || (groupQuery || !matches.length ? topGroups : matches.flatMap(item=>item.groups)));
    const matchedIds = new Set(matches.map(item=>item.id));
    const related = data.careers.filter(item=>!matchedIds.has(item.id) && item.groups.some(group=>groups.has(group)))
      .sort((first,second)=>Number(second.groups[0]===keywords[0]?.id)-Number(first.groups[0]===keywords[0]?.id));
    return [...matches.slice(0,6),...related.slice(0,8-matches.slice(0,6).length).map(career=>({...career,match:"group"}))];
  }
  function careerMajors(matches, preferredId = "", text = "") {
    const preferred = matches.find(item=>item.id===preferredId);
    const direct = matches.filter(item=>item.match!=="group");
    const candidates = new Map();
    for (const career of preferred ? [preferred,...matches.filter(item=>item!==preferred && item.groups.some(group=>preferred.groups.includes(group)))] : matches) {
      const linked = preferred ? career===preferred : direct.includes(career);
      for (const [index,id] of career.majors.entries()) {
        const score = linked ? 30-index : 10-index;
        const previous = candidates.get(id);
        if (!previous || previous.score < score) candidates.set(id,{id,score,career:career.name,linked});
      }
    }
    const seeds = preferred ? [preferred] : direct.length ? direct : matches.slice(0,3);
    for (const career of seeds) {
      if (career.majors.length) continue;
      for (const group of data.careerGroups.filter(item=>career.groups.includes(item.id))) {
        for (const id of group.fieldMajorIds || []) {
          if (!candidates.has(id)) candidates.set(id,{id,score:6,reason:group.name,linked:false,field:true});
        }
      }
    }
    const query = normalize(text);
    for (const major of data.majors) {
      if (candidates.has(major.id)) continue;
      const names = [major.name,...(major.aliases || [])].map(normalize);
      if (query.length >= 2 && names.some(name=>name===query || name===query+"학과" ||
          (name.length >= 3 && name.startsWith(query) && query.length >= 3))) {
        candidates.set(major.id,{id:major.id,score:21,reason:"입력한 학과·전공 키워드",linked:true,keyword:true});
        continue;
      }
      const links = (major.relatedMajorIds || []).map(id=>candidates.get(id)).filter(match=>match?.linked && match.career);
      if (links.length) {
        const related = links.reduce((best,current)=>current.score>best.score?current:best);
        candidates.set(major.id,{id:major.id,score:related.score-12,career:related.career,linked:false});
      }
    }
    return [...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,18).flatMap(match=>{
      const major = data.majors.find(item=>item.id===match.id);
      return major ? [{...major,reason:match.career || match.reason,linked:match.linked,keyword:match.keyword,fieldSuggestion:match.field}] : [];
    });
  }
  function recommendations(plan) {
    const items = data.majors.filter(major => plan.universityMajorIds.includes(major.id));
    const ids = new Set(items.flatMap(major => major.subjects));
    return Object.fromEntries([...ids].map(id => [id,items.filter(major => major.subjects.includes(id)).map(major => major.name)]));
  }
  const storyPriorityTypes = new Set(["CAREER","CONVERGENCE","VOC_PRACTICAL"]);
  const storyFields = [
    [/영양|식품|조리|요리|셰프|제과|제빵/, "식품의 성분과 조리 중 변화를 이해하고, 영양과 위생을 고려해 메뉴를 설계하는 역량"],
    [/간호|의학|약학|보건|치의|물리치료/, "인체의 구조와 기능을 이해하고, 관찰과 자료를 바탕으로 건강 정보를 판단하고 설명하는 역량"],
    [/전기|전자|자동제어/, "회로와 제어의 원리를 이해하고, 도면과 측정값을 비교해 설비의 이상을 찾는 역량"],
    [/기계|로봇|공학|컴퓨터|개발|데이터/, "수학과 과학 원리를 설계에 적용하고, 시험 결과를 분석해 결과물을 개선하는 역량"],
    [/경영|경제|금융|회계|마케팅|무역/, "소비자와 시장을 이해하고, 비용·수익과 조사 자료를 바탕으로 의사결정을 하는 역량"],
    [/영상|미디어|디자인|영화|콘텐츠|방송|성우/, "전달할 내용을 기획하고, 대상과 매체의 특성에 맞게 이야기와 표현을 다듬는 역량"],
    [/교육|교사|사범/, "교과 내용을 정확하게 이해하고, 학습자의 수준에 맞춰 설명과 활동을 설계하는 역량"],
    [/역사|사학|고고|문화재/, "기록의 출처와 시대적 맥락을 확인하고 서로 다른 자료를 대조해 해석하는 역량"],
    [/심리|상담|사회복지/, "사람의 행동과 환경을 관찰하고, 조사 자료와 사례를 근거로 필요한 지원을 판단하는 역량"]
  ];
  const storyMajorContent = [
    [/식품영양/, "영양소의 대사, 식품의 성분과 안전, 식단·급식 관리"],
    [/경영/, "회계, 마케팅, 조직 운영과 의사결정"],
    [/간호/, "인체의 기능, 건강 상태의 관찰과 간호"],
    [/전기|전자/, "전기회로, 전자기기와 제어"],
    [/영상|미디어|콘텐츠/, "콘텐츠 기획, 촬영·편집과 매체 분석"],
    [/역사|사학/, "시대별 역사와 사료의 해석"],
    [/심리/, "행동과 인지, 관찰·조사 자료의 분석"]
  ];
  function careerStory(plan,career = "",college = "") {
    const majorNames = data.majors.filter(major=>plan.universityMajorIds.includes(major.id)).map(major=>major.name);
    const goalCareer = career.trim();
    const goalMajor = college.trim() || majorNames.join(", ");
    if (!goalCareer && !goalMajor) return [];
    const goal = goalCareer || goalMajor;
    const goalText = normalize(goalCareer+" "+goalMajor);
    const job = data.careers.find(item=>[item.name,...(item.aliases || [])].some(name=>normalize(name)===normalize(goalCareer)));
    const skills = storyFields.find(([pattern])=>pattern.test(normalize(goalCareer)))?.[1] ||
      storyFields.find(([pattern])=>pattern.test(goalText))?.[1];
    const majorContent = storyMajorContent.find(([pattern])=>pattern.test(normalize(goalMajor)))?.[1];
    const nutrition = /영양사|식품영양|식품공학|식품과학|조리|요리|셰프|푸드|제과|제빵/;
    const voice = /성우|더빙배우|보이스액터|voiceactor/.test(goalText);
    const voiceExercises = {
      speech:"문장에 따라 발음과 강세, 말의 속도를 조절하고 같은 대사를 여러 방식으로 읽어 보겠습니다.",
      lit:"인물의 상황과 감정을 읽어 내고, 같은 장면을 다른 말투로 녹음해 인물 표현이 어떻게 달라지는지 비교하겠습니다.",
      theatre:"인물의 감정과 장면의 의도를 분석하고, 몸과 목소리를 써서 대사를 실제로 표현해 보겠습니다.",
      music:"리듬과 가락을 익히고, 호흡과 말의 박자를 조절해 짧은 대사를 녹음해 보겠습니다.",
      media:"영상의 메시지와 장면 흐름을 분석하고, 화면 전환에 맞춰 짧은 내레이션을 녹음해 보겠습니다."
    };
    const exerciseFor = subject => {
      if (!voice) return "";
      if (voiceExercises[subject.id]) return voiceExercises[subject.id];
      if (/회화|일본어|중국어|영어/.test(subject.name)) {
        return "외국어의 발음과 억양을 듣고 따라 하며, 원본 대사의 감정과 속도를 한국어 대사로 옮겨 표현해 보겠습니다.";
      }
      if (/음악/.test(subject.name)) return voiceExercises.music;
      if (/영상/.test(subject.name)) return voiceExercises.media;
      return "";
    };
    const projects = [
      [nutrition, "한 끼 메뉴를 설계하고 조리법과 영양 정보를 정리한 레시피 카드",
        {science:"학교 급식에 쓰이는 식재료 하나를 골라 가열이나 보관에 따른 변화를 비교하고, 맛과 식감을 살릴 조리 조건을 기록하겠습니다.",
          math:"레시피의 분량을 1인분과 30인분으로 환산하고, 영양성분표를 이용해 1인분 영양량을 비교하겠습니다.",
          social:"지역마다 식재료를 구하는 환경과 식사 습관이 어떻게 다른지 사례를 찾아 메뉴에 반영하겠습니다.",
          kor:"레시피를 읽은 사람이 같은 요리를 만들 수 있도록 재료의 양과 조리 순서를 글로 정리하겠습니다.",
          eng:"영어로 된 레시피를 읽고 계량 단위와 조리 용어를 우리말로 풀어 쓰겠습니다.",
          other:"식재료, 알레르기 유발 성분, 조리 순서를 한 장에 정리해 메뉴를 소개하겠습니다."}],
      [/성우|더빙|보이스액터|voiceactor/, "장면에 맞춘 대사와 내레이션을 녹음한 음성 샘플",
        {science:"소리의 진동과 공명을 활용해 같은 문장을 녹음하고, 음의 높이와 울림이 달라지는 이유를 살펴보겠습니다.",
          math:"대사별 읽기 시간과 전달에 대한 피드백을 표로 정리해, 말의 속도와 듣기 쉬움의 관계를 비교하겠습니다.",
          social:"대사의 시대적·문화적 배경을 조사해 인물의 거리감과 말투를 어떻게 표현할지 정하겠습니다.",
          other:"녹음 파일을 편집해 잡음과 말 사이의 간격을 조절하고, 수정 전후의 전달력을 비교하겠습니다."}],
      [/의학|간호|보건|약학|치의|수의|물리치료|의사|약사/, "건강 문제를 자료로 조사해 이해하기 쉽게 설명하는 안내 자료",
        {science:"몸에서 일어나는 변화를 수업에서 다룬 과학 원리와 연결하고, 건강 문제를 설명할 근거를 정리하겠습니다.",
          math:"공개 보건 자료의 비율과 그래프를 비교해 변화 추세를 해석하겠습니다.",
          kor:"건강 정보를 처음 듣는 사람도 이해할 수 있도록 쉬운 말로 설명하고 발표하겠습니다.",
          eng:"관심 있는 건강 주제의 영어 자료를 읽고 생소한 용어와 핵심 내용을 정리하겠습니다.",
          social:"건강 정보와 의료 서비스에 접근하기 어려운 사례를 살펴보고, 필요한 지원을 생각해 보겠습니다."}],
      [/교사|교육|사범/, "학생에게 개념을 설명하는 짧은 수업안과 활동지",
        {kor:"한 개념을 학생의 수준에 맞는 예시와 질문으로 바꾸어 설명하는 연습을 하겠습니다.",
          math:"여러 풀이를 비교해 학생이 어느 단계에서 어려워할지 예상하고 설명을 보완하겠습니다.",
          science:"관찰 결과에서 개념을 발견할 수 있도록 질문과 간단한 탐구 활동을 설계하겠습니다.",
          social:"시대와 사회의 맥락이 담긴 자료를 비교하고, 학생들이 근거를 찾도록 질문을 만들어 보겠습니다.",
          art:"같은 개념을 글과 이미지로 설명해 보고 어떤 표현이 이해를 돕는지 비교하겠습니다."}],
      [/공학|개발|소프트웨어|컴퓨터|인공지능|전기|전자|기계|로봇|데이터/, "문제를 정의하고 설계와 시험 결과를 기록한 작은 프로젝트",
        {math:"해결할 문제를 수식이나 표로 나타내고, 조건을 바꾸면 결과가 어떻게 달라지는지 비교하겠습니다.",
          science:"장치나 시스템에 쓰이는 원리를 찾고, 관찰 결과가 예상과 다를 때 원인을 따져 보겠습니다.",
          other:"해결 절차를 단계별로 설계하고, 서로 다른 입력이나 사용 조건에서 작동을 시험하겠습니다.",
          voc:"실습에서 만든 결과물을 기준에 맞춰 시험하고, 개선한 부분과 근거를 작업 기록에 남기겠습니다.",
          kor:"설계 과정에서 내린 결정과 시험 결과를 다른 사람이 다시 확인할 수 있도록 설명하겠습니다."}],
      [/디자인|영상|영화|방송|미디어|광고|애니메이션|콘텐츠|일러스트/, "같은 메시지를 다른 방식으로 표현하고 수정한 결과물",
        {art:"색, 구도, 리듬 같은 표현 요소를 바꿔 메시지의 인상이 어떻게 달라지는지 비교하겠습니다.",
          kor:"전달할 내용을 짧은 대본이나 장면 순서로 구성하고, 보는 사람이 흐름을 따라갈 수 있는지 점검하겠습니다.",
          social:"보는 사람의 환경과 관심에 따라 같은 표현이 다르게 해석되는 사례를 비교하겠습니다.",
          other:"디지털 도구로 시안을 만들고, 화면 크기나 재생 환경에 따라 전달이 달라지는지 시험하겠습니다."}],
      [/금융|회계|경제|경영|세무|은행|무역|마케팅/, "수치와 근거로 대안을 비교하는 의사결정 자료",
        {math:"이자, 비용, 수익의 변화가 선택에 어떤 차이를 만드는지 계산하고 그래프로 비교하겠습니다.",
          social:"시장과 제도의 변화가 소비자와 기업에 미치는 영향을 사례로 정리하겠습니다.",
          eng:"해외 거래나 시장을 다룬 영어 자료를 읽고 핵심 지표와 용어를 정리하겠습니다.",
          voc:"거래 자료에 근거해 기록을 남기고, 숫자의 오류를 찾고 설명하는 과정을 연습하겠습니다."}]
    ];
    const profile = (goalCareer && projects.find(([match])=>match.test(normalize(goalCareer)))) ||
      projects.find(([match])=>match.test(goalText));
    const project = profile?.[1];
    const applications = profile?.[2] || {};
    const courseProjects = [
      [nutrition, [
        [/세계.*문화|문화.*세계|세계시민|세계지리|여행지리|사회와문화/,
          "서로 다른 지역의 음식 문화를 조사해 주식과 향신료, 조리 방식이 지역의 환경과 생활에 어떻게 이어지는지 비교하겠습니다. 두 음식 문화에서 재료나 조리법을 하나씩 골라 새로운 레시피를 만들고, 시식 의견을 바탕으로 맛과 식감을 조정하고 싶습니다."],
        [/대사|생명과학|생명시스템/,
          "영양소가 소화된 뒤 몸에서 어떻게 에너지로 쓰이는지 배워, 메뉴에 넣은 식재료와 영양소의 역할을 레시피 카드에 설명하겠습니다."],
        [/화학/,
          "가열, 산도, 재료의 비율이 음식의 색이나 질감에 미치는 영향을 알아보고 같은 재료를 다른 조건에서 조리해 결과를 비교하겠습니다."],
        [/보건/,
          "식품 알레르기와 위생을 살펴보고, 메뉴에 들어가는 알레르기 유발 재료와 대체 재료를 표시하겠습니다."],
        [/통계/,
          "시식 의견을 맛·식감·다시 먹고 싶은 정도로 나눠 기록하고, 응답을 표와 그래프로 정리해 다음 레시피에서 바꿀 점을 고르겠습니다."],
        [/경제수학|경제/,
          "식재료의 단가와 실제 사용량으로 1인분 원가를 구하고, 예산 안에서 메뉴를 만들 수 있도록 대체 재료를 비교하겠습니다."]
      ]],
      [/금융|회계|경제|경영|세무|은행|무역|마케팅/, [
        [/경제수학/, "교내 행사에서 판매할 상품의 가격과 비용으로 매출과 비용을 그래프에 나타내고, 비용을 회수하는 데 필요한 판매량을 계산하겠습니다."],
        [/^경제$/, "수요와 공급을 배워 가격이나 비슷한 상품의 수가 달라질 때 소비자의 선택이 어떻게 바뀌는지 교내 행사 상품을 예로 들어 설명하겠습니다."],
        [/사회문제탐구|금융과경제생활/, "학생들이 자주 하는 소비를 한 가지 정해 가격 표시와 할인 조건을 조사하고, 구매자가 총비용을 비교할 수 있는 안내표를 만들겠습니다."],
        [/통계/, "예상 고객에게 가격과 상품 구성에 관한 설문을 하고, 응답 분포를 비교해 누구를 대상으로 판매할지 정하겠습니다."],
        [/법과사회|정치/, "상품을 판매한다는 상황을 가정해 광고 문구와 교환·환불 안내를 검토하고, 소비자가 알아야 할 내용을 정리하겠습니다."],
        [/세계.*문화|세계지리|사회와문화/, "같은 상품을 여러 지역에서 판다고 가정하고, 소비 습관을 비교해 상품 설명과 홍보 방법을 지역에 맞게 바꾸겠습니다."]
      ]],
      [/디자인|영상|영화|방송|미디어|광고|애니메이션|콘텐츠|일러스트/, [
        [/영화|영상|촬영|콘텐츠/, "한 장면을 넓은 화면과 인물 중심 화면으로 각각 찍어 편집하고, 화면의 순서에 따라 같은 이야기가 어떻게 다르게 전달되는지 비교하겠습니다."],
        [/세계.*문화|세계지리|사회와문화/, "여러 문화권의 일상을 소개하는 짧은 영상 대본을 쓰고, 등장인물과 자막 표현이 특정 문화를 단순화하지 않는지 사례를 대조해 수정하겠습니다."]
      ]],
      [/전기|전자|자동제어/, [
        [/전기기기|전기회로|전자회로|설비/, "실습 회로의 도면과 측정값을 대조해 이상이 생긴 구간을 찾고, 점검 순서와 판단 근거를 유지보수 기록에 남기겠습니다."],
        [/인공지능|통계|데이터/, "장비의 정상 동작과 이상 동작을 가정한 데이터를 비교해 경고 기준을 정하고, 정상인데도 경고가 뜨는 경우를 확인하겠습니다."]
      ]],
      [/간호|의학|의사|약학|약사|보건|물리치료/, [
        [/생명과학|세포|생명시스템/, "몸이 일정한 상태를 유지하는 원리를 바탕으로 운동 전후의 맥박 변화처럼 관찰 가능한 사례를 골라 설명 그림을 만들겠습니다."],
        [/세계.*문화|사회와문화/, "언어와 생활 습관이 다른 환자도 이해할 수 있도록 같은 건강 안내를 쉬운 글과 그림으로 만들어 보고, 필요한 정보가 잘 전달되는지 점검하겠습니다."]
      ]],
      [/교사|교육|사범/, [
        [/세계.*문화|사회와문화|세계지리/, "서로 다른 지역의 일상을 비교하는 사진이나 지도를 골라, 학생이 자료에서 근거를 찾아 설명하는 수업 활동지를 만들겠습니다."],
        [/통계/, "활동지 응답을 풀이 유형별로 표에 정리하고 자주 틀린 부분을 찾아 다음 수업의 예시와 질문을 바꾸겠습니다."]
      ]]
    ];
    const courseApplications = courseProjects.find(([match])=>match.test(normalize(goalCareer)))?.[1] ||
      courseProjects.find(([match])=>match.test(normalize(goalMajor)))?.[1] || [];
    const majorLinks = recommendations(plan);
    const majorLinksByName = new Map(Object.entries(majorLinks).map(([id,majors])=>[byId[id]?.name,majors]));
    const practiceByGroup = {
      kor:"설명하거나 발표하는 상황에서 핵심을 전달하는 연습을 하겠습니다.",
      math:"실제 업무 사례에 나온 수치와 자료를 해석하는 연습을 하겠습니다.",
      eng:"관심 분야의 영어 자료를 읽고 핵심 내용을 우리말로 정리하겠습니다.",
      social:"관심 분야의 사회적 쟁점을 찾아 여러 관점에서 비교하겠습니다.",
      science:"관심 분야에 쓰이는 과학 원리를 찾아 사례와 함께 정리하겠습니다.",
      art:"수업에서 만든 결과물을 돌아보고 표현을 개선해 보겠습니다.",
      voc:"실습에서 사용한 도구와 작업 순서를 기록하고 개선할 점을 찾아보겠습니다."
    };
    const courses = assignmentsFor(plan).flatMap(({subjectId,semesterId})=>{
      const subject=byId[subjectId];
      if (!subject || !semesters[semesterId-1] || subject.type==="COMMON") return [];
      const specific=courseApplications.find(([match])=>match.test(normalize(subject.name)))?.[1];
      const direct=specific || exerciseFor(subject);
      const practice=applications[subject.group];
      const linked=majorLinksByName.get(subject.name) || [];
      const desc=courseDescription(subject);
      if (!desc && !direct) return [];
      const directPractice = /회화|연주와 창작/.test(subject.name);
      const priority=storyPriorityTypes.has(subject.type);
      const relevance=specific?9:direct?(directPractice?7:6):linked.length?5:practice?4:subject.group==="voc"?3:1;
      return [{subject,semesterId,direct,practice,linked,desc,priority,score:relevance+(priority&&relevance>=3?4:0)}];
    }).sort((a,b)=>b.score-a.score || a.semesterId-b.semesterId);
    const selected=[];
    const names=new Set();
    const connections=new Set();
    for (const item of courses) {
      const connection = item.direct || item.practice || item.subject.group;
      const key = item.linked.length ? item.subject.name : connection;
      if (names.has(item.subject.name) || connections.has(key) || (profile && item.score===1 && selected.length>=3)) continue;
      names.add(item.subject.name);
      connections.add(key);
      selected.push(item);
      if (selected.length===6) break;
    }
    if (!selected.length) return [];
    selected.sort((a,b)=>Number(b.priority)-Number(a.priority) || b.score-a.score || a.semesterId-b.semesterId);
    const titleGoal = goalCareer && goalMajor ? `${goalCareer}에 관심이 있고, 희망 학과는 ${goalMajor}입니다.` : `${goal}에 관심이 있습니다.`;
    const background = [job?.desc, majorContent && `대학에서는 ${majorContent} 등을 공부하고 싶습니다.`,
      skills && `이 진로를 준비하며 ${skills}을 기르겠습니다.`].filter(Boolean).join(" ");
    const story=[[titleGoal,background,project ? `여러 과목에서 배운 내용을 모아 완성할 결과물은 ‘${project}’입니다.` : ""].filter(Boolean).join(" ")];
    for (const {subject,semesterId,direct,practice,linked,desc} of selected) {
      const application = practice || (linked.length
        ? `${linked.join("·")}에서 다루는 사례 하나를 골라 수업에서 배운 개념으로 설명하고, 그 설명을 뒷받침하는 자료를 한 장으로 정리하겠습니다.`
        : practiceByGroup[subject.group] || `${goal} 분야의 실제 사례 하나를 골라 수업에서 배운 내용을 어디에 적용할 수 있는지 예시와 함께 설명하겠습니다.`);
      const summary = direct || `${desc} ${application}`;
      story.push(`${semesters[semesterId-1]}에는 ‘${subject.name}’ 수업을 들을 계획입니다. ${summary}`);
    }
    if (voice) story.push("수업에서 연습한 대사와 내레이션을 모아 짧은 음성 샘플을 만들고, 발음과 감정 전달이 어떻게 달라졌는지 비교하겠습니다.");
    else if (profile?.[0]===nutrition) story.push("완성한 메뉴를 레시피 카드로 정리하고, 맛과 영양 구성을 비교해 다음에 바꿀 재료나 조리법을 적겠습니다.");
    else if (project) story.push("과목별 활동을 모아 결과물을 완성하고, 처음 계획에서 바뀐 점과 그 근거를 함께 기록하겠습니다.");
    return story;
  }
  const craftCatalog = Object.entries(data.craftFields).flatMap(([field,names])=>names.map(name=>{
    const previous=data.certificates.find(cert=>cert.name===name);
    return {id:previous?.id || name,name,field,desc:data.craftDescriptions[name],related:previous?.related || ""};
  })).sort((a,b)=>a.name.localeCompare(b.name,"ko"));
  const craftLinks = [
    [/영상|촬영|사진|유튜|영화|편집자/, /사진기능사|컴퓨터그래픽기능사/],
    [/웹|디자이너|시각디자인|그래픽/, /웹디자인개발|컴퓨터그래픽/],
    [/개발자|프로그래|소프트웨어|컴퓨터공학|핀테크|데이터분석/, /프로그래밍/],
    [/자동제어|자동화|로봇|메카트로닉스/, /자동화설비|임베디드|전자기능사/],
    [/기계설계|기계공학|부품가공|금형/, /전산응용기계제도|컴퓨터응용선반|컴퓨터응용밀링/],
    [/전기설비|전기공학|전기기사|전기엔지니어/, /전기기능사/],
    [/제빵|베이커리|파티시에|디저트/, /제빵|제과/],
    [/요리|셰프|조리사/, /조리기능사/],
    [/헤어|미용사|뷰티|네일|메이크업/, /미용사/],
    [/플로리스트|꽃집/, /화훼장식/],
    [/방송기술|방송엔지니어/, /방송통신|무선설비/],
    [/정비사|카센터/, /자동차정비/]
  ];
  const majorCrafts = {
    machine:/전산응용기계제도|컴퓨터응용선반|컴퓨터응용밀링|정밀측정/,
    electric:/^전기기능사|자동화설비|전자캐드|전자기능사/,
    web:/웹디자인개발|컴퓨터그래픽|전자출판|사진기능사/
  };
  function craftRecommendations(plan) {
    const goals=[["희망 직업",plan.careerText],["희망 학과",plan.collegeText]];
    const results=[];
    for (const cert of craftCatalog) {
      const stem=normalize(cert.name.split("기능사")[0]);
      let score=0;
      const reasons=[];
      for (const [label,value] of goals) {
        const goal=normalize(value || "");
        if (!goal) continue;
        const direct=goal.includes(stem) || (goal.length>=2 && stem.includes(goal));
        const fieldMatch=cert.field.split(".").some(part=>part.length>=2 && goal.includes(part));
        const linked=craftLinks.some(([interest,qualification])=>interest.test(goal) && qualification.test(cert.name));
        if (direct || linked || fieldMatch) {
          score+=(direct?10:linked?7:3)*(label==="희망 직업"?2:1);
          reasons.push(label+" · "+value);
        }
      }
      if (majorCrafts[plan.vocationalMajorId]?.test(cert.name)) {
        score++;
        reasons.push("전공 · "+data.vocational.find(m=>m.id===plan.vocationalMajorId).name);
      }
      if (score) results.push({cert,score,reason:reasons.join(" / ")});
    }
    return results.sort((a,b)=>b.score-a.score).slice(0,6);
  }
  return {referencePicks,craftCatalog,craftRecommendations,data,byId,courseDescription,allowed,semesters,newPlan,setProfile,setGeneralSchool,generalSchoolFor,schoolOffering,placementTerms,jointAssignment,jointTerms,jointCreditSuggestion,defaultJointAssignment,validate,distributeBasket,normalize,findCareers,careerMajors,recommendations,careerStory,referenceFor,subjectsFor,assignmentsFor};
})();
