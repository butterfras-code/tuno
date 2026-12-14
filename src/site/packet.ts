// Separate official-only entry point, fetched on the first custom download.
import { PDFDocument } from 'pdf-lib';

export async function assemble(urls: string[]): Promise<Blob> {
  const packet = await PDFDocument.create();
  // Copy in catalog order and release each source before fetching the next one.
  for (const url of urls) {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error('Sheet unavailable');
    const source = await PDFDocument.load(await response.arrayBuffer());
    if (source.getPageCount() !== 1) throw new Error('Unexpected sheet length');
    const [page] = await packet.copyPages(source, [0]);
    packet.addPage(page!);
  }
  return new Blob([new Uint8Array(await packet.save())], { type: 'application/pdf' });
}
