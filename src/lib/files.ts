import type { Attachment } from '../types';
import { uid } from './utils';

const MAX_TEXT_CHARS = 12000;

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function attachmentFromFile(file: File): Promise<Attachment> {
  const base: Attachment = {
    id: uid('att_'),
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
  };

  if (file.type.startsWith('image/')) {
    return { ...base, dataUrl: await fileToDataUrl(file) };
  }

  const ext = file.name.split('.').pop()?.toLowerCase();
  try {
    if (ext === 'pdf') {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await pdfjs.getDocument({ data: bytes }).promise;
      let text = '';
      for (let i = 1; i <= Math.min(doc.numPages, 40); i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map((item) => ('str' in item ? item.str : '')).join(' ') + '\n';
      }
      return { ...base, text: text.slice(0, MAX_TEXT_CHARS) };
    }
    if (ext === 'docx') {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return { ...base, text: result.value.slice(0, MAX_TEXT_CHARS) };
    }
    if (['txt', 'md', 'csv', 'json', 'log', 'yaml', 'yml', 'ts', 'tsx', 'js', 'jsx', 'py', 'html', 'css'].includes(ext ?? '')) {
      return { ...base, text: (await file.text()).slice(0, MAX_TEXT_CHARS) };
    }
    return { ...base, text: `[Unsupported file type: ${file.name}]` };
  } catch (error) {
    return { ...base, text: `[Could not read ${file.name}: ${error instanceof Error ? error.message : 'unknown error'}]` };
  }
}

export function attachmentsToPrompt(attachments: Attachment[]): string {
  const parts = attachments
    .filter((a) => a.text)
    .map((a) => `--- ${a.name} ---\n${a.text}`);
  return parts.length ? `\n\n[Attached documents]\n${parts.join('\n\n')}` : '';
}
