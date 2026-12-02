/* Public, approved files only. Project code runs in an opaque sandbox, never in the host page. */
(() => {
  'use strict';
  const status = document.getElementById('status'), stage = document.getElementById('stage');
  const limit = 50 * 1024 * 1024;
  async function unpack(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    while (end >= Math.max(0, bytes.length - 65557) && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < Math.max(0, bytes.length - 65557)) throw Error('ZIP 파일을 읽을 수 없어요.');
    const count = view.getUint16(end + 10, true), files = [];
    let pos = view.getUint32(end + 16, true), total = 0;
    if (count > 500) throw Error('파일이 너무 많은 작품이에요.');
    for (let i = 0; i < count; i++) {
      if (view.getUint32(pos, true) !== 0x02014b50) throw Error('ZIP 목록을 읽을 수 없어요.');
      const flags = view.getUint16(pos + 8, true), method = view.getUint16(pos + 10, true);
      const size = view.getUint32(pos + 20, true), expected = view.getUint32(pos + 24, true);
      const n = view.getUint16(pos + 28, true), extra = view.getUint16(pos + 30, true), comment = view.getUint16(pos + 32, true);
      const name = new TextDecoder().decode(bytes.slice(pos + 46, pos + 46 + n));
      const local = view.getUint32(pos + 42, true); pos += 46 + n + extra + comment;
      if (name.endsWith('/') || name.startsWith('__MACOSX/')) continue;
      if (name.startsWith('/') || name.includes('\\') || name.split('/').some(p => !p || p === '..' || p === '.')) throw Error('작품 파일 경로를 확인해 주세요.');
      total += expected;
      if (flags & 1 || ![0, 8].includes(method) || total > limit) throw Error('암호화되었거나 실행하기에 너무 큰 ZIP이에요.');
      if (view.getUint32(local, true) !== 0x04034b50) throw Error('ZIP 데이터를 읽을 수 없어요.');
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      if (start + size > bytes.length) throw Error('ZIP 데이터가 불완전해요.');
      let data = bytes.slice(start, start + size);
      if (method === 8) {
        const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const parts = []; let length = 0;
        while (true) { const chunk = await reader.read(); if (chunk.done) break; length += chunk.value.length;
          if (length > expected || length > limit) { await reader.cancel(); throw Error('ZIP 용량이 너무 커요.'); }
          parts.push(chunk.value);
        }
        data = new Uint8Array(length); let at = 0; for (const part of parts) { data.set(part, at); at += part.length; }
      }
      if (data.length !== expected) throw Error('ZIP 파일 크기가 올바르지 않아요.');
      files.push({ name, data });
    }
    return files;
  }
  async function start() {
    try {
      const id = new URLSearchParams(location.search).get('id');
      if (!/^[a-zA-Z0-9-]{1,80}$/.test(id || '')) throw Error('작품 주소를 확인해 주세요.');
      const config = await fetch('../record-config.json', {cache:'no-store'}).then(r => r.json());
      const response = await fetch(config.apiUrl, {method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'galleryPublicFile', id})});
      const file = await response.json();
      if (!response.ok || !file.ok) throw Error('공개된 작품을 열 수 없어요. 공개 상태를 확인해 주세요.');
      const bytes = Uint8Array.from(atob(file.data), c => c.charCodeAt(0));
      if (bytes.length > limit) throw Error('실행하기에 너무 큰 파일이에요.');
      let files;
      if (/\.zip$/i.test(file.name)) files = await unpack(bytes);
      else if (/\.html?$/i.test(file.name)) files = [{name:'index.html',data:bytes}];
      else throw Error('이 파일은 웹 실행을 지원하지 않아요. 엔트리·스크래치는 공유 링크로 등록해 주세요.');
      const entry = files.map(f => f.name).filter(n => /(^|\/)index\.html?$/i.test(n)).sort((a,b)=>a.split('/').length-b.split('/').length)[0] || files.find(f => /\.html?$/i.test(f.name))?.name;
      if (!entry) throw Error('이 ZIP에는 실행할 웹 페이지가 없어요. 웹 작품의 index.html을 포함해 주세요.');
      const types = {html:'text/html',htm:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',mp3:'audio/mpeg',wav:'audio/wav',mp4:'video/mp4',woff:'font/woff',woff2:'font/woff2',wasm:'application/wasm'};
      const entries = new Map(files.map(f => [f.name, f.data])), urls = new Map(), busy = new Set();
      const base = 'https://work.invalid/';
      function resource(ref, from) {
        if (!ref || /^(?:[a-z]+:|#|\/\/)/i.test(ref)) return ref;
        const address = new URL(ref, base + from), name = decodeURIComponent(address.pathname.slice(1));
        if (!entries.has(name)) return address.href;
        if (urls.has(name)) return urls.get(name) + address.hash;
        if (busy.has(name)) throw Error('서로 순환 참조하는 파일이 있어요. 웹 주소로 등록해 주세요.');
        busy.add(name);
        const ext = name.split('.').pop().toLowerCase(); let data = entries.get(name);
        if (ext === 'css') data = css(new TextDecoder().decode(data), name);
        if (ext === 'js' || ext === 'mjs') data = js(new TextDecoder().decode(data), name);
        const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
        let binary = ''; for(let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
        const url = 'data:' + (types[ext] || 'application/octet-stream') + ';base64,' + btoa(binary);
        urls.set(name, url); busy.delete(name); return url + address.hash;
      }
      function css(text, from) {
        return text.replace(/url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/gi, (_,quote,ref) => 'url("' + resource(ref,from) + '")')
          .replace(/@import\s+(['"])([^'"]+)\1/g, (_,quote,ref) => '@import "' + resource(ref,from) + '"');
      }
      function js(text, from) {
        return text.replace(/(\b(?:from|import)\s*|\b(?:import|fetch)\s*\(\s*)(['"])([^'"]+)\2/g, (all,prefix,quote,ref) => prefix + quote + resource(ref,from) + quote);
      }
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(entries.get(entry)), 'text/html');
      doc.querySelectorAll('base').forEach(n=>n.remove());
      for (const node of doc.querySelectorAll('[src],[href],[poster],[srcset],[style],style,script')) {
        for (const attr of ['src','href','poster']) if(node.hasAttribute(attr)) node.setAttribute(attr,resource(node.getAttribute(attr),entry));
        if(node.hasAttribute('srcset')) node.setAttribute('srcset',node.getAttribute('srcset').split(',').map(part=>{const [ref,...rest]=part.trim().split(/\s+/);return [resource(ref,entry),...rest].join(' ');}).join(', '));
        if(node.hasAttribute('style')) node.setAttribute('style',css(node.getAttribute('style'),entry));
        if(node.tagName==='STYLE') node.textContent=css(node.textContent,entry);
        if(node.tagName==='SCRIPT' && !node.src) node.textContent=js(node.textContent,entry);
      }
      const baseNode = doc.createElement('base'); baseNode.href=base+entry; doc.head.prepend(baseNode);
      // Generated games often save progress. Keep that data inside this run, without host storage access.
      const storage = doc.createElement('script'); storage.textContent = `
        for(const name of ['localStorage','sessionStorage']) {
          const values = new Map();
          Object.defineProperty(window,name,{value:{get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(String(k))??null,setItem:(k,v)=>values.set(String(k),String(v)),removeItem:k=>values.delete(String(k)),clear:()=>values.clear()},configurable:false});
        }`;
      doc.head.prepend(storage);

      const target = '<!doctype html>' + doc.documentElement.outerHTML;
      stage.srcdoc = target; stage.hidden = false; status.textContent = '작품 실행 중';
      const restart = document.getElementById('restart'); restart.hidden = false; restart.onclick = () => {stage.srcdoc = target;};
    } catch (e) {status.textContent = e.message || '작품을 실행하지 못했어요. 잠시 뒤 다시 시도해 주세요.';}
  }
  start();
})();
