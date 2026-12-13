const test = require('node:test');
const assert = require('node:assert/strict');
const {extractChecks,researchRepair} = require('../lib/repair-research.cjs');
const {validateInput} = require('../lib/repair-ai.cjs');

function citedLine(text, urls) {
  return {type:'output_text',text,annotations:urls.map(url=>({type:'url_citation',start_index:5,url,title:new URL(url).hostname}))};
}
function completed(...parts) {
  return {status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',content:parts}]};
}

test('cross-checks count distinct cited publishers per claim and preserve manual page references', () => {
  const repeat = ['https://www.example.com/a','https://help.example.com/b','https://manual.example.com/c'];
  const distinct = ['https://manual.example.co.uk/help#page=2','https://guide.repair.example/how','https://shop.other.example/help'];
  const checks = extractChecks(completed(
    citedLine('Confirmed: A clean foot helps adhesion.',repeat),
    citedLine('Confirmed: Remove residue first. ([guide](https://guide.repair.example/how))',distinct),
    citedLine('Conflict: Sources disagree on cure time.',distinct),
    citedLine('Conflict: Only one site mentions this.',repeat)
  ));
  assert.deepEqual(checks.map(check=>check.status),['limited','corroborated','conflict','limited']);
  assert.equal(checks[1].text,'Remove residue first.');
  assert.equal(checks[1].sources[0].url,distinct[0]);
  assert.equal(checks[0].sources.length,1);
  assert.deepEqual(extractChecks({status:'completed',output:[{type:'message',content:[citedLine('Confirmed: Unverified.',distinct)]}]}),[]);
});

test('separate evidence lines are grouped under the right finding', () => {
  const lines = [
    'Confirmed: Clean the surface.',
    'Supports: First manual recommends wiping it.',
    'Supports: Second guide recommends a clean surface.',
    'Supports: Third guide removes old residue.',
    'Limited: One guide suggests a specific cure time.',
    'Supports: This applies to one pad brand.'
  ];
  const urls = [null,'https://first.example/manual','https://second.example/guide','https://third.example/guide',null,'https://other.example/guide'];
  let index = 0;
  const annotations = lines.flatMap((line,i) => {
    const start_index = index;
    index += line.length+1;
    return urls[i] ? [{type:'url_citation',start_index,url:urls[i]}] : [];
  });
  const [confirmed,limited] = extractChecks(completed({type:'output_text',text:lines.join('\n'),annotations}));
  assert.equal(confirmed.status,'corroborated');
  assert.equal(confirmed.sources[2].note,'Third guide removes old residue.');
  assert.equal(limited.status,'limited');
  assert.equal(limited.sources.length,1);
});

test('search receives public product details and a general topic, while preferences and prior repair outcomes stay out of the search request', async () => {
  const example = validateInput({
    action:'diagnose',research:true,object:{name:'Dining chair',model:'Chair 900 serial number PRIVATE-123'},
    symptom:'The felt pad came off after a party with PRIVATE-ALICE.',
    preferences:{budget:0,currency:'USD',tools:'PRIVATE-TOOL'},
    priorRepairs:[{status:'Fixed',cause:'Worn pad',outcome:'PRIVATE-NOTE'}]
  });
  assert.equal(example.preferences.budget,0);
  assert.equal(example.priorRepairs[0].outcome,'PRIVATE-NOTE');
  let called = false;
  const sources = await researchRepair(example,'test','model',async (_url, options) => {
    called = true;
    const payload = JSON.parse(options.body);
    assert.equal(payload.store,false);
    assert.equal(payload.tool_choice.type,'web_search');
    assert.equal(payload.input.includes('PRIVATE'),false);
    assert.deepEqual(JSON.parse(payload.input),{type:'Dining chair',model:'Chair 900',topic:'felt pads and floor protectors'});
    return Response.json(completed(citedLine('Limited: Check fit.', ['https://example.org/help'])));
  });
  assert.equal(called,true);
  assert.equal(sources.length,1);
});

test('the saved-item matcher honors the exact item ID, and old history only matches a unique known model',async () => {
  const {itemRepairs, readRepairPreferences, diagnosisPreferences} = await import('../repair-context.js');
  const chair = {id:'first',item:'Chair',model:'ABC'};
  const other = {...chair,id:'second'};
  const records = [{itemId:'second',status:'Fixed'},{itemId:'first',status:'Fixed'},{name:'chair',model:'ABC'}];
  assert.deepEqual(itemRepairs(chair,[chair,other],records),[records[1]]);
  assert.deepEqual(itemRepairs(chair,[chair],records),records.slice(1));
  const userA = {id:'a',user_metadata:{repairPreferences:{budget:40,skill:'beginner'}}};
  assert.equal(diagnosisPreferences(readRepairPreferences(userA)).budget,40);
  assert.equal(diagnosisPreferences(readRepairPreferences({id:'b',user_metadata:{}})),undefined);
});
