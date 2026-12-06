(()=>{'use strict';
  // Public visitor page. Backend integration remains optional until configured.
  const config=window.MARCO_CONFIG||{};
  const api=String(config.apiBase||'').replace(/\/+$/,'');
  const $=id=>document.getElementById(id);
  const text={
    live:'Requests open',closed:'Requests paused',setup:'Requests not yet active',offline:'Service unavailable',
    loading:'Loading songs…',none:'No matching songs found.',browse:'Song requests will be available here soon. Feel free to browse the repertoire.',
    stale:'The live list is temporarily unavailable. Showing the saved repertoire.',
    failed:'The song list could not be loaded. Please reload the page.',
    limited:'Too many requests from this device. Please try again later.',duplicate:'This song has already been requested.',success:'Thank you! Your song request has been received.',
    sendError:'Could not send your request. Please try again.'
  };
  let songs=[],canRequest=false,selected=null,sending=false,statusCode='setup',syncing=false;
  const STATUS_REFRESH_MS=15000;
  document.documentElement.lang='en';
  function normalize(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('en').replace(/[’‘]/g,"'")}
  function notice(message,kind=''){
    const el=$('notice');if(!el)return;el.textContent=message;el.className='notice'+(kind?' '+kind:'');el.hidden=!message;
  }
  function status(code){statusCode=code;$('status').textContent=text[code]||text.offline;$('status-dot').classList.toggle('live',code==='live')}
  function render(){
    const query=normalize($('search').value.trim());
    const shown=songs.filter(s=>s.available!==false&&(!query||normalize(s.title+' '+s.artist).includes(query)))
      .sort((a,b)=>a.title.localeCompare(b.title,'en',{sensitivity:'base',numeric:true}));
    $('count').textContent=shown.length+' songs';const list=$('songs');list.replaceChildren();
    if(!shown.length){const empty=document.createElement('li');empty.className='no-results';empty.textContent=songs.length?text.none:text.loading;list.appendChild(empty);return}
    for(const s of shown){
      const li=document.createElement('li');li.className='song';
      const details=document.createElement('div');const title=document.createElement('div');title.className='song-title';title.textContent=s.title;
      const artist=document.createElement('div');artist.className='song-artist';artist.textContent=s.artist;details.append(title,artist);
      const button=document.createElement('button');button.type='button';button.className='wish';button.textContent='Request';
      button.disabled=!canRequest;button.setAttribute('aria-label','Request: '+s.title+' – '+s.artist);
      button.addEventListener('click',()=>openModal(s));li.append(details,button);list.appendChild(li);
    }
  }
  function openModal(s){
    if(!canRequest)return;
    selected=s;
    $('modal-song').textContent=s.title;
    $('modal-artist').textContent=s.artist;
    $('send').hidden=false;
    $('send').disabled=false;
    $('send').textContent='Send request';
    $('cancel').textContent='Cancel';
    modalFeedback('');
    $('modal').hidden=false;
    $('send').focus();
  }
  function closeModal(){
    if(sending)return;
    $('modal').hidden=true;
    selected=null;
    modalFeedback('');
  }
  async function getJson(url){const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);return response.json()}
  function showRepertoire(enabled){
    $('closed-card').hidden=enabled;
    $('search-card').hidden=!enabled;
    $('songs').hidden=!enabled;
    $('disclaimer').hidden=!enabled;
  }
  function closedMessage(unavailable=false){
    $('closed-title').textContent=unavailable?'Song requests are temporarily unavailable':'Song requests are currently closed';
    $('closed-description').textContent=unavailable
      ?'Please try again later. Thank you for listening!'
      :'Thanks for listening! Please check back later.';
  }
  // Check availability first; when disabled, neither the song list nor search field is shown.
  // Refresh while the page is open so an already-open guest browser also reflects changes.
  async function syncRequests(){
    if(syncing)return;
    if(document.visibilityState==='hidden')return;
    syncing=true;
    try{
      if(!api){
        canRequest=false;status('setup');closedMessage(true);showRepertoire(false);
        notice('');return;
      }
      const current=await getJson(api+'/status');
      const enabled=Boolean(current.requestsEnabled);
      if(!enabled){
        canRequest=false;status('closed');closedMessage();showRepertoire(false);
        notice('');
        if(!$('modal').hidden&&!sending)closeModal();
        return;
      }
      // Do not display a potentially stale repertoire until we have a verified open status.
      if(!canRequest||!songs.length){
        const values=await getJson(api+'/songs');
        songs=Array.isArray(values)?values:(values.songs||[]);
      }
      canRequest=true;status('live');showRepertoire(true);notice('');render();
    }catch(error){
      console.error('Song request status could not be refreshed:',error);
      canRequest=false;status('offline');closedMessage(true);showRepertoire(false);
      notice('');
      if(!$('modal').hidden&&!sending)closeModal();
    }finally{syncing=false;}
  }
  // Random per-browser identifier for abuse protection; no name or login required.
  // Several guests on the same hotel Wi-Fi can request songs independently.
  let sessionVisitorId=null;
  function generateVisitorId(){
    // Some mobile browsers / in-app browsers do not support crypto.randomUUID().
    // UUID format is validated by the Worker, so always return a valid v4 UUID.
    if(typeof crypto!=='undefined' && typeof crypto.randomUUID==='function'){
      return crypto.randomUUID();
    }
    const bytes=new Uint8Array(16);
    if(typeof crypto!=='undefined' && typeof crypto.getRandomValues==='function'){
      crypto.getRandomValues(bytes);
    }else{
      // Last-resort compatibility fallback; this identifier is not a credential.
      for(let i=0;i<16;i++)bytes[i]=Math.floor(Math.random()*256);
    }
    bytes[6]=(bytes[6]&15)|64; // UUID version 4
    bytes[8]=(bytes[8]&63)|128; // UUID variant
    const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
  }
  function visitorId(){
    if(sessionVisitorId)return sessionVisitorId;
    const key='marco_request_visitor_id';
    const valid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    try{
      let id=localStorage.getItem(key);
      if(!id||!valid.test(id)){
        id=generateVisitorId();
        localStorage.setItem(key,id);
      }
      sessionVisitorId=id;
    }catch(_){
      // Private browsing can block localStorage; retain the ID for this tab.
      sessionVisitorId=generateVisitorId();
    }
    return sessionVisitorId;
  }
  function modalFeedback(description,kind='error',title='Something went wrong!'){
    const node=$('modal-feedback');
    node.replaceChildren();
    node.className='modal-feedback'+(kind==='success'?' success':'');
    if(!description){node.hidden=true;return;}
    const symbol=document.createElement('span');
    symbol.className='feedback-symbol';
    symbol.textContent=kind==='success'?'✓':'!';
    symbol.setAttribute('aria-hidden','true');
    const copy=document.createElement('span');
    copy.className='feedback-copy';
    const heading=document.createElement('strong');
    heading.className='feedback-title';
    heading.textContent=title;
    const detail=document.createElement('span');
    detail.className='feedback-description';
    detail.textContent=description;
    copy.append(heading,detail);
    node.append(symbol,copy);
    node.hidden=false;
  }
  function waitLabel(seconds){
    const minutes=Math.max(1,Math.ceil(Number(seconds||0)/60));
    return minutes+' minute'+(minutes===1?'':'s');
  }
  function readableError(response,result){
    if(result.code==='song_recently_played')
      return {title:'This song was recently played!',message:'Please choose another song or try again in '+waitLabel(result.retryAfterSeconds)+'.'};
    if(result.code==='guest_cooldown')
      return {title:'Please wait a little!',message:'You can send another song request in '+waitLabel(result.retryAfterSeconds)+'.'};
    if(result.code==='same_song_pending')
      return {title:'Already requested',message:'This song is already on the wish list. Please choose another.'};
    if(response.status===429)
      return {title:'Please wait a little!',message:text.limited};
    return {title:'Something went wrong!',message:text.sendError};
  }
  async function sendRequest(){
    if(!selected||!api||sending)return;
    sending=true;$('send').disabled=true;$('send').textContent='Sending…';modalFeedback('');
    let success=false;
    try{
      const response=await fetch(api+'/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({songId:selected.id,visitorId:visitorId()})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.ok){
        const feedback=readableError(response,result);
        modalFeedback(feedback.message,'error',feedback.title);
      }else{
        success=true;
        modalFeedback('Thank you! Enjoy the music.','success','Song request sent!');
      }
    }catch(error){
      console.error('Song request failed:',error);
      modalFeedback('Your request could not be sent. Please check your connection and try again.','error','Connection problem!');
    }
    finally{
      sending=false;
      $('send').disabled=false;
      $('send').textContent='Send request';
      if(success){
        $('send').hidden=true;
        $('cancel').textContent='Close';
        $('cancel').focus();
      }
    }
  }
  $('search').addEventListener('input',render);
  $('cancel').addEventListener('click',closeModal);
  $('send').addEventListener('click',sendRequest);
  $('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
  syncRequests();
  setInterval(syncRequests,STATUS_REFRESH_MS);
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')syncRequests();
  });
})();
