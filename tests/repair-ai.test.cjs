const test = require('node:test');
const assert = require('node:assert/strict');
const {createHandler,validateInput,enforceResult,safetyResult,runAI,takeSlot} = require('../lib/repair-ai.cjs');

function identified() {
  const result = safetyResult();
  result.status='identified'; result.safety={stop:false,reason:''};
  result.object={name:'Desk lamp',category:'Home',model:'',confidence:'medium',evidence:'A lamp base and shade are visible.'};
  result.summary='This appears to be a desk lamp.';
  return result;
}
function plan() {
  const result = identified(); result.status='plan';
  result.plan={cause:'The plug may be disconnected.',uncertainty:'The observation does not establish an internal fault.',difficulty:'easy',estimatedTime:'A few minutes',estimatedCost:'No parts identified',tools:[],parts:[],steps:[{title:'Observe the external connection',instruction:'Check the existing observation without opening the appliance.'}],verification:'Confirm normal operation only if safe to do so.',alternatives:['Ask a repair professional.']};
  return result;
}
const goodInput = {action:'diagnose',object:{name:'Desk lamp',category:'Home',model:''},symptom:'It does not turn on.'};
const authUser = {id:'test-'+Math.random(),email_confirmed_at:'2026-11-21T00:00:00Z'};
function success(result) { return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}]})); }
async function request({body=goodInput,auth=authUser,env={KEYGEN_URL:'https://keygen.example',KEYGEN_TOKEN:'test-minddo-token'},token='test.token',method='POST',upstream=()=>success(plan()),keygen,logger,allowGuests=false}={}) {
  const calls=[];
  const keyCalls=[];
  const fetcher=async (url,options) => {
    if (url.endsWith('/api/lookup-key')) {
      keyCalls.push({url,options});
      if (keygen) return keygen();
      return Response.json({apiKey:keyCalls.length === 1 ? 'test-only-secret' : 'replacement-key',expiresAt:'2100-01-01T00:00:00Z'});
    }
    calls.push({url,options});
    if(url.includes('/auth/v1/user')) return auth===null?new Response('{}',{status:401}):new Response(JSON.stringify(auth));
    return upstream(url,options);
  };
  const headers={};
  const res={setHeader:(name,value)=>{headers[name]=value;},writeHead:(status,values)=>{res.status=status;Object.assign(headers,values);},end:value=>{res.data=JSON.parse(value);}};
  await createHandler({env,fetcher,logger,allowGuests})({method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body},res);
  return {...res,calls,keyCalls,headers};
}
test('rejects unsigned requests before any upstream calls',async()=>{
  const result=await request({token:null}); assert.equal(result.status,401); assert.equal(result.calls.length,0);
});
test('guest diagnosis can run without an account and can be disabled separately',async()=>{
  const guest = await request({token:null,allowGuests:true});
  assert.equal(guest.status,200);
  assert.equal(guest.calls.length,1);
  assert.match(guest.calls[0].url,/api\.openai\.com/);
  const disabled = await request({token:null,allowGuests:true,env:{REPAIR_GUEST_AI:'off'}});
  assert.equal(disabled.status,401);
  assert.equal(disabled.keyCalls.length,0);
  const expired = await request({auth:null,allowGuests:true});
  assert.equal(expired.status,401);
  assert.equal(expired.keyCalls.length,0);
});
test('rejects expired and unconfirmed sessions without spending AI tokens',async()=>{
  for(const auth of [null,{id:'unconfirmed',email_confirmed_at:null}]) {
    const result=await request({auth}); assert.ok([401,403].includes(result.status)); assert.equal(result.calls.length,1);
  }
});
test('missing OpenAI key is reported honestly without a fake result',async()=>{
  const result=await request({env:{}}); assert.equal(result.status,503); assert.equal(result.data.code,'AI_NOT_CONFIGURED'); assert.equal(result.data.result,undefined); assert.equal(result.calls.length,1);
});
test('catalog review returns an editable suggestion and preserves the submitted model', async () => {
  const body = {action:'refine-catalog', draft:{category:'Cleaning',item:'Vacuum',model:'',note:''}, categories:['Home']};
  const result = await request({
    body,
    auth:{...authUser,id:'catalog-test'},
    upstream:() => success({category:'Home',item:'Vacuum cleaner',model:'Invented model',note:''})
  });
  assert.equal(result.status,200);
  assert.deepEqual(result.data.result,{category:'Home',item:'Vacuum cleaner',model:'',note:''});
  assert.equal(JSON.parse(result.calls[1].options.body).text.format.name,'catalog_suggestion');
  const unavailable = await request({body,env:{}});
  assert.equal(unavailable.data.code,'AI_NOT_CONFIGURED');
  assert.equal(unavailable.calls.length,1);
});
test('diagnosis requires a confirmed object name and observations',()=>{
  assert.throws(()=>validateInput({action:'diagnose',object:{},symptom:'A noise'}),/Confirm the object/);
  assert.throws(()=>validateInput({action:'identify'}),/Add a photo/);
  assert.throws(()=>validateInput({action:'other'}),/identification or diagnosis/);
});
test('rejects remote image URLs, SVGs, mislabeled images and oversized history',()=>{
  for(const data of ['https://example.com/picture.jpg','data:image/svg+xml;base64,PHN2Zz4=','data:image/jpeg;base64,aGVsbG8=']) {
    assert.throws(()=>validateInput({...goodInput,photos:[{data}]}));
  }
  assert.throws(()=>validateInput({...goodInput,history:Array(13).fill({question:'Q',answer:'A'})}),/too long/);
  assert.throws(()=>validateInput({...goodInput,photos:Array(5).fill({})}),/four photos/);
});
test('photos, captions and all previous answers reach OpenAI as user data',async()=>{
  const photo={data:'data:image/jpeg;base64,/9j/2Q==',caption:'The label on the base'};
  const result=await request({body:{...goodInput,photos:[photo],history:[{question:'What changes?',answer:'Still no light'}]}});
  assert.equal(result.status,200);
  const call=result.calls[1]; const sent=JSON.parse(call.options.body);
  assert.equal(call.options.headers.Authorization,'Bearer test-only-secret');
  assert.equal(sent.store,false); assert.equal(sent.max_output_tokens,3000);
  assert.equal(sent.text.format.strict,true); assert.equal(sent.input[0].role,'user');
  assert.ok(sent.input[0].content.some(part=>part.type==='input_image'&&part.image_url===photo.data));
  assert.ok(sent.input[0].content.some(part=>part.text?.includes('Still no light')));
  assert.ok(sent.input[0].content.some(part=>part.text?.includes(photo.caption)));
  assert.equal(JSON.stringify(result.data).includes('test-only-secret'),false);
});
test('explicit hazard stops DIY work without calling OpenAI',async()=>{
  const result=await request({body:{...goodInput,hazard:true},env:{}});
  assert.equal(result.status,200); assert.equal(result.data.result.status,'unsafe'); assert.deepEqual(result.data.result.plan.steps,[]); assert.equal(result.calls.length,1);
});
test('AI safety flags remove any returned repair steps',()=>{
  const result=plan(); result.safety={stop:true,reason:'Hazard visible'};
  const safe=enforceResult(result,'diagnose'); assert.equal(safe.status,'unsafe'); assert.deepEqual(safe.plan.steps,[]); assert.equal(safe.plan.difficulty,'professional');
});
test('identification cannot silently skip confirmation by returning a repair plan',()=>{
  assert.throws(()=>enforceResult(plan(),'identify'),/identify the object/);
  assert.equal(enforceResult(identified(),'identify').object.model,'');
});
test('refusal, malformed and incomplete results never become repair plans',async()=>{
  for(const response of [
    {status:'incomplete',output:[]},
    {status:'completed',output:[{content:[{type:'refusal',refusal:'No'}]}]},
    {status:'completed',output:[{content:[{type:'output_text',text:'not json'}]}]}
  ]) {
    const result=await request({auth:{...authUser,id:'result-'+Math.random()},upstream:()=>new Response(JSON.stringify(response))});
    assert.ok([422,502].includes(result.status)); assert.equal(result.data.result,undefined);
  }
});
test('upstream errors do not expose private key or raw provider messages',async()=>{
  const result=await request({upstream:()=>new Response('private provider error test-only-secret',{status:401})});
  assert.equal(result.status,502); assert.equal(JSON.stringify(result.data).includes('test-only-secret'),false);
  assert.equal(result.keyCalls.length,2);
  assert.equal(result.calls.length,3);
});
test('a rejected key is replaced once and the browser receives only the answer',async()=>{
  const result=await request({upstream:(_url, options) => options.headers.Authorization === 'Bearer test-only-secret'
    ? new Response('',{status:401}) : success(plan())});
  assert.equal(result.status,200);
  assert.equal(result.keyCalls.length,2);
  assert.equal(result.keyCalls[0].options.method,'POST');
  assert.equal(result.keyCalls[0].options.headers.Authorization,'Bearer test-minddo-token');
  assert.deepEqual(result.data,{result:plan()});
});
test('a key-service error shows its message and logs its fix once',async()=>{
  const log=[];
  const result=await request({
    logger:{error:(...args) => log.push(args.join(' '))},
    keygen:() => Response.json({error:{message:'Connection disabled',fix:'Enable the integration'}},{status:403})
  });
  assert.equal(result.keyCalls.length,1);
  assert.equal(result.calls.length,1);
  assert.equal(result.data.error,'Connection disabled');
  assert.equal(JSON.stringify(result.data).includes('Enable the integration'),false);
  assert.deepEqual(log,['MindDo key lookup: Enable the integration']);
});
test('guards cap requests per user in each runtime',()=>{
  const id='quota-'+Math.random(); for(let i=0;i<6;i++) assert.equal(takeSlot(id,1000),true);
  assert.equal(takeSlot(id,1000),false); assert.equal(takeSlot(id,62000),true);
});
test('rejects oversized JSON before an OpenAI call',async()=>{
  const result=await request({body:{...goodInput,extra:'x'.repeat(3600000)}}); assert.equal(result.status,413); assert.equal(result.calls.length,1);
});
test('only POST is accepted',async()=>{
  const result=await request({method:'GET'}); assert.equal(result.status,405); assert.equal(result.headers.Allow,'POST'); assert.equal(result.calls.length,0);
});
