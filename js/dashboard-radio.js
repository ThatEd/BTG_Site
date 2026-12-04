(function(){'use strict';
const local=['localhost','127.0.0.1'].includes(location.hostname),API='https://jocmjietuviegelluiev.supabase.co';
const anon='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpvY21qaWV0dXZpZWdlbGx1aWV2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcxNDc5NDQsImV4cCI6MjEwMjcyMzk0NH0.LOrbnYYc6iE0AZ_90NmRSBMGS1bF0qlyoEXRyf95c_0';
let root,model,selected,shownAt=null,sequence=0;
const $=id=>root.querySelector('#'+id),esc=v=>BTG.esc(String(v??''));
function token(){return CURRENT_USER?.token||'';}
async function rpc(fn,body){
 if(local){const r=await fetch('/api/radio-rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,p_token:token()})});return r.json();}
 if(fn==='radio_roster')return callGateway('radioRoster',{});
 // The publishable key is the same key used by the existing site gateway.
 const key=anon;
 if(!key)throw Error('Radio is not configured yet.');
 const r=await fetch(API+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json',apikey:key,Authorization:'Bearer '+key},body:JSON.stringify(fn==='radio_status'?body:{...body,p_token:token()})});
 const result=await r.json();if(!r.ok)throw Error(result.message||result.error||'Radio request failed');return result;
}
function request(){return {driverId:selected?.driverId,teamId:selected?.teamId,from:$('radio-from')?.value,raceId:$('radio-race')?.value,session:$('radio-session')?.value,lap:$('radio-lap')?.value,lines:Array.from(root.querySelectorAll('.dashboard-radio-text')).map(t=>({text:t.value})).filter(l=>l.text.trim())};}
function status(text){$('radio-result').textContent=text;}
function updateRaces(){const select=$('radio-race');if(!select)return;const races=(model.races||[]).filter(r=>r.series===selected?.series&&Number(r.year)===Number(selected?.year)).sort((a,b)=>a.round-b.round||String(a.date||'').localeCompare(String(b.date||'')));select.innerHTML='<option value="">— choose a race —</option>'+races.map(r=>'<option value="'+esc(r.raceId)+'">'+esc((r.round?'Round '+r.round+' · ':'')+r.name+(r.date?' · '+r.date:''))+'</option>').join('');}
function choose(){
 selected=model.targets[Number($('radio-target').value)];shownAt=null;
 updateRaces();refreshStatus();draw();
}
async function refreshStatus(preserveMessage=false){const rev=++sequence;$('radio-send').disabled=true;if(!selected?.series){status('This driver has no active game series. You can still save an image.');return;}
 try{const result=await rpc('radio_status',{p_series:selected.series});if(rev!==sequence)return;const hasRace=!!$('radio-race')?.value;$('radio-send').disabled=!result.ok||!result.enabled||!hasRace;if(!preserveMessage)status(!result.enabled?'Live radio is off for this series.':hasRace?'Connected radio is on.':'Choose the race to log this message.');}catch(e){if(rev===sequence)status('Could not check radio status: '+e.message);}}
let drawRevision=0;
const logoCache=new Map();
async function draw(){
 const revision=++drawRevision,canvas=$('radio-preview');if(!canvas||!selected)return;
 const req=request(),R=window.RadioCard;
 const row=BTG.DBCache?.data()?.teams?.find(t=>String(t.team_id)===String(selected.teamId));
 const main=row?.color_primary||selected.colour||'#777777',secondary=row?.color_secondary||selected.secondary||main;
 const bg=R.darkenHex(main,.16),ink=selected.teamKey==='F2 Invicta'?'#ffffff':R.bestTextColor(main,secondary,bg);
 const from=model.role==='driver'?'driver':model.role==='tp'?'engineer':req.from;
 const sender=model.role==='tp'?model.senderName:'ENGINEER';
 const messages=(req.lines.length?req.lines:[{text:'...'}]).map(l=>({type:from==='driver'?'driver':'team',quote:R.formatRadioQuote(l.text),sender}));
 const logo=row?.logo?'logos/teams/'+row.logo:selected.logo;
 let image=null;
 if(logo){if(!logoCache.has(logo))logoCache.set(logo,R.loadImage(logo).catch(()=>null));image=await logoCache.get(logo);}
 await R.ready();if(revision!==drawRevision||!canvas.isConnected)return;
 canvas.width=canvas.height=720;
 R.drawCardToCanvas(canvas.getContext('2d'),{W:720,H:720,bg,accent:ink,mainC:main,nameC:ink,numC:ink,stripeC:secondary,driverName:selected.fullName.toUpperCase(),carNum:String(selected.number||''),label:(selected.team||'').toUpperCase(),logoImage:image,messages,teamSender:from==='driver'?null:sender});
}
async function send(){
 if(!selected?.series)return;
 if(!$('radio-race')?.value){status('Choose a race before sending.');return;}
 if(!request().lines.length){status('Enter a message before sending.');return;}
 const sentSeries=selected.series;let cooldown=0;
 $('radio-send').disabled=true;status('Sending…');
 try{
  const result=await rpc('radio_send',{p_series:sentSeries,p_payload:request()});
  if(!result.ok){if(result.error==='too_fast')cooldown=10000;status('Not sent: '+result.error);return;}
  cooldown=10000;shownAt=result.createdAt;draw();
  if($('radio-control-series')?.value===sentSeries)loadHistory();
  status((result.preview?'Saved in local preview':'Saved to Supabase')+' · '+new Date(result.createdAt).toLocaleString()+' · Message '+result.id);
 }catch(e){status('Not sent: '+(e.message||'The radio service did not respond.'));}
 finally{setTimeout(()=>{if(root?.isConnected)refreshStatus(true);},cooldown);}
}

let controlSequence=0,historySequence=0;
async function loadHistory(){
 const rev=++historySequence,series=$('radio-control-series').value,container=$('radio-history');container.textContent='Loading history…';
 try{const result=await rpc('radio_history',{p_series:series});if(rev!==historySequence)return;if(!result.ok)throw Error(result.error||'History unavailable');
  if(!result.messages?.length){container.textContent='No sent messages for this series.';return;}
  container.innerHTML='<ol>'+result.messages.map(m=>'<li><time>'+esc(new Date(m.createdAt).toLocaleString())+'</time> · '+esc(m.sender||'Unknown')+' · '+esc(m.payload?.name||'')+'<ul>'+(m.payload?.lines||[]).map(l=>'<li>'+esc(l.text)+'</li>').join('')+'</ul></li>').join('')+'</ol>';
 }catch(e){if(rev===historySequence)container.textContent='Could not load history: '+e.message;}
}
async function refreshControls(){
 const rev=++controlSequence,series=$('radio-control-series').value,btn=$('radio-toggle');btn.disabled=true;btn.textContent='Checking live radio…';loadHistory();
 try{const result=await rpc('radio_status',{p_series:series});if(rev!==controlSequence)return;if(!result.ok)throw Error(result.error||'Status unavailable');btn.dataset.enabled=result.enabled?'1':'0';btn.textContent=result.enabled?'Turn live radio off':'Turn live radio on';btn.setAttribute('aria-pressed',String(!!result.enabled));btn.disabled=false;}
 catch(e){if(rev===controlSequence){btn.textContent='Live radio unavailable';status('Could not check live radio: '+e.message);}}
}
async function mount(host){
 root=host;const captured=token();root.innerHTML='<p class="muted">Loading your radio permissions…</p>';
 try{model=await rpc('radio_roster',{});if(captured!==token())return;if(!model.ok)throw Error(model.error);
 root.innerHTML='<div class="dashboard-radio"><div class="dashboard-radio-controls"><p>Send team radio to the game or save it as an image.</p><div class="field"><label for="radio-target">Driver</label><select id="radio-target">'+model.targets.map((t,i)=>'<option value="'+i+'">'+esc(t.fullName+(t.team?' · '+t.team:'')+(t.series?' · '+t.series:''))+'</option>').join('')+'</select></div>'+(model.role==='admin'?'<div class="field"><label for="radio-from">Send as</label><select id="radio-from"><option value="engineer">Team principal / engineer</option><option value="driver">Selected driver</option></select></div>':'<p>Sending as <strong>'+esc(model.senderName)+'</strong></p>')+'<div id="radio-lines"><div class="field"><label>Message <textarea class="dashboard-radio-text" maxlength="140" rows="3" placeholder="Your radio message"></textarea></label></div></div><button type="button" id="radio-add" class="action action-quiet">Add message</button><div class="btn-row"><button type="button" id="radio-send" class="action action-lead" disabled>Send to game</button><button type="button" id="radio-image" class="action action-quiet">Save image</button><button type="button" id="radio-status-refresh" class="action action-quiet">Refresh radio status</button></div>'+(model.role==='admin'?'<div class="field"><label for="radio-control-series">Manage live radio for series</label><select id="radio-control-series"><option>F1</option><option>F2</option><option>XGT</option></select></div><button type="button" id="radio-toggle" class="action action-quiet" disabled>Checking live radio…</button><section aria-labelledby="radio-history-heading"><h3 id="radio-history-heading">Recent sent messages</h3><button type="button" id="radio-history-refresh" class="action action-quiet">Refresh history</button><div id="radio-history" aria-live="polite">Loading history…</div></section>':'')+'<p id="radio-result" role="status" aria-live="polite"></p></div><div class="dashboard-radio-preview"><canvas id="radio-preview" aria-label="Radio image preview"></canvas></div></div>';
 const raceFields=document.createElement('div');raceFields.innerHTML='<div class="field"><label for="radio-race">Race</label><select id="radio-race"><option value="">— choose a race —</option></select></div><div class="field"><label for="radio-session">Session</label><select id="radio-session"><option>Race</option><option>Practice</option><option>Qualifying</option><option>Sprint</option><option>Feature Race</option></select></div><div class="field"><label for="radio-lap">Lap (if known)</label><input id="radio-lap" type="number" min="0" max="1000" step="1" placeholder="Unknown"></div>';
 const radioLines=$('radio-lines');radioLines.parentNode.insertBefore(raceFields,radioLines);
 $('radio-status-refresh').onclick=()=>{if($('radio-toggle'))refreshControls();if(selected)refreshStatus();};
 if($('radio-toggle')){
  $('radio-control-series').onchange=refreshControls;
  $('radio-history-refresh').onclick=loadHistory;
  $('radio-toggle').onclick=async()=>{const btn=$('radio-toggle'),series=$('radio-control-series').value;btn.disabled=true;try{const result=await rpc('radio_set_enabled',{p_series:series,p_enabled:btn.dataset.enabled!=='1'});if(!result.ok)throw Error(result.error||'Could not update radio');await refreshControls();if(selected?.series===series)await refreshStatus();}catch(e){status('Could not update live radio: '+e.message);btn.disabled=false;}};
  await refreshControls();
 }
 if(!model.targets.length){status('No current team drivers are available for your account.');$('radio-add').disabled=true;$('radio-image').disabled=true;return;}
 $('radio-target').onchange=choose;$('radio-race').onchange=refreshStatus;root.oninput=()=>{shownAt=null;draw();};$('radio-add').onclick=()=>{const n=root.querySelectorAll('textarea').length;if(n>=4)return;const div=document.createElement('div');div.className='field';div.innerHTML='<label>Message '+(n+1)+' <textarea class="dashboard-radio-text" maxlength="140" rows="3"></textarea></label>';$('radio-lines').appendChild(div);div.querySelector('textarea').focus();if(n===3)$('radio-add').disabled=true;draw();};$('radio-send').onclick=send;
 $('radio-image').onclick=async()=>{await draw();const a=document.createElement('a');a.download='radio-'+selected.fullName.replace(/\s+/g,'-')+'.png';a.href=$('radio-preview').toDataURL('image/png');a.click();};
 choose();
 }catch(e){root.textContent='Could not load radio: '+e.message;}
}
window.DashboardRadio={mount};
})();
