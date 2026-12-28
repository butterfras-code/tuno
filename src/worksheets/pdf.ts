let cachedNunitoDataUrl: Promise<string | null> | undefined;

function extractNunitoFromStylesheets(): string | null {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule.constructor?.name !== 'CSSFontFaceRule' && !('style' in rule && rule.type === 5)) continue;
        const style = (rule as CSSFontFaceRule).style;
        const family = style.getPropertyValue('font-family').replace(/['"]/g, '').trim();
        const range = style.getPropertyValue('unicode-range').trim();
        const src = style.getPropertyValue('src');
        if (family === 'Nunito' && !range) {
          const match = /url\(["']?(data:font\/[^"')]+)["']?\)/.exec(src);
          if (match?.[1]) return match[1];
        }
      }
    } catch { /* Cross-origin or inaccessible stylesheet. */ }
  }
  return null;
}

function loadNunitoDataUrl(): Promise<string | null> {
  return cachedNunitoDataUrl ??= (async () => {
    const inline = extractNunitoFromStylesheets();
    if (inline) return inline;
    const link = document.querySelector<HTMLLinkElement>('link[href*="fonts/text-"]');
    const cssUrl = link?.href;
    if (!cssUrl) return null;
    try {
      const css = await (await fetch(cssUrl)).text();
      const re = /@font-face\s*\{[^}]*font-family\s*:\s*['"]?Nunito['"]?\s*;[^}]*\}/g;
      for (const match of css.matchAll(re)) {
        const block = match[0];
        if (/unicode-range/i.test(block)) continue;
        const data = /url\(["']?(data:font\/[^"')]+)["']?\)/.exec(block);
        if (data?.[1]) return data[1];
      }
    } catch { /* Fall back to system font if offline without cached font CSS. */ }
    return null;
  })();
}

// The preview is the source for both vector browser printing and a self-contained
// 300 dpi grayscale download. Embed Nunito for the isolated SVG image decoder.
async function rasterPage(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const nunito = await loadNunitoDataUrl();
  if (nunito) {
    const style = document.createElementNS(svg.namespaceURI,'style');
    style.textContent = `@font-face{font-family:Nunito;font-weight:200 1000;src:url("${nunito}") format("truetype")}`;
    copy.prepend(style);
  }
  const image = new Image();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}));
  const canvas = document.createElement('canvas');
  canvas.width = 2550;
  canvas.height = 3300;
  const ctx = canvas.getContext('2d')!;
  try {
    image.src = url;
    await image.decode();
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
  } finally { URL.revokeObjectURL(url); }
  const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const gray = new Uint8Array(canvas.width*canvas.height);
  for (let i=0;i<gray.length;i++) gray[i] = pixels[i*4]!;
  const stream = new Blob([gray]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Response(stream).blob();
}

export async function download(pages: SVGSVGElement[], filename: string) {
  // Rasterize sequentially to avoid allocating both full-size canvases at once.
  const images: Blob[] = [];
  for (const svg of pages) images.push(await rasterPage(svg));
  const pdf = letterPdf(images);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(pdf);
  link.download = filename+'.pdf';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

// Each page has a losslessly compressed image XObject. All offsets
// are byte offsets, including the binary stream and its terminating newline.
function letterPdf(images: Blob[]) {
  const drawing = 'q 612 0 0 792 0 0 cm /Sheet Do Q\n';
  const kids = images.map((_,index) => (4+index*2)+' 0 R').join(' ');
  const objects = [
    new Blob(['<< /Type /Catalog /Pages 2 0 R >>']),
    new Blob([`<< /Type /Pages /Count ${images.length} /Kids [${kids}] >>`]),
    new Blob([`<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`]),
    ...images.flatMap((data,index) => [
      new Blob([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Sheet ${5+index*2} 0 R >> >> /Contents 3 0 R >>`]),
      new Blob([`<< /Type /XObject /Subtype /Image /Width 2550 /Height 3300 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.size} >>\nstream\n`,data,'\nendstream']),
    ]),
  ];
  const size = objects.length+1;
  let file = new Blob(['%PDF-1.4\n']);
  let table = `xref\n0 ${size}\n0000000000 65535 f \n`;
  objects.forEach((body,i)=>{
    table += String(file.size).padStart(10,'0')+' 00000 n \n';
    file = new Blob([file,`${i+1} 0 obj\n`,body,'\nendobj\n']);
  });
  return new Blob([file,table,`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${file.size}\n%%EOF\n`],{type:'application/pdf'});
}
