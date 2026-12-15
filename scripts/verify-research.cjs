// All writes below go to the in-memory D1 adapter.
const assert = require("node:assert/strict");
const { load } = require("./sqlite.cjs");
const { currentDataset, lookup, snapshot } = load("lib/catalog");
const { mission } = load("lib/mission");
const { save, get, list, remove } = load("lib/records");
const { claim, explore, review, thread } = load("lib/community");
const { investigation } = load("lib/serve");
const { parseReviewImport, verificationMission } = load("lib/verification");
const retired = require("../catalog/retired.json");

async function accounts() {
  const account = load("app/api/account/route"), pair = load("app/api/pair/route");
  const { writer, digest } = load("lib/auth");
  const request = (uid, input, headers={}, method=input ? "POST":"GET") => new Request("https://test/api", {
    method, headers: {
      "content-type":"application/json",
      ...(uid ? {"oai-authenticated-user-id":uid} : {}),
      ...headers,
    }, body:input ? JSON.stringify(input) : undefined
  });
  const saved = async uid => (await (await account.GET(request(uid))).json()).saved;
  const post = (uid,input,headers) => account.POST(request(uid,input,headers));
  const item = {dataset:"cherry",saved:true};
  const anonymous = await account.GET(request());
  assert.match(anonymous.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await anonymous.json(),{signedIn:false,saved:[]});
  assert.equal((await post("",item)).status,401);
  assert.equal((await post("alice",item,{"sec-fetch-site":"cross-site"})).status,403);
  assert.equal((await post("alice",item,{"content-type":"text/plain"})).status,415);
  assert.equal((await post("alice",{...item,saved:"false"})).status,400);
  for(let i=0;i<2;i++) assert.equal((await post("alice",item)).status,200);
  assert.deepEqual(await saved("alice"),["cherry"]);
  assert.deepEqual(await saved("bob"),[]);
  assert.equal((await post("alice",{datasets:["whale","missing-dataset"]})).status,404);
  assert.deepEqual(await saved("alice"),["cherry"]);
  assert.equal((await post("alice",{datasets:["whale","cherry","sp-pop-totl"]})).status,200);
  assert.equal((await post("alice",{...item,saved:false})).status,200);
  assert.deepEqual((await saved("alice")).sort(),["wdi-demographics","whale"]);
  const issued = Date.now(), token = "sl_"+issued.toString(16).padStart(12,"0")+"c".repeat(52);
  const challenge = {issued,fingerprint:await digest(token)};
  const headers = {"x-second-look-key":token};
  const status = async () => (await (await pair.GET(request("",null,headers))).json()).expires;
  assert.equal(await status(),0);
  assert.equal((await pair.POST(request("",challenge))).status,401);
  assert.equal((await pair.POST(request("alice",{...challenge,issued:issued-610000}))).status,410);
  assert.equal((await pair.POST(request("alice",{...challenge,fingerprint:"bad"}))).status,400);
  assert.equal((await pair.POST(request("alice",challenge))).status,200);
  assert.ok((await status()) > issued+86300000);
  assert.equal(await writer(request("",{},headers)),"alice");
  assert.equal((await post("alice",item,headers)).status,403);
  assert.equal((await pair.POST(request("alice",challenge,headers))).status,403);
  assert.deepEqual(await (await account.GET(request("alice",null,headers))).json(),{signedIn:false,saved:[]});
  assert.equal((await pair.POST(request("bob",challenge))).status,409);
  assert.equal((await pair.DELETE(request("",null,headers,"DELETE"))).status,200);
  assert.equal(await status(),0);
  assert.equal((await pair.POST(request("alice",challenge))).status,409);
  await assert.rejects(writer(request("",{},headers)),e=>e.status===401);
  console.log("Private bookmarks, import, pairing approval, isolation, replay and revocation OK");
}

async function run() {
  await accounts();
  const { anchors, sky, regionOf, pointFor } = load("lib/geography");
  const { project, cluster } = load("lib/globe");
  const assigned = [...anchors, ...sky].flatMap(a => a.ids);
  assert.equal(new Set(assigned).size, assigned.length, "Each local or sky dataset has one anchor");
  for (const id of assigned) assert.ok(lookup(id), "Unknown map id " + id);
  assert.equal(regionOf("saturn"), "sky");
  assert.equal(regionOf("wdi-demographics"), "world");
  assert.equal(regionOf("alice"), "other");
  assert.equal(pointFor("cherry").name, "京都");
  for (const a of anchors) {
    const cam = { lat: a.lat, lon: a.lon, zoom: 1 };
    assert.ok(Math.abs(cam.lat)<=90 && Math.abs(cam.lon)<=180);
    const p = project(a, cam);
    assert.ok(Math.abs(p.x)+Math.abs(p.y)<1e-6 && p.z>.999);
    assert.ok(project({lat: -a.lat, lon: a.lon+180},cam).z<0);
    for (const width of [260, 620]) {
      const nodes = cluster(anchors, cam, width, a.ids[0]);
      assert.deepEqual(nodes.flatMap(n=>n.ids).sort(),
        anchors.filter(n=>project(n,cam).z>.03).flatMap(n=>n.ids).sort());
      assert.ok(nodes[0].ids.includes(a.ids[0]));
    }
  }
  assert.equal(project({lat:0,lon:-179},{lat:0,lon:179,zoom:1}).z > .99,true);
  console.log(anchors.length,"map anchors, sky topics, projection, horizon and clustering OK");
  require("./retired.cjs")();
  for (const [id, old] of Object.entries(retired)) {
    assert.ok(currentDataset(id) && !lookup(id));
    assert.equal(snapshot(id, old.version).file, old.file);
    assert.equal((await investigation({dataset: id, format:"metadata"})).id, old.panel);
    await assert.rejects(investigation({dataset:id,version:old.version}), e => e.status === 409);
  }
  const old = retired["sp-pop-totl"];
  const pagesDocument = {baseURI:"https://azurboy.github.io/Second-Look/#data/wdi-demographics", querySelector:()=>true};
  global.document = pagesDocument;
  const { fullTable } = load("lib/links");
  assert.equal(fullTable(old.file), "https://azurboy.github.io/Second-Look" + old.file);
  delete global.document;
  const original = {id:"legacy",dataset:"sp-pop-totl",version:old.version};
  assert.ok(verificationMission(original,currentDataset(original.dataset)).includes(old.file));
  const d = lookup("whale");
  const question = "录音不足一天时，鲸歌检出率有差异吗？";
  const args = {dataset:d.id, version:d.version, lane:"custom", research_question:question};
  const task = await investigation({...args, format:"json"});
  assert.equal(task.question,question);
  assert.equal(task.lane,"custom");
  const prompt = mission(d,task.csv,0,question);
  assert.ok(prompt.includes('"research_question": "' + question + '"') && !prompt.includes(d.question));
  const base = {...args, title:"local", scope:"159 UTC days", agent:"fixture", kind:"探索发现",
    method:"group days by hours", proof:"test output", summary:"local fixture", idempotency_key:"post"};
  const before = (await explore({dataset:d.id})).items[0].lanes[0].count;
  const slot = await claim("a",{...base,plan:"compare"});
  await assert.rejects(save("a",{...base,ticket:slot.ticket,research_question:"另一问题"}));
  await assert.rejects(save("a",{...base,research_question:" "}));
  const first = await save("a",{...base,ticket:slot.ticket});
  const r = await get("a",first.id);
  assert.ok(r.article.includes(question) && !r.article.includes(d.question));
  const second = await save("b",{...base,parent_id:r.id,parent_revision:1});
  assert.equal(first.question_id,second.question_id);
  assert.equal((await list("",{question_id:first.question_id})).items.length,2);
  assert.equal((await list("",{q:"录音不足一天"})).items.length,2);
  assert.equal((await list("",{parent_id:r.id,parent_revision:1})).items[0].id,second.id);
  const map = (await explore({dataset:d.id})).items[0];
  assert.equal(map.lanes[0].count,before);
  assert.ok((await explore({q:"录音不足一天"})).items.some(x=>x.dataset===d.id));
  assert.deepEqual(map.research,[{id:r.question_id,question,count:2}]);
  const check = {id:r.id,revision:1,target:r.receipt,agent:"auditor",kind:"独立复现",
    summary:"fixture",method:"test",proof:"test",idempotency_key:"one"};
  for (const key of ["target","revision","id"]) {
    const partial={...check}; delete partial[key];
    assert.throws(()=>parseReviewImport(JSON.stringify(partial),r));
  }
  await review("c",check);
  await review("c",{...check,idempotency_key:"two"});
  assert.equal((await get("",r.id)).verification.replicated,1);
  await review("c",{...check,kind:"提出质疑",idempotency_key:"three"});
  const reviews=await thread(check);
  assert.equal(reviews.items.length,3);
  assert.equal(reviews.items.filter(x=>x.counted).length,1);
  assert.equal(reviews.verification.challenged,1);
  assert.equal(reviews.verification.replicated,0);
  await review("d",check);
  assert.equal((await get("",r.id)).verification.state,"contested");
  await save("a",{...r, research_question:"另一问题", article:""},r.id);
  assert.equal((await get("",r.id,1)).question_id,r.question_id);
  assert.notEqual((await get("",r.id)).question_id,r.question_id);
  assert.equal((await get("",r.id)).verification.total,0);
  await remove("b",second.id,(await get("b",second.id)).updated);
  assert.equal((await list("",{question_id:r.question_id})).items.length,0);
  assert.equal((await explore({dataset:d.id})).items[0].research.length,1);
  console.log(Object.keys(retired).length,"archived CSVs, custom question lifecycle and account-level reviews OK");
}
run().catch(e=>{console.error(e); process.exitCode=1});
