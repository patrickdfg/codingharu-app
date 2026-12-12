import { mediaKind, uploadMedia, privateMediaSource, rememberPlayback } from './media-upload.js';
import { el, action, statusLine } from './staff-dom.js';

export async function fetchContentBlob(api, item, file, preview = false) {
  const chunks = [];
  let received = 0;
  const route = preview ? 'content-preview-file' : 'content-file';
  for (let part = 0; received < file.size; part++) {
    const { data, chunkSize } = await api(route, { id: item.id, version: item.version, fileId: file.id, part });
    const binary = atob(data);
    if (!binary.length || binary.length !== Math.min(chunkSize, file.size - received)) throw new Error('첨부 전송이 중단되었습니다. 다시 열어 주세요.');
    chunks.push(Uint8Array.from(binary, char => char.charCodeAt(0)));
    received += binary.length;
  }
  return new Blob(chunks, { type: file.mime });
}

export async function uploadFile(api, file, progress) {
  if (mediaKind(file)) return uploadMedia(api,file,progress);
  const mimeByExtension = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain', mp3: 'audio/mpeg', mp4: 'video/mp4' };
  const mime = mimeByExtension[file.name.split('.').pop().toLowerCase()];
  if (!mime || !file.size || file.size > 32 * 1024 * 1024) throw new Error('지원하는 형식과 파일당 32 MiB 한도를 확인해 주세요.');
  const { id, chunkSize } = await api('content-upload', { name: file.name, size: file.size, mime });
  try {
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const slice = file.slice(offset, offset + chunkSize);
      const encoded = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(new Error('기기에서 파일을 읽지 못했습니다.'));
        reader.readAsDataURL(slice);
      });
      await api('content-upload-part', { id, part: offset / chunkSize, data: encoded });
      progress?.(file.name + ' · ' + Math.round(100 * Math.min(offset + chunkSize, file.size) / file.size) + '%');
    }
    return id;
  } catch (err) {
    await api('content-upload-cancel', { id }).catch(() => {});
    throw err;
  }
}

// 화면을 닫은 뒤 완료된 다운로드는 표시하지 않는다. 기기 저장은 명시적인 링크로만 수행한다.
export function fileViewer(api, item, preview = false, onPlayable) {
  const root = el('div', null, 'stack');
  const urls = [];
  let closed = false;
  for (const f of item.files) {
    const section = el('section');
    const status = statusLine();
    const open = action('첨부 열기 · ' + f.name, async () => {
      status.textContent = '첨부를 불러오고 있습니다.';
      const source = f.streaming ? await privateMediaSource(api,item,f,preview) : null;
      const blob = source ? null : await fetchContentBlob(api,item,f,preview);
      if (closed || !root.isConnected) return;
      const url = source?.url || URL.createObjectURL(blob);
      if(blob) urls.push(url);
      let viewer;
      if (f.mime.startsWith('image/')) {
        viewer = el('img');
        viewer.alt = f.name;
      } else if (f.mime === 'application/pdf') {
        viewer = el('object');
        viewer.type = f.mime;
        viewer.data = url;
        viewer.setAttribute('aria-label', f.name);
        viewer.style.width = '100%';
        viewer.style.height = '60vh';
        viewer.append(el('p', '이 브라우저에서는 아래 링크로 PDF를 열어 주세요.'));
      } else if (f.mime.startsWith('video/') || f.mime.startsWith('audio/')) {
        viewer = el(f.mime.startsWith('video/') ? 'video' : 'audio');
        viewer.controls = true;
        viewer.playsInline = true;
        viewer.preload = preview ? 'auto' : 'metadata';
        if (onPlayable) viewer.addEventListener('canplay',()=>onPlayable(f),{once:true});
        if (source) rememberPlayback(viewer,source);
        viewer.onerror=()=>{ section.append(el('p','재생할 수 없습니다. 자료를 다시 열거나 담당자에게 문의해 주세요.')); };
      } else {
        viewer = el('pre', await blob.text());
        viewer.style.whiteSpace = 'pre-wrap';
      }
      if ('src' in viewer) viewer.src = url;
      viewer.style.maxWidth = '100%';
      const link = el('a', f.name + ' 저장');
      link.href = url;
      link.download = f.name;
      const download = el('p');
      download.append(link);
      section.replaceChildren(download, viewer);
    }, status);
    section.append(open, status);
    root.append(section);
  }
  return { root, close() { closed = true; for (const url of urls) URL.revokeObjectURL(url); } };
}

