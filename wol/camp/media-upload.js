const partSize=2*1024**2;
const supported={mp4:'video/mp4',mp3:'audio/mpeg'};
export const mediaKind=file=>supported[file.name.split('.').at(-1).toLowerCase()];
const receipts='ss-camp.media.upload.';
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');

async function fingerprint(file) {
  const digests=[];
  for(let offset=0;offset<file.size;offset+=partSize) {
    const bytes=await file.slice(offset,offset+partSize).arrayBuffer();
    digests.push(await crypto.subtle.digest('SHA-256',bytes));
  }
  return hex(await crypto.subtle.digest('SHA-256',await new Blob(digests).arrayBuffer()));
}
function put(url,offset,blob,onProgress) {
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('PUT',url+'?offset='+offset);
    xhr.setRequestHeader('Content-Type','application/octet-stream');
    xhr.timeout=120000;
    xhr.upload.onprogress=e=>onProgress(offset+e.loaded);
    xhr.onload=()=>{
      let data; try {data=JSON.parse(xhr.responseText);} catch {}
      if(xhr.status===200 && data) resolve(data.received);
      else reject(new Error(data?.error||'전송이 중단되었습니다. 같은 파일을 선택해 이어 올려 주세요.'));
    };
    xhr.onerror=xhr.ontimeout=xhr.onabort=()=>reject(new Error('연결이 끊겼습니다. 연결을 확인한 뒤 같은 파일로 다시 시도하면 이어 올립니다.'));
    xhr.send(blob);
  });
}
export async function checkPlayable(file) {
  const mime=mediaKind(file);
  if(!mime) return;
  const node=document.createElement(mime.startsWith('video/')?'video':'audio');
  const url=URL.createObjectURL(file);
  try {
    await new Promise((resolve,reject)=>{
      const finish=ok=>{clearTimeout(timer);ok?resolve():reject(new Error('이 기기에서 재생되지 않습니다. 파일을 열어 형식과 재생 시간을 확인해 주세요.'));};
      const timer=setTimeout(()=>finish(false),15000);
      node.preload='metadata';
      node.onloadedmetadata=()=>finish(Number.isFinite(node.duration) && node.duration>0);
      node.onerror=()=>finish(false);
      node.src=url;
    });
  } finally {node.onloadedmetadata=node.onerror=null;node.removeAttribute('src');node.load();URL.revokeObjectURL(url);}
}
export async function uploadMedia(api,file,progress) {
  const mime=mediaKind(file);
  if(!mime || file.size<4 || file.size>2*1024**3) throw Error('2 GiB 이하의 MP4 영상 또는 MP3 음원을 선택해 주세요.');
  progress?.('원본 파일과 재생 가능 여부를 확인하고 있습니다.');
  await checkPlayable(file);
  const key=receipts+await fingerprint(file);
  const previous=sessionStorage.getItem(key);
  let info;
  if(previous) {
    try {info=await api('content-media-status',{id:previous});}
    catch(err) {if(err.status!==404) throw err;sessionStorage.removeItem(key);}
  }
  if(!info) {
    info=await api('content-media-start',{name:file.name,mime,size:file.size});
    sessionStorage.setItem(key,info.id);
  }
  const report=n=>progress?.(file.name+' · '+Math.floor(n*100/file.size)+'%');
  let received=info.received;
  report(received);
  while(received<file.size) {
    received=await put(info.url,received,file.slice(received,received+info.chunkSize),report);
  }
  progress?.(file.name+' · 전송 완료');
  return info.id;
}

export async function privateMediaSource(api,item,file,preview=false) {
  const ref={id:item.id,version:item.version,fileId:file.id,preview};
  const {url,positionMs}=await api('content-media-access',ref);
  return {url,positionMs,savePosition(ms){return api('content-media-position',{...ref,positionMs:ms});}};
}
export function rememberPlayback(node,source) {
  let last=0,lastSaved,queue=Promise.resolve();
  node.addEventListener('loadedmetadata',()=>{
    if(source.positionMs && Number.isFinite(node.duration)) node.currentTime=Math.min(source.positionMs/1000,Math.max(0,node.duration-0.1));
  },{once:true});
  function save() {
    if(!node.readyState || !Number.isFinite(node.currentTime)) return;
    const ms=Math.round(node.currentTime*1000);
    if(ms===lastSaved) return;
    lastSaved=ms;last=Date.now();
    queue=queue.then(()=>source.savePosition(ms)).catch(()=>{if(lastSaved===ms) lastSaved=undefined;});
  }
  node.addEventListener('timeupdate',()=>{if(!node.paused && Date.now()-last>5000) save();});
  node.addEventListener('seeked',save);
  node.addEventListener('pause',save);
  node.addEventListener('ended',save);
}
