"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.join(__dirname,"..");
const context = vm.createContext({});
for (const file of ["data/catalog.js","src/domain.js","src/app.js","src/export.js"]) {
  const script = new vm.Script(fs.readFileSync(path.join(root,file),"utf8"),{filename:file});
  if (file.includes("domain")||file.includes("catalog")) script.runInContext(context);
}
const C = context.Credit;
const data = JSON.parse(fs.readFileSync(path.join(root,"data/catalog.json"),"utf8"));
assert.deepEqual(JSON.parse(JSON.stringify(C.data)),data);
assert.equal(new Set(data.subjects.map(s=>s.id)).size,data.subjects.length);
for (const s of data.subjects) {
  assert.ok(data.types[s.type] && data.groups[s.group],s.id);
  for (const id of s.sourceIds) assert.ok(data.sources[id],id);
  if (s.status==="review_required") assert.equal(s.credits,null);
}
for (const career of data.careers) for (const id of career.majors) assert.ok(data.majors.some(m=>m.id===id));
for (const major of data.majors) for (const id of major.subjects) assert.ok(C.byId[id]);
for (const cert of data.certificates) assert.ok(data.vocational.some(m=>m.id===cert.major) && data.sources[cert.sourceId]);

const plan = (school="general",major="")=>C.setProfile(C.newPlan(),school,major);
const issue = (result,id,kind)=>result.issues.some(i=>i.ruleId===id&&i.severity===kind);
const hire = (p,id,semesterId,plannedCredits=C.byId[id]?.credits)=>p.assignments.push({subjectId:id,semesterId,plannedCredits});
const general = plan();
assert.ok(C.craftCatalog.length>=150);
assert.ok(C.craftCatalog.every(cert=>cert.desc?.trim()),"Every qualification needs a description");
assert.equal(new Set(C.craftCatalog.map(cert=>cert.id)).size,C.craftCatalog.length);
assert.ok(!C.craftCatalog.some(cert=>cert.name.includes("전산회계운용사")));
const baking=C.craftRecommendations({vocationalMajorId:"electric",careerText:"파티시에"});
assert.ok(["제빵기능사","제과기능사"].includes(baking[0].cert.name));
assert.ok(baking[0].reason.includes("파티시에"));
assert.ok(C.craftRecommendations({vocationalMajorId:"finance",collegeText:"컴퓨터공학과"}).some(item=>item.cert.name==="프로그래밍기능사"));
assert.equal(C.craftRecommendations({vocationalMajorId:"finance",careerText:"세무사"}).length,0);
const voicePlan = plan();
hire(voicePlan,"speech",3);
hire(voicePlan,"music",4);
hire(voicePlan,"jp",5);
hire(voicePlan,"physics",4);
hire(voicePlan,"stats",5);
voicePlan.basket=["theatre"];
const voiceStory = C.careerStory(voicePlan,"성우").join("\n");
assert.match(voiceStory,/2학년 1학기에는 ‘화법과 언어’.*발음/);
assert.match(voiceStory,/2학년 2학기에는 ‘음악’.*호흡/);
assert.match(voiceStory,/3학년 1학기에는 ‘일본어’.*억양/);
assert.match(voiceStory,/‘물리학’.*진동과 공명/);
assert.match(voiceStory,/‘확률과 통계’.*피드백/);
assert.doesNotMatch(voiceStory,/연극/);
assert.equal(C.careerStory(voicePlan,"").length,0);
const majorStory = C.careerStory(voicePlan,"","간호학과").join("\n");
assert.match(majorStory,/간호학과/);
assert.match(majorStory,/‘확률과 통계’.*공개 보건 자료/);
const nutritionPlan=plan();
hire(nutritionPlan,"general-course-22",3);
hire(nutritionPlan,"bio",3);
hire(nutritionPlan,"stats",4);
nutritionPlan.basket=["chem"];
const nutritionStory=C.careerStory(nutritionPlan,"영양사","보건학과").join("\n");
assert.match(nutritionStory,/‘세계 문화와 영어’.*음식 문화.*새로운 레시피/);
assert.match(nutritionStory,/‘생명과학’.*영양소.*에너지/);
assert.match(nutritionStory,/‘확률과 통계’.*시식 의견/);
assert.doesNotMatch(nutritionStory,/‘화학’/);
assert.match(C.careerStory(nutritionPlan,"","식품영양학과").join("\n"),/새로운 레시피/);
assert.match(C.careerStory(nutritionPlan,"경영 컨설턴트","경영학과").join("\n"),/예상 고객.*설문/);
nutritionPlan.assignments = [];
hire(nutritionPlan,"bio",3);
hire(nutritionPlan,"general-course-22",5);
const prioritizedStory=C.careerStory(nutritionPlan,"영양사","식품영양학과");
assert.match(prioritizedStory[0],/식품 위생.*영양소의 대사.*메뉴를 설계/);
assert.match(prioritizedStory[1],/세계 문화와 영어.*새로운 레시피/);
const autoPlan = {...general,basket:["calculus2","calculus","algebra","cell","bio","info","data","stats","info"]};
const autoBefore = JSON.stringify(autoPlan);
const auto = C.distributeBasket(autoPlan);
const recommendedSemester = id => auto.placements.find(item=>item.subjectId===id).semesterId;
assert.equal(JSON.stringify(autoPlan),autoBefore);
assert.equal(auto.placements.length,8);
assert.equal(auto.remaining.length,0);
assert.ok(recommendedSemester("algebra") < recommendedSemester("calculus"));
assert.ok(recommendedSemester("calculus") < recommendedSemester("calculus2"));
assert.ok(recommendedSemester("bio") < recommendedSemester("cell"));
assert.ok(recommendedSemester("info") < recommendedSemester("data"));
assert.ok(recommendedSemester("stats") < recommendedSemester("data"));
assert.ok(new Set(auto.placements.map(item=>item.semesterId)).size >= 3);
const conflict = plan();
hire(conflict,"physics",6);
conflict.basket = ["mechanics","art","electric-g1"];
const partial = C.distributeBasket(conflict);
assert.equal(partial.remaining.join(","),"mechanics");
assert.equal(partial.placements.map(item=>item.subjectId).join(","),"art");
const fixedSchool = C.setProfile(C.newPlan(),"vocational","web","hangang-web");
fixedSchool.basket = ["info"];
assert.equal(C.distributeBasket(fixedSchool).placements.length,0);
for (const [schoolId,count,literatureTerm] of [["geumsan-girls",88,4],["geumsan-high",78,3]]) {
  const selectedSchool = C.setGeneralSchool(general,schoolId);
  const school = C.generalSchoolFor(selectedSchool);
  const schoolCredits = C.validate(selectedSchool);
  const girlsSchool = schoolId==="geumsan-girls";
  assert.equal(schoolCredits.groups.find(group=>group.label==="예술").required,girlsSchool?5:10);
  assert.equal(schoolCredits.groups.find(group=>group.label==="기술·정보·외국어·교양 등").required,girlsSchool?12:16);
  assert.equal(Object.keys(school.offerings).length,count);
  for (const [id,offering] of Object.entries(school.offerings)) {
    assert.ok(C.byId[id] && C.courseDescription(C.byId[id]), id);
    assert.equal(offering.credits.length,6);
    assert.ok(offering.credits.some(Boolean));
    for (const [term,group] of Object.entries(offering.groups || {})) {
      assert.ok(offering.credits[term-1]>0 && school.limits[group]>0);
    }
  }
  assert.equal(selectedSchool.assignments.find(item=>item.subjectId==="lit")?.semesterId,literatureTerm);
  assert.equal(C.validate(selectedSchool).terms[0].subject,schoolId==="geumsan-girls"?30:31);
  selectedSchool.basket = ["calculus2","ai-math"];
  const recommended = C.distributeBasket(selectedSchool);
  assert.equal(recommended.placements[0]?.semesterId,5);
  assert.equal(recommended.placements[0]?.plannedCredits,4);
  assert.equal(recommended.external.join(","),"ai-math");
  assert.equal(C.placementTerms(selectedSchool,"ai-math").length,0);
}
const girls = C.setGeneralSchool(general,"geumsan-girls");
const boys = C.setGeneralSchool(general,"geumsan-high");
for (const [id,[credits]] of Object.entries(data.jointCreditExamples.courses)) {
  assert.ok(C.byId[id] && Number.isInteger(credits) && credits>0,id);
}
assert.equal(C.jointCreditSuggestion(girls,"eng-work").credits,3);
assert.equal(C.jointCreditSuggestion(girls,"reading-project").credits,2);
assert.equal(C.jointCreditSuggestion(boys,"world").credits,3);
assert.match(C.jointCreditSuggestion(boys,"world").label,/교내 편제/);
assert.equal(C.jointCreditSuggestion(girls,"geometry"),null);
assert.equal(C.jointCreditSuggestion(general,"eng-work"),null);
assert.equal(C.defaultJointAssignment(girls,"eng-work",4).semesterId,4);
assert.equal(C.defaultJointAssignment(girls,"eng-work",4).plannedCredits,3);
assert.equal(C.defaultJointAssignment(girls,"reading-project",4).plannedCredits,2);
assert.equal(C.defaultJointAssignment(girls,"ai",4),null);
const jointPlan = {...girls,jointCourses:["eng-work"],jointAssignments:{ "eng-work":{semesterId:4,plannedCredits:3} }};
assert.equal(C.validate(jointPlan).subject,C.validate(girls).subject+3);
assert.equal(C.validate(jointPlan).terms[3].subject,C.validate(girls).terms[3].subject+3);
assert.equal(C.validate({...jointPlan,jointCourses:[]}).subject,C.validate(girls).subject);
assert.equal(C.validate({...jointPlan,jointAssignments:{}}).subject,C.validate(girls).subject);
girls.basket = ["media","media-eng","society","geo","physics","chem","bio"];
const limited = C.distributeBasket(girls);
assert.equal(limited.placements.length,3);
assert.equal(limited.remaining.length,4);
assert.ok(limited.placements.every(item=>item.semesterId===3 && item.plannedCredits===3));
const base = C.validate(general);
assert.equal(base.subject,48);
assert.equal(base.activity,18);
assert.equal(base.total,66);
assert.equal(base.groups.find(g=>g.label==="한국사").actual,6);
assert.equal(base.groups.find(g=>g.label==="사회").actual,8);
assert.equal(base.status,"수정 필요");
assert.equal(base.draft,true);

for (const credit of [0,-1,2.5,NaN]) {
  const p=plan();
  hire(p,"info",3,credit);
  const found=C.validate(p);
  assert.ok(issue(found,"R001","ERROR"));
  assert.equal(found.subject,48);
}
const unknown=plan();
hire(unknown,"missing",3,4);
hire(unknown,"info",7,4);
assert.equal(C.validate(unknown).issues.filter(i=>i.ruleId==="R001").length,2);

const invalid=plan();
invalid.assignments.find(a=>a.subjectId==="hist1").plannedCredits=2;
invalid.assignments.find(a=>a.subjectId==="lab1").plannedCredits=2;
assert.equal(C.validate(invalid).issues.filter(i=>i.ruleId==="R007").length,2);

const mixed=plan();
mixed.activityCreditsBySemester[0]=2;
hire(mixed,"info",3);
hire(mixed,"info",4);
assert.equal(C.validate(mixed).subject,52);
assert.ok(issue(C.validate(mixed),"R009","ERROR"));
assert.ok(issue(C.validate(mixed),"R003","ERROR"));

const missing=plan();
missing.assignments=missing.assignments.filter(a=>a.subjectId!=="eng2");
assert.ok(issue(C.validate(missing),"R006","UNKNOWN"));

for (const v of data.vocational) {
  const p=plan("vocational",v.id);
  const result=C.validate(p);
  assert.equal(result.subject,46);
  assert.equal(result.groups.find(g=>g.label==="국어·수학·영어").actual,24);
  assert.ok(!issue(result,"R006","ERROR"));
  assert.equal(result.groups.find(g=>g.label==="전문 교과").required,80);
  assert.ok(!C.allowed(C.byId.lab1,p));
  assert.ok(C.allowed(C.byId[v.id+"-g1"],p));
  const other=data.vocational.find(item=>item.id!==v.id);
  assert.ok(!C.allowed(C.byId[other.id+"-g1"],p));
  hire(p,v.id+"-g1",3,4);
  assert.equal(C.validate(p).subject,46);
  assert.ok(C.validate(p).issues.some(i=>i.ruleId==="R014"&&i.subjectId===v.id+"-g1"));
}

assert.ok(data.majors.length>=700);
const historyMajor=data.majors.find(item=>item.name==="역사교육과");
assert.equal(historyMajor.field,"교육");
assert.ok(historyMajor.subjects.includes("world"));
assert.equal(historyMajor.careerNetDetails.printedPages,"32–33");
for(const q of ["역사 선생님","한국사 교사","역사교사가 되고 싶어요"]){
  const matches=C.findCareers(q);
  assert.equal(matches[0].id,"history-teacher");
  assert.equal(C.careerMajors(matches,matches[0].id,q)[0].name,"역사교육과");
}
const careerNetFields=new Set(data.majors.flatMap(item=>(item.careerNetSources||[]).map(source=>source.sourceId)));
assert.equal(careerNetFields.size,7);
for(const item of data.majors) for(const source of item.careerNetSources||[]) {
  assert.ok(data.sources[source.sourceId]);
  assert.ok(source.pages&&["대학교","전문대학"].includes(source.level));
}
assert.equal(new Set(data.majors.map(item=>item.id)).size,data.majors.length);
assert.equal(new Set(data.majors.map(item=>item.name)).size,data.majors.length);
assert.equal(new Set(data.majors.map(item=>item.field)).size,7);
for (const major of data.majors) {
  if(major.sourceId) assert.ok(data.sources[major.sourceId] && major.sourcePages);
  for (const id of major.relatedMajorIds || []) assert.ok(data.majors.some(item=>item.id===id));
}
for(const [query,expected] of [["사서","문헌정보학과"],["반도체엔지니어","반도체공학과"],["응급구조사","응급구조학과"],["작곡가","작곡과"],["영어선생님","영어교육학과"]]){
  assert.ok(C.careerMajors(C.findCareers(query),"",query).some(item=>item.name===expected),query);
}
assert.ok(C.careerMajors([],"","의대").some(item=>item.name==="의예과" && item.keyword));
assert.equal(data.careers.length,578);
const publicCodes=data.careers.flatMap(job=>(job.sources||[]).filter(source=>source.id==="worknetJobs"));
assert.equal(publicCodes.length,537);
assert.equal(new Set(publicCodes.map(source=>source.code)).size,537);
assert.equal(data.careerGroups.filter(group=>group.id.startsWith("worknet-")).length,35);
for (const [query,job,major] of [["철도기관사","철도·전동차기관사","철도운전과"],
  ["항공정비사","항공기정비원","항공정비과"],["바리스타","음료조리사","외식산업학과"],
  ["공인중개사","부동산중개인","부동산학과"]]){
  const matches=C.findCareers(query);
  assert.equal(matches[0]?.name,job,query);
  assert.equal(C.careerMajors(matches,matches[0].id,query)[0]?.name,major,query);
}
const wallpaper=C.findCareers("도배공");
assert.equal(wallpaper[0]?.name,"도배공");
assert.ok(C.careerMajors(wallpaper,wallpaper[0].id,"도배공").some(item=>item.fieldSuggestion));
const teachers=C.findCareers(" 교사 ");
assert.ok(teachers.some(item=>item.name==="초등학교 교사"));
assert.ok(teachers.some(item=>item.name==="중등학교 교사"));
assert.ok(teachers.every(item=>item.name.includes("교사") || item.groups.includes("education")));
for(const [id,seq] of Object.entries({web:51,electric:24,machine:21,finance:8})){
  const guide=data.vocational.find(item=>item.id===id).guide;
  assert.equal(new URL(guide.url).searchParams.get("seq"),String(seq));
  assert.ok(guide.intro&&guide.tracks.length>=3&&guide.project);
  for(const majorId of guide.majorIds) assert.ok(data.majors.some(item=>item.id===majorId),majorId);
  if(guide.school) assert.equal(data.schoolProfiles[guide.school.id].major,id);
}
const movement=plan();
hire(movement,"info",3);
assert.equal(C.validate(movement).terms[2].subject,4);
movement.assignments.at(-1).semesterId=6;
assert.equal(C.validate(movement).terms[2].subject,0);
assert.equal(C.validate(movement).terms[5].subject,4);
movement.assignments.pop();
assert.equal(C.validate(movement).subject,48);

const hierarchy=plan();
hire(hierarchy,"calculus2",4);
assert.ok(issue(C.validate(hierarchy),"R010","ADVISORY"));
hire(hierarchy,"calculus",3);
assert.ok(!issue(C.validate(hierarchy),"R010","ADVISORY"));
const match = C.findCareers("게임 만드는 사람");
assert.deepEqual(Array.from(match.filter(item=>item.match==="exact"),item=>item.id).sort(),["game-artist","game-design","program"]);
assert.equal(C.careerMajors(match,"program")[0].id,"computer");
assert.equal(C.careerMajors(match,"game-artist")[0].id,"design");
for(const [query,job,major] of [
  ["간호사","nurse","nursing"],
  ["환자를 돌보는 간호사가 되고 싶어요","nurse","nursing"],
  ["전기엔지니어","electric-tech","electric"],
  ["쇼츠편집","video-editor","media"],
  ["초등교샤","primary-teacher","primary-ed"],
  ["강아지 의사","vet","veterinary"],
  ["빵 만드는 사람","baker","baking"],
  ["화이트해커","security","security"],
  ["경리","accounting-clerk","accounting"]
]){
  const jobs=C.findCareers(query);
  assert.equal(jobs[0]?.id,job,query);
  assert.equal(C.careerMajors(jobs,job)[0]?.id,major,query);
}
assert.ok(C.findCareers("전기 설비 분야").some(item=>item.id==="electric-tech" && item.match==="group"));
assert.ok(C.findCareers("간호사").some(item=>item.id==="physiotherapist" && item.match==="group"));
assert.ok(!C.findCareers("간호사").some(item=>item.id==="program"));
assert.ok(data.careers.every(item=>item.groups.length && item.groups.every(id=>data.careerGroups.some(group=>group.id===id))));
assert.equal(C.findCareers("프로그래머 ").at(0).id,"program");
assert.equal(C.findCareers("프로그래머머").at(0).id,"program");
assert.equal(C.findCareers("우주에서 고래와 춤추기").length,0);
function generalAt(subjectCredits,activityCredits,prioritizeKme=false) {
  const p=plan();
  const pe=["pe1","pe2","sports1","sports2","sports-culture","sports-science"];
  const essentials=[...pe,"music","art","theatre","art-make","info","ai","data","software"];
  for(const id of essentials) hire(p,id,pe.includes(id)?pe.indexOf(id)+1:3);
  const available=data.subjects.filter(s=>C.allowed(s,p)&&s.status==="simulation"
    && !s.defaultSemester&&!essentials.includes(s.id));
  const kme=s=>["kor","math","eng"].includes(s.group);
  if(!prioritizeKme) available.sort((a,b)=>Number(kme(a))-Number(kme(b)));
  if(!prioritizeKme) available.sort((a,b)=>Number(kme(a))-Number(kme(b)));
  const limit=subjectCredits-C.validate(p).subject;
  const choices=new Map([[0,[]]]);
  for(const subject of available) {
    for (const [credit,ids] of [...choices]) {
      const total=credit+subject.credits;
      if(total<=limit&&!choices.has(total)) choices.set(total,[...ids,subject.id]);
    }
  }
  assert.ok(choices.has(limit),"Expected a credit fixture for "+subjectCredits);
  for(const id of choices.get(limit)) hire(p,id,4);
  p.activityCreditsBySemester[0]=activityCredits-15;
  return C.validate(p);
}
const exact=generalAt(174,18);
assert.equal(exact.total,192);
assert.ok(!exact.issues.some(i=>i.severity==="ERROR"));
assert.equal(exact.status,"확인 필요");
assert.ok(issue(generalAt(173,18),"R002","ERROR"));
assert.ok(issue(generalAt(173,18),"R004","ERROR"));
assert.ok(issue(generalAt(174,17),"R003","ERROR"));
const combined=generalAt(175,17);
assert.equal(combined.total,192);
assert.ok(issue(combined,"R003","ERROR"));
assert.ok(!issue(combined,"R004","ERROR"));
assert.equal(combined.kmeLimit,81);
assert.equal(generalAt(176,18).kmeLimit,82);
assert.equal(generalAt(178,18).kmeLimit,83);
assert.ok(issue(generalAt(174,18,true),"R008","ERROR"));
assert.ok(issue(generalAt(176,18,true),"R008","ERROR"));
assert.equal(base.issues.filter(item=>item.ruleId==="R012").length,6);
const balancedPE=plan();
balancedPE.basket=["pe1","pe2","sports1","sports2","sports-culture","sports-science"];
assert.equal(new Set(C.distributeBasket(balancedPE).placements.map(item=>item.semesterId)).size,6);
const overloadedJoint={...girls,jointCourses:["eng-work","ai-math","debate"],jointAssignments:Object.fromEntries(
  ["eng-work","ai-math","debate"].map(id=>[id,{semesterId:4,plannedCredits:3}]))};
assert.ok(issue(C.validate(overloadedJoint),"R015","ERROR"));
assert.equal(C.validate(overloadedJoint).subject,C.validate(girls).subject+6);
const profileTotals = {
  "hangang-web":[97,192],
  "geumsan-tech":[105,192],
  "geumsan-business":[94,180],
  "hightech-machine":[101,192],
  "hightech-electric":[101,192],
  "donga-electric":[98,192],
  "donga-machine":[98,192],
  "donga-automation":[98,192]
};
for (const [id,reference] of Object.entries(data.schoolProfiles)) {
  const p=C.setProfile(C.newPlan(),"vocational",reference.major,id);
  assert.ok(C.referenceFor(p));
  const before=C.validate(p);
  assert.equal(before.issues.filter(item=>item.choiceGroup).length,reference.choices.length);
  for (const course of reference.courses) {
    assert.equal(course.credits.length,6);
    assert.ok(course.credits.every(credit=>Number.isInteger(credit)&&credit>=0));
  }
  for (const group of reference.choices) {
    p.schoolChoices[group.id]=group.options[0].id;
  }
  const [voc,total]=profileTotals[id];
  const finished=C.validate(p);
  assert.equal(finished.total,total,id);
  assert.equal(finished.groups.find(row=>row.label==="전문 교과").actual,voc,id);
  const termTotals=["donga-machine","donga-automation"].includes(id) ? [30,34,32,32,32,32]
    : total===192 ? [32,32,32,32,32,32] : [32,32,32,32,26,26];
  assert.deepEqual(Array.from(finished.terms,term=>term.total),termTotals,id);
  for (const group of reference.choices) {
    const first=group.options[0];
    for (const option of group.options) {
      p.schoolChoices[group.id]=option.id;
      const result=C.validate(p);
      assert.equal(result.groups.find(row=>row.label==="전문 교과").actual,voc,id);
      assert.equal(result.total,total,id);
      assert.equal(result.activity,18);
      assert.equal(result.draft,true);
      assert.ok(!result.issues.some(item=>item.choiceGroup));
      assert.ok(!result.issues.some(item=>item.severity==="ERROR"&&total===192));
      assert.deepEqual(Array.from(result.terms,term=>term.total),termTotals);
      const assigned=C.assignmentsFor(p);
      const selectedCourseIds=new Set(assigned.map(item=>C.byId[item.subjectId].courseId));
      for(const optionCourse of option.courses)assert.ok(selectedCourseIds.has(optionCourse));
      for(const other of group.options.filter(item=>item!==option)) {
        assert.ok(other.courses.every(courseId=>!selectedCourseIds.has(courseId)));
      }
      assert.ok(assigned.every(item=>C.byId[item.subjectId].semesterId===item.semesterId));
    }
    p.schoolChoices[group.id]=first.id;
  }
  const restored=JSON.parse(JSON.stringify(p));
  assert.equal(C.validate(restored).total,total);
  if (id==="geumsan-business") {
    const [major,fusion]=reference.choices;
    for (const a of major.options) for (const b of major.options.filter(opt=>opt.id!==a.id)) {
      restored.schoolChoices[major.id]=[a.id,b.id];
      for (const f of fusion.options) {
        restored.schoolChoices[fusion.id]=f.id;
        const complete=C.validate(restored);
        assert.deepEqual(Array.from(complete.terms,t=>t.total),[32,32,32,32,32,32]);
        assert.equal(complete.total,192);
        assert.ok(!complete.issues.some(item=>item.severity==="ERROR"));
      }
    }
    delete restored.schoolChoices[fusion.id];
    assert.equal(C.validate(restored).total,188);
  }
  const generic=C.setProfile(restored,"vocational",reference.major);
  assert.equal(generic.profileId,"simulation");
  assert.equal(C.validate(generic).total,64);
}
console.log("PASS: catalog integrity, credit totals, cohort differences, invalid and duplicate assignments, moves, prerequisites, search");
