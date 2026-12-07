import JSZip from 'jszip';
import { CsvQuestionRow } from './cbtLogic';

export type GarudaJenisCode = 1 | 2 | 3 | 4 | 5;

export interface GarudaParsedOption {
  letter: 'A' | 'B' | 'C' | 'D' | 'E';
  htmlContent: string;
  isCorrect: boolean;
  hasArabic: boolean;
  hasImage: boolean;
  hasMath: boolean;
}

export interface GarudaParsedQuestion {
  no: string;
  id_soal: string;
  jenisCode: GarudaJenisCode;
  jenisLabel: string;
  cbtTipeSoal: 'PG' | 'Kompleks';
  soalHtml: string;
  options: GarudaParsedOption[];
  kunciJawaban: string[];
  jawabanText?: string;
  bobot: number;
  pembahasanHtml?: string;
  hasArabic: boolean;
  hasImage: boolean;
  hasMath: boolean;
}

export interface GarudaDocxParseResult {
  fileName: string;
  questions: GarudaParsedQuestion[];
  csvRows: CsvQuestionRow[];
  csvRepresentation: string;
  stats: {
    totalQuestions: number;
    pgCount: number;
    pgKompleksCount: number;
    menjodohkanCount: number;
    isianCount: number;
    uraianCount: number;
    imagesExtracted: number;
    equationsConverted: number;
    arabicBlocksDetected: number;
  };
  warnings: string[];
}

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasArabicCharacters(text: string): boolean {
  return ARABIC_CHAR_REGEX.test(text || '');
}

/**
 * Wraps Arabic text or paragraph with RTL container and .font-arab class
 * so harakat never overlap or clip.
 */
export function wrapArabicRtlIfPresent(htmlOrText: string): string {
  if (!htmlOrText || !hasArabicCharacters(htmlOrText)) return htmlOrText;
  if (htmlOrText.includes('class="font-arab')) return htmlOrText;
  return `<div dir="rtl" class="font-arab text-right text-xl leading-loose">${htmlOrText}</div>`;
}

/**
 * Compresses an image blob/base64 using an HTML5 Canvas (max width 800px, WebP/JPEG quality 0.7)
 * and returns a compact Base64 Data URL so Firestore documents stay lightweight.
 */
export async function compressWordMediaImageToBase64(
  rawDataUrl: string,
  maxWidth = 800,
  quality = 0.7
): Promise<string> {
  const cleanRaw = (rawDataUrl || '').replace(/\s+/g, '');
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return cleanRaw;
  }
  if (cleanRaw.startsWith('data:image/svg+xml')) {
    return cleanRaw;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const encodeAt = (targetMaxW: number, targetQual: number): string => {
          let { width, height } = img;
          if (width > targetMaxW) {
            height = Math.round((height * targetMaxW) / width);
            width = targetMaxW;
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) return cleanRaw;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          let out = canvas.toDataURL('image/webp', targetQual);
          if (!out.startsWith('data:image/webp')) {
            out = canvas.toDataURL('image/jpeg', targetQual);
          }
          return out.replace(/\s+/g, '');
        };

        let compressed = encodeAt(maxWidth, quality);
        if (compressed.length > 35000) {
          const secondPass = encodeAt(Math.min(maxWidth, 640), Math.min(quality, 0.62));
          if (secondPass.length < compressed.length) {
            compressed = secondPass;
          }
        }
        resolve(compressed.length < cleanRaw.length ? compressed : cleanRaw);
      } catch {
        resolve(cleanRaw);
      }
    };
    img.onerror = () => resolve(cleanRaw);
    img.src = cleanRaw;
  });
}

function escapeXmlHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getLocalTagName(node: Element): string {
  return (node.localName || node.tagName.split(':').pop() || '').toLowerCase();
}

function findDirectChild(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.children.length; i++) {
    if (getLocalTagName(parent.children[i]) === localName) {
      return parent.children[i];
    }
  }
  return null;
}

function findDirectChildren(parent: Element, localName: string): Element[] {
  const list: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    if (getLocalTagName(parent.children[i]) === localName) {
      list.push(parent.children[i]);
    }
  }
  return list;
}

function getXmlAttr(el: Element | null, attrLocalName: string): string {
  if (!el) return '';
  return (
    el.getAttribute(`m:${attrLocalName}`) ||
    el.getAttribute(`w:${attrLocalName}`) ||
    el.getAttribute(`r:${attrLocalName}`) ||
    el.getAttribute(attrLocalName) ||
    ''
  );
}

/**
 * Converts a Word OMML (<m:oMath> or <m:oMathPara>) DOM Element directly into
 * valid native HTML5 MathML (<math xmlns="http://www.w3.org/1998/Math/MathML">...</math>)
 */
export function convertOmmlElementToMathML(ommlEl: Element, displayBlock = false): string {
  const walkOmmlNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeXmlHtml(node.nodeValue || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as Element;
    const tag = getLocalTagName(el);

    // Skip formatting/property nodes (<m:rPr>, <m:fPr>, <m:ctrlPr>, <w:rPr>, etc.)
    if (tag.endsWith('pr')) {
      return '';
    }

    // 1. Fraction <m:f><m:num>...</m:num><m:den>...</m:den></m:f>
    if (tag === 'f') {
      const num = findDirectChild(el, 'num');
      const den = findDirectChild(el, 'den');
      return `<mfrac><mrow>${num ? walkChildren(num) : ''}</mrow><mrow>${den ? walkChildren(den) : ''}</mrow></mfrac>`;
    }

    // 2. Superscript <m:sSup><m:e>...</m:e><m:sup>...</m:sup></m:sSup>
    if (tag === 'ssup') {
      const base = findDirectChild(el, 'e');
      const sup = findDirectChild(el, 'sup');
      return `<msup><mrow>${base ? walkChildren(base) : ''}</mrow><mrow>${sup ? walkChildren(sup) : ''}</mrow></msup>`;
    }

    // 3. Subscript <m:sSub><m:e>...</m:e><m:sub>...</m:sub></m:sSub>
    if (tag === 'ssub') {
      const base = findDirectChild(el, 'e');
      const sub = findDirectChild(el, 'sub');
      return `<msub><mrow>${base ? walkChildren(base) : ''}</mrow><mrow>${sub ? walkChildren(sub) : ''}</mrow></msub>`;
    }

    // 4. Sub-Superscript <m:sSubSup><m:e>...</m:e><m:sub>...</m:sub><m:sup>...</m:sup></m:sSubSup>
    if (tag === 'ssubsup') {
      const base = findDirectChild(el, 'e');
      const sub = findDirectChild(el, 'sub');
      const sup = findDirectChild(el, 'sup');
      return `<msubsup><mrow>${base ? walkChildren(base) : ''}</mrow><mrow>${sub ? walkChildren(sub) : ''}</mrow><mrow>${sup ? walkChildren(sup) : ''}</mrow></msubsup>`;
    }

    // 5. Radical / Square or N-th Root <m:rad><m:deg>...</m:deg><m:e>...</m:e></m:rad>
    if (tag === 'rad') {
      const deg = findDirectChild(el, 'deg');
      const base = findDirectChild(el, 'e');
      const degContent = deg ? walkChildren(deg).trim() : '';
      const baseContent = base ? walkChildren(base) : '';
      if (degContent) {
        return `<mroot><mrow>${baseContent}</mrow><mrow>${degContent}</mrow></mroot>`;
      }
      return `<msqrt><mrow>${baseContent}</mrow></msqrt>`;
    }

    // 6. N-ary Operator (Integral, Summation, Product) <m:nary>
    if (tag === 'nary') {
      const naryPr = findDirectChild(el, 'narypr');
      const chrEl = naryPr ? findDirectChild(naryPr, 'chr') : null;
      const chrVal = getXmlAttr(chrEl, 'val') || '∫';
      const sub = findDirectChild(el, 'sub');
      const sup = findDirectChild(el, 'sup');
      const expr = findDirectChild(el, 'e');
      const subHtml = sub ? walkChildren(sub).trim() : '';
      const supHtml = sup ? walkChildren(sup).trim() : '';
      const exprHtml = expr ? walkChildren(expr) : '';

      let opNode = `<mo>${escapeXmlHtml(chrVal)}</mo>`;
      if (subHtml && supHtml) {
        opNode = `<msubsup>${opNode}<mrow>${subHtml}</mrow><mrow>${supHtml}</mrow></msubsup>`;
      } else if (subHtml) {
        opNode = `<msub>${opNode}<mrow>${subHtml}</mrow></msub>`;
      } else if (supHtml) {
        opNode = `<msup>${opNode}<mrow>${supHtml}</mrow></msup>`;
      }
      return `<mrow>${opNode}<mrow>${exprHtml}</mrow></mrow>`;
    }

    // 7. Delimiters / Brackets <m:d>
    if (tag === 'd') {
      const dPr = findDirectChild(el, 'dpr');
      const begEl = dPr ? findDirectChild(dPr, 'begchr') : null;
      const endEl = dPr ? findDirectChild(dPr, 'endchr') : null;
      const sepEl = dPr ? findDirectChild(dPr, 'sepchr') : null;
      const begChr = begEl ? getXmlAttr(begEl, 'val') : '(';
      const endChr = endEl ? getXmlAttr(endEl, 'val') : ')';
      const sepChr = sepEl ? getXmlAttr(sepEl, 'val') || ',' : ',';
      const eNodes = findDirectChildren(el, 'e');
      const innerParts = eNodes.map((eNode) => `<mrow>${walkChildren(eNode)}</mrow>`);
      return `<mrow><mo>${escapeXmlHtml(begChr)}</mo>${innerParts.join(`<mo>${escapeXmlHtml(sepChr)}</mo>`)}<mo>${escapeXmlHtml(endChr)}</mo></mrow>`;
    }

    // 8. Matrix <m:m><m:mr><m:e>...</m:e></m:mr></m:m>
    if (tag === 'm') {
      const rows = findDirectChildren(el, 'mr');
      const rowsHtml = rows
        .map((mr) => {
          const cells = findDirectChildren(mr, 'e');
          const cellsHtml = cells
            .map((cell) => `<mtd>${walkChildren(cell)}</mtd>`)
            .join('');
          return `<mtr>${cellsHtml}</mtr>`;
        })
        .join('');
      return `<mtable>${rowsHtml}</mtable>`;
    }

    // 9. Equation Array <m:eqArr>
    if (tag === 'eqarr') {
      const eqs = findDirectChildren(el, 'e');
      const rowsHtml = eqs
        .map((eq) => `<mtr><mtd>${walkChildren(eq)}</mtd></mtr>`)
        .join('');
      return `<mtable>${rowsHtml}</mtable>`;
    }

    // 10. Accent / Overbar <m:acc> or <m:bar>
    if (tag === 'acc' || tag === 'bar') {
      const expr = findDirectChild(el, 'e');
      const accPr = findDirectChild(el, 'accpr');
      const chrEl = accPr ? findDirectChild(accPr, 'chr') : null;
      const accentChar =
        tag === 'bar' ? '¯' : getXmlAttr(chrEl, 'val') || '→';
      return `<mover><mrow>${expr ? walkChildren(expr) : ''}</mrow><mo>${escapeXmlHtml(accentChar)}</mo></mover>`;
    }

    // 11. Limit Lower / Upper <m:limLow> / <m:limUpp>
    if (tag === 'limlow') {
      const expr = findDirectChild(el, 'e');
      const lim = findDirectChild(el, 'lim');
      return `<munder><mrow>${expr ? walkChildren(expr) : ''}</mrow><mrow>${lim ? walkChildren(lim) : ''}</mrow></munder>`;
    }
    if (tag === 'limupp') {
      const expr = findDirectChild(el, 'e');
      const lim = findDirectChild(el, 'lim');
      return `<mover><mrow>${expr ? walkChildren(expr) : ''}</mrow><mrow>${lim ? walkChildren(lim) : ''}</mrow></mover>`;
    }

    // 12. Function Application <m:func><m:fName>...</m:fName><m:e>...</m:e></m:func>
    if (tag === 'func') {
      const fName = findDirectChild(el, 'fname');
      const expr = findDirectChild(el, 'e');
      return `<mrow><mrow>${fName ? walkChildren(fName) : ''}</mrow><mo>&#x2061;</mo><mrow>${expr ? walkChildren(expr) : ''}</mrow></mrow>`;
    }

    // 13. Run / Text node inside OMML (<m:r>, <m:t>, <w:t>)
    if (tag === 't') {
      const rawText = el.textContent || '';
      if (!rawText) return '';
      return tokenizeMathTextToMathML(rawText);
    }

    return walkChildren(el);
  };

  const walkChildren = (parent: Element): string => {
    let out = '';
    for (let i = 0; i < parent.childNodes.length; i++) {
      out += walkOmmlNode(parent.childNodes[i]);
    }
    return out;
  };

  const innerMathML = walkChildren(ommlEl).trim();
  if (!innerMathML) return '';
  const displayAttr = displayBlock ? ' display="block"' : '';
  return `<math xmlns="http://www.w3.org/1998/Math/MathML"${displayAttr}><mrow>${innerMathML}</mrow></math>`;
}

/**
 * Tokenizes raw equation text into MathML <mn>, <mo>, and <mi> elements
 * while preserving Unicode math symbols (α, β, ≤, ≥, ±, ×, ÷, √, π, etc.)
 */
function tokenizeMathTextToMathML(text: string): string {
  const tokens =
    text.match(
      /(\d+(?:[.,]\d+)?|[+\-*/=<>≤≥≠≈±∓×÷∞∑∏∫√∂∇∈∉⊂⊆∪∩∧∨¬⇒⇔∀∃°]+|[A-Za-zΑ-Ωα-ω]+|\s+|.)/g
    ) || [text];

  return tokens
    .map((tok) => {
      if (/^\s+$/.test(tok)) return '';
      if (/^\d+(?:[.,]\d+)?$/.test(tok)) {
        return `<mn>${escapeXmlHtml(tok)}</mn>`;
      }
      if (
        /^[+\-*/=<>≤≥≠≈±∓×÷∞∑∏∫√∂∇∈∉⊂⊆∪∩∧∨¬⇒⇔∀∃°(),[\]{}|:;!]+$/.test(
          tok
        )
      ) {
        return `<mo>${escapeXmlHtml(tok)}</mo>`;
      }
      return `<mi>${escapeXmlHtml(tok)}</mi>`;
    })
    .join('');
}

function getMimeTypeFromExtension(filePath: string): string {
  const ext = (filePath.split('.').pop() || '').toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'bmp') return 'image/bmp';
  return 'image/png';
}

function mapGarudaJenisCode(rawJenis: string): {
  jenisCode: GarudaJenisCode;
  jenisLabel: string;
  cbtTipeSoal: 'PG' | 'Kompleks';
} {
  const clean = (rawJenis || '').replace(/<[^>]+>/g, '').trim().toLowerCase();
  if (clean === '2' || clean.includes('kompleks') || clean === 'pgk') {
    return {
      jenisCode: 2,
      jenisLabel: '2 · PG Kompleks',
      cbtTipeSoal: 'Kompleks',
    };
  }
  if (clean === '3' || clean.includes('jodoh') || clean.includes('matching')) {
    return {
      jenisCode: 3,
      jenisLabel: '3 · Menjodohkan',
      cbtTipeSoal: 'Kompleks',
    };
  }
  if (clean === '4' || clean.includes('isian') || clean.includes('singkat')) {
    return {
      jenisCode: 4,
      jenisLabel: '4 · Isian Singkat',
      cbtTipeSoal: 'PG',
    };
  }
  if (
    clean === '5' ||
    clean.includes('uraian') ||
    clean.includes('esai') ||
    clean.includes('essay')
  ) {
    return {
      jenisCode: 5,
      jenisLabel: '5 · Uraian / Esai',
      cbtTipeSoal: 'PG',
    };
  }
  return {
    jenisCode: 1,
    jenisLabel: '1 · Pilihan Ganda (PG)',
    cbtTipeSoal: 'PG',
  };
}

function normalizeHeaderCellText(rawHtml: string): string {
  return (rawHtml || '')
    .replace(/<[^>]+>/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stripHtmlTagsForCheck(html: string): string {
  return (html || '')
    .replace(/<img\b[^>]*>/gi, '[IMG]')
    .replace(/<math\b[\s\S]*?<\/math>/gi, '[MATH]')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

/**
 * Main Garuda CBT Word (.docx) Parser using JSZip + DOMParser
 */
export async function parseGarudaCbtDocxFile(
  file: File | { name: string; buffer: ArrayBuffer }
): Promise<GarudaDocxParseResult> {
  const fileName = file.name || 'soal-garuda-cbt.docx';
  const buffer =
    'arrayBuffer' in file && typeof file.arrayBuffer === 'function'
      ? await file.arrayBuffer()
      : (file as { buffer: ArrayBuffer }).buffer;

  const zip = await JSZip.loadAsync(buffer);

  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error(
      'File bukan dokumen Word (.docx) yang valid (word/document.xml tidak ditemukan).'
    );
  }

  // 1. Parse word/_rels/document.xml.rels to map rId -> word/media/...
  const relsMap = new Map<string, string>();
  const relsFile = zip.file('word/_rels/document.xml.rels');
  if (relsFile) {
    const relsXmlText = await relsFile.async('string');
    const relsDoc = new DOMParser().parseFromString(relsXmlText, 'application/xml');
    const relElements = relsDoc.getElementsByTagName('Relationship');
    for (let i = 0; i < relElements.length; i++) {
      const relEl = relElements[i];
      const id = relEl.getAttribute('Id') || '';
      const target = relEl.getAttribute('Target') || '';
      if (id && target) {
        const normalizedTarget = target.startsWith('word/')
          ? target
          : target.startsWith('/')
            ? target.slice(1)
            : `word/${target.replace(/^\.\//, '')}`;
        relsMap.set(id, normalizedTarget);
      }
    }
  }

  // 2. Pre-extract and compress all referenced media images in word/media/
  const mediaDataUrlCache = new Map<string, string>();
  let imagesExtractedCount = 0;
  let equationsConvertedCount = 0;
  let arabicBlocksDetectedCount = 0;

  const resolveEmbedImageHtml = async (rId: string): Promise<string> => {
    if (!rId) return '';
    if (mediaDataUrlCache.has(rId)) {
      return `<img src="${mediaDataUrlCache.get(rId)}" alt="Gambar Soal" class="max-w-full h-auto my-2 rounded" />`;
    }
    const targetPath = relsMap.get(rId);
    if (!targetPath) return '';

    const zipEntry =
      zip.file(targetPath) ||
      zip.file(targetPath.replace(/^word\//, '')) ||
      zip.file(`word/${targetPath}`);
    if (!zipEntry) return '';

    const base64Data = await zipEntry.async('base64');
    const mime = getMimeTypeFromExtension(targetPath);
    const rawDataUrl = `data:${mime};base64,${base64Data}`;
    const compressedDataUrl = await compressWordMediaImageToBase64(
      rawDataUrl,
      800,
      0.7
    );
    mediaDataUrlCache.set(rId, compressedDataUrl);
    imagesExtractedCount++;
    return `<img src="${compressedDataUrl}" alt="Gambar Soal" class="max-w-full h-auto my-2 rounded" />`;
  };

  // 3. Parse word/document.xml using DOMParser
  const docXmlText = await docXmlFile.async('string');
  const xmlDoc = new DOMParser().parseFromString(docXmlText, 'application/xml');

  // Helper to serialize a Word XML node (<w:p>, <w:r>, <m:oMath>, <a:blip>, etc.) into rich HTML
  const parseXmlNodeToHtml = async (node: Node): Promise<string> => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeXmlHtml(node.nodeValue || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as Element;
    const tag = getLocalTagName(el);

    // A. Office MathML Equation (<m:oMathPara> or <m:oMath>)
    if (tag === 'omathpara') {
      const oMath = findDirectChild(el, 'omath') || el;
      const mathMl = convertOmmlElementToMathML(oMath, true);
      if (mathMl) equationsConvertedCount++;
      return mathMl;
    }
    if (tag === 'omath') {
      const mathMl = convertOmmlElementToMathML(el, false);
      if (mathMl) equationsConvertedCount++;
      return mathMl;
    }

    // B. Embedded Image (<a:blip r:embed="..."/> or <v:imagedata r:id="..."/>)
    if (tag === 'blip') {
      const rId =
        el.getAttribute('r:embed') ||
        el.getAttribute('embed') ||
        el.getAttribute('r:link') ||
        '';
      return await resolveEmbedImageHtml(rId);
    }
    if (tag === 'imagedata') {
      const rId = el.getAttribute('r:id') || el.getAttribute('id') || '';
      return await resolveEmbedImageHtml(rId);
    }

    // C. Word Run (<w:r>) — check <w:vertAlign w:val="superscript|subscript"/>, bold, italic, underline
    if (tag === 'r') {
      const rPr = findDirectChild(el, 'rpr');
      let vertAlign = '';
      let isBold = false;
      let isItalic = false;

      if (rPr) {
        const vaEl = findDirectChild(rPr, 'vertalign');
        if (vaEl) {
          vertAlign = getXmlAttr(vaEl, 'val').toLowerCase();
        }
        const bEl = findDirectChild(rPr, 'b');
        if (bEl && getXmlAttr(bEl, 'val') !== '0' && getXmlAttr(bEl, 'val') !== 'false') {
          isBold = true;
        }
        const iEl = findDirectChild(rPr, 'i');
        if (iEl && getXmlAttr(iEl, 'val') !== '0' && getXmlAttr(iEl, 'val') !== 'false') {
          isItalic = true;
        }
      }

      let runContent = '';
      for (let i = 0; i < el.childNodes.length; i++) {
        const child = el.childNodes[i];
        if (child.nodeType === Node.ELEMENT_NODE) {
          const childTag = getLocalTagName(child as Element);
          if (childTag === 'rpr') continue;
          if (childTag === 't') {
            runContent += escapeXmlHtml(child.textContent || '');
            continue;
          }
          if (childTag === 'br' || childTag === 'cr') {
            runContent += '<br/>';
            continue;
          }
          if (childTag === 'tab') {
            runContent += ' &nbsp; ';
            continue;
          }
          if (childTag === 'sym') {
            const symChar = getXmlAttr(child as Element, 'char');
            if (symChar) {
              const codePoint = parseInt(symChar, 16);
              if (!Number.isNaN(codePoint)) {
                runContent += String.fromCodePoint(codePoint);
              }
            }
            continue;
          }
        }
        runContent += await parseXmlNodeToHtml(child);
      }

      if (!runContent) return '';
      if (vertAlign === 'superscript') {
        return `<sup>${runContent}</sup>`;
      }
      if (vertAlign === 'subscript') {
        return `<sub>${runContent}</sub>`;
      }
      if (isBold && !runContent.includes('<img')) {
        runContent = `<strong>${runContent}</strong>`;
      }
      if (isItalic && !runContent.includes('<img')) {
        runContent = `<em>${runContent}</em>`;
      }
      return runContent;
    }

    // D. Paragraph (<w:p>)
    if (tag === 'p') {
      let pInner = '';
      for (let i = 0; i < el.childNodes.length; i++) {
        const child = el.childNodes[i];
        if (
          child.nodeType === Node.ELEMENT_NODE &&
          getLocalTagName(child as Element) === 'ppr'
        ) {
          continue;
        }
        pInner += await parseXmlNodeToHtml(child);
      }
      const trimmed = pInner.trim();
      if (!trimmed) return '';
      if (hasArabicCharacters(trimmed)) {
        arabicBlocksDetectedCount++;
        return wrapArabicRtlIfPresent(trimmed);
      }
      return trimmed;
    }

    // E. Table Cell (<w:tc>)
    if (tag === 'tc') {
      const paragraphs: string[] = [];
      for (let i = 0; i < el.childNodes.length; i++) {
        const child = el.childNodes[i];
        if (child.nodeType === Node.ELEMENT_NODE) {
          const childTag = getLocalTagName(child as Element);
          if (childTag === 'tcpr') continue;
          const part = (await parseXmlNodeToHtml(child)).trim();
          if (part) paragraphs.push(part);
        }
      }
      return paragraphs.join('\n');
    }

    // Default recursion for wrapper elements (<w:drawing>, <a:graphic>, <w:hyperlink>, etc.)
    let acc = '';
    for (let i = 0; i < el.childNodes.length; i++) {
      acc += await parseXmlNodeToHtml(el.childNodes[i]);
    }
    return acc;
  };

  // 4. Find all <w:tbl> tables in word/document.xml
  const allElements = xmlDoc.getElementsByTagName('*');
  const tableElements: Element[] = [];
  for (let i = 0; i < allElements.length; i++) {
    if (getLocalTagName(allElements[i]) === 'tbl') {
      tableElements.push(allElements[i]);
    }
  }

  const warnings: string[] = [];
  if (tableElements.length === 0) {
    throw new Error(
      'Tidak ditemukan tabel di dalam file Word (.docx). Pastikan file menggunakan format tabel Garuda CBT (NO, SOAL, JENIS, OPSI, JAWABAN).'
    );
  }

  const parsedQuestions: GarudaParsedQuestion[] = [];

  for (const tbl of tableElements) {
    const trNodes = findDirectChildren(tbl, 'tr');
    if (trNodes.length === 0) continue;

    // Extract 2D array of HTML strings per row/cell
    const tableGrid: string[][] = [];
    for (const tr of trNodes) {
      const tcNodes = findDirectChildren(tr, 'tc');
      const rowCells: string[] = [];
      for (const tc of tcNodes) {
        rowCells.push(await parseXmlNodeToHtml(tc));
      }
      if (rowCells.some((c) => stripHtmlTagsForCheck(c).length > 0)) {
        tableGrid.push(rowCells);
      }
    }

    if (tableGrid.length === 0) continue;

    // Detect Garuda CBT column indices (case-insensitive & flexible spaces)
    let headerRowIndex = -1;
    let colNo = -1;
    let colSoal = -1;
    let colJenis = -1;
    let colOpsi = -1;
    let colJawaban = -1;
    let colPembahasan = -1;

    for (let r = 0; r < Math.min(tableGrid.length, 10); r++) {
      const normCells = tableGrid[r].map(normalizeHeaderCellText);
      const hasSoalCol = normCells.some(
        (c) =>
          c === 'soal' ||
          c.includes('teks soal') ||
          c.includes('pertanyaan') ||
          c.includes('butir soal')
      );
      const hasOpsiOrJawab = normCells.some(
        (c) =>
          c.includes('opsi') ||
          c.includes('pilihan') ||
          c.includes('jawaban') ||
          c.includes('kunci')
      );

      if (hasSoalCol && hasOpsiOrJawab) {
        headerRowIndex = r;
        normCells.forEach((colName, idx) => {
          if (
            colNo === -1 &&
            (colName === 'no' ||
              colName === 'nomor' ||
              colName === 'no soal' ||
              colName === 'nomor soal')
          ) {
            colNo = idx;
          } else if (
            colSoal === -1 &&
            (colName === 'soal' ||
              colName.includes('teks soal') ||
              colName.includes('pertanyaan') ||
              colName.includes('butir soal'))
          ) {
            colSoal = idx;
          } else if (
            colJenis === -1 &&
            (colName === 'jenis' ||
              colName.includes('jenis soal') ||
              colName === 'tipe' ||
              colName.includes('tipe soal'))
          ) {
            colJenis = idx;
          } else if (
            colOpsi === -1 &&
            (colName === 'opsi' ||
              colName.includes('opsi jawaban') ||
              colName === 'pilihan' ||
              colName.includes('pilihan jawaban'))
          ) {
            colOpsi = idx;
          } else if (
            colJawaban === -1 &&
            (colName === 'jawaban' ||
              colName.includes('kunci') ||
              colName === 'benar' ||
              colName === 'v')
          ) {
            colJawaban = idx;
          } else if (
            colPembahasan === -1 &&
            (colName.includes('pembahasan') || colName.includes('penjelasan'))
          ) {
            colPembahasan = idx;
          }
        });
        break;
      }
    }

    // Fallback positional Garuda CBT columns: NO (0) | SOAL (1) | JENIS (2) | OPSI (3) | JAWABAN (4)
    if (headerRowIndex === -1 && tableGrid[0].length >= 5) {
      colNo = 0;
      colSoal = 1;
      colJenis = 2;
      colOpsi = 3;
      colJawaban = 4;
      if (tableGrid[0].length >= 6) colPembahasan = 5;
    } else if (headerRowIndex >= 0) {
      if (colNo === -1) colNo = 0;
      if (colSoal === -1) colSoal = 1;
      if (colJenis === -1 && tableGrid[headerRowIndex].length >= 5) colJenis = 2;
      if (colOpsi === -1) {
        colOpsi = tableGrid[headerRowIndex].length >= 5 ? 3 : 2;
      }
      if (colJawaban === -1) {
        colJawaban = tableGrid[headerRowIndex].length >= 5 ? 4 : 3;
      }
    } else {
      continue;
    }

    const startRow = headerRowIndex >= 0 ? headerRowIndex + 1 : 0;
    const OPTION_LETTERS: ('A' | 'B' | 'C' | 'D' | 'E')[] = ['A', 'B', 'C', 'D', 'E'];

    let activeQuestion: GarudaParsedQuestion | null = null;
    let pendingLetterKeysFromMainRow: string[] = [];

    const finalizeActiveQuestion = () => {
      if (!activeQuestion) return;

      // Ensure at least A..E structure exists for PG / PG Kompleks
      const existingMap = new Map<string, GarudaParsedOption>();
      activeQuestion.options.forEach((o) => existingMap.set(o.letter, o));

      // Apply any explicit letter keys declared on the main row (e.g. JAWABAN = "B" or "A, C")
      if (pendingLetterKeysFromMainRow.length > 0) {
        pendingLetterKeysFromMainRow.forEach((k) => {
          const opt = existingMap.get(k);
          if (opt) opt.isCorrect = true;
          if (!activeQuestion!.kunciJawaban.includes(k)) {
            activeQuestion!.kunciJawaban.push(k);
          }
        });
      }

      // Sync kunciJawaban from options marked isCorrect
      activeQuestion.options.forEach((opt) => {
        if (opt.isCorrect && !activeQuestion!.kunciJawaban.includes(opt.letter)) {
          activeQuestion!.kunciJawaban.push(opt.letter);
        }
      });

      if (activeQuestion.kunciJawaban.length === 0) {
        activeQuestion.kunciJawaban = ['A'];
        if (activeQuestion.options[0]) {
          activeQuestion.options[0].isCorrect = true;
        }
      }

      if (activeQuestion.kunciJawaban.length > 1 && activeQuestion.jenisCode === 1) {
        activeQuestion.jenisCode = 2;
        activeQuestion.jenisLabel = '2 · PG Kompleks';
        activeQuestion.cbtTipeSoal = 'Kompleks';
        activeQuestion.bobot = 3;
      }

      activeQuestion.hasArabic =
        hasArabicCharacters(activeQuestion.soalHtml) ||
        activeQuestion.options.some((o) => o.hasArabic);
      activeQuestion.hasImage =
        /<img\b/i.test(activeQuestion.soalHtml) ||
        activeQuestion.options.some((o) => o.hasImage);
      activeQuestion.hasMath =
        /<math\b/i.test(activeQuestion.soalHtml) ||
        activeQuestion.options.some((o) => o.hasMath);

      parsedQuestions.push(activeQuestion);
      activeQuestion = null;
      pendingLetterKeysFromMainRow = [];
    };

    const appendOptionToActive = (
      rawOpsiHtml: string,
      rawJawabanHtml: string
    ) => {
      if (!activeQuestion) return;
      const cleanOpsiCheck = stripHtmlTagsForCheck(rawOpsiHtml);
      const cleanJawabanPlain = stripHtmlTagsForCheck(rawJawabanHtml)
        .replace(/\s+/g, ' ')
        .trim();

      if (!cleanOpsiCheck && !cleanJawabanPlain) return;

      // For Essay (5) or Short Answer (4) without options, store answer text in jawabanText and option A
      if (
        (activeQuestion.jenisCode === 4 || activeQuestion.jenisCode === 5) &&
        !cleanOpsiCheck &&
        cleanJawabanPlain
      ) {
        activeQuestion.jawabanText = rawJawabanHtml.trim();
      }

      // Check if rawOpsiHtml contains stacked options (A. ... \n B. ... \n C. ...) in a single cell
      const plainLines = rawOpsiHtml.split(/\r?\n/);
      const hasMultiplePrefixedLines =
        plainLines.filter((l) =>
          /^(?:<[^>]+>)*\s*[*]?[A-Ea-e][.)\]:-]\s+/i.test(l.trim())
        ).length >= 2;

      if (hasMultiplePrefixedLines) {
        for (const line of plainLines) {
          const strippedLead = line
            .trim()
            .replace(
              /^((?:<[^>]+>)*)\s*([*]?)\s*([A-Ea-e])[.)\]:-]+\s*/i,
              '$1'
            );
          const matchLetter = line
            .trim()
            .match(/^(?:<[^>]+>)*\s*([*]?)\s*([A-Ea-e])[.)\]:-]+\s*/i);
          if (matchLetter) {
            const isStarred = matchLetter[1] === '*';
            const letter = matchLetter[2].toUpperCase() as
              | 'A'
              | 'B'
              | 'C'
              | 'D'
              | 'E';
            const formattedHtml = hasArabicCharacters(strippedLead)
              ? wrapArabicRtlIfPresent(strippedLead)
              : strippedLead;
            activeQuestion.options.push({
              letter,
              htmlContent: formattedHtml,
              isCorrect: isStarred,
              hasArabic: hasArabicCharacters(formattedHtml),
              hasImage: /<img\b/i.test(formattedHtml),
              hasMath: /<math\b/i.test(formattedHtml),
            });
          }
        }
        if (cleanJawabanPlain) {
          const explicitLetters =
            cleanJawabanPlain.toUpperCase().match(/\b[A-E]\b/g) || [];
          explicitLetters.forEach((ltr) => {
            if (!pendingLetterKeysFromMainRow.includes(ltr)) {
              pendingLetterKeysFromMainRow.push(ltr);
            }
          });
        }
        return;
      }

      // Determine which option letter (A, B, C, D, E) this row represents
      let letter: 'A' | 'B' | 'C' | 'D' | 'E' =
        OPTION_LETTERS[
          Math.min(activeQuestion.options.length, OPTION_LETTERS.length - 1)
        ];

      // Strip leading "A. " / "B) " prefix if written inside the OPSI cell
      let optionBodyHtml = rawOpsiHtml.trim();
      const prefixMatch = optionBodyHtml.match(
        /^((?:<div[^>]*>|<p[^>]*>|<strong[^>]*>|<em[^>]*>)*)\s*([A-Ea-e])[.)\]:-]+\s*([\s\S]*)$/i
      );
      if (prefixMatch && OPTION_LETTERS.includes(prefixMatch[2].toUpperCase() as any)) {
        letter = prefixMatch[2].toUpperCase() as 'A' | 'B' | 'C' | 'D' | 'E';
        optionBodyHtml = `${prefixMatch[1] || ''}${prefixMatch[3]}`;
      }

      if (hasArabicCharacters(optionBodyHtml)) {
        optionBodyHtml = wrapArabicRtlIfPresent(optionBodyHtml);
      }

      // Determine whether JAWABAN cell marks this option as correct
      // Standard Garuda CBT uses: "V", "v", "1", "✓", "✔", "TRUE", "BENAR", "YA", "*", or the option letter itself
      const upperJawab = cleanJawabanPlain.toUpperCase();
      let isMarkedCorrect = false;

      if (
        /^(?:V|1|✓|✔|TRUE|BENAR|YA|X|\*)$/i.test(upperJawab) ||
        upperJawab === letter
      ) {
        isMarkedCorrect = true;
      } else if (
        activeQuestion.options.length === 0 &&
        /^[A-E](?:\s*[,;&/]\s*[A-E])*$/i.test(upperJawab)
      ) {
        // First row of the question has the answer key letter(s) directly in JAWABAN (e.g., "C" or "A, C")
        const lettersInCell: string[] = upperJawab.match(/[A-E]/g) || [];
        lettersInCell.forEach((ltr) => {
          if (!pendingLetterKeysFromMainRow.includes(ltr)) {
            pendingLetterKeysFromMainRow.push(ltr);
          }
        });
        if (lettersInCell.includes(letter)) {
          isMarkedCorrect = true;
        }
      }

      if (optionBodyHtml || isMarkedCorrect) {
        activeQuestion.options.push({
          letter,
          htmlContent: optionBodyHtml || cleanJawabanPlain,
          isCorrect: isMarkedCorrect,
          hasArabic: hasArabicCharacters(optionBodyHtml),
          hasImage: /<img\b/i.test(optionBodyHtml),
          hasMath: /<math\b/i.test(optionBodyHtml),
        });
      }
    };

    for (let r = startRow; r < tableGrid.length; r++) {
      const row = tableGrid[r];
      const rawNo = colNo >= 0 ? row[colNo] || '' : '';
      const rawSoal = colSoal >= 0 ? row[colSoal] || '' : '';
      const rawJenis = colJenis >= 0 ? row[colJenis] || '' : '';
      const rawOpsi = colOpsi >= 0 ? row[colOpsi] || '' : '';
      const rawJawaban = colJawaban >= 0 ? row[colJawaban] || '' : '';
      const rawPembahasan = colPembahasan >= 0 ? row[colPembahasan] || '' : '';

      const cleanNo = stripHtmlTagsForCheck(rawNo)
        .replace(/^(?:no(?:mor)?\.?|soal)\s*/i, '')
        .replace(/[.)\]:-]+$/, '')
        .trim();
      const cleanSoalCheck = stripHtmlTagsForCheck(rawSoal);

      const isNewQuestionRow =
        (cleanNo.length > 0 && /^\d+[A-Za-z]?$|^SOAL-\d+$/i.test(cleanNo)) ||
        (cleanNo.length === 0 && cleanSoalCheck.length > 0 && !activeQuestion);

      if (isNewQuestionRow) {
        finalizeActiveQuestion();

        const seqNum = parsedQuestions.length + 1;
        const formattedNo = cleanNo || String(seqNum);
        const mappedJenis = mapGarudaJenisCode(rawJenis);

        const formattedSoalHtml = hasArabicCharacters(rawSoal)
          ? wrapArabicRtlIfPresent(rawSoal)
          : rawSoal;

        activeQuestion = {
          no: formattedNo,
          id_soal: /^\d+$/.test(formattedNo)
            ? `SOAL-${formattedNo.padStart(2, '0')}`
            : formattedNo.toUpperCase(),
          jenisCode: mappedJenis.jenisCode,
          jenisLabel: mappedJenis.jenisLabel,
          cbtTipeSoal: mappedJenis.cbtTipeSoal,
          soalHtml: formattedSoalHtml,
          options: [],
          kunciJawaban: [],
          bobot: mappedJenis.cbtTipeSoal === 'Kompleks' ? 3 : 2,
          pembahasanHtml: rawPembahasan ? rawPembahasan.trim() : undefined,
          hasArabic: hasArabicCharacters(formattedSoalHtml),
          hasImage: /<img\b/i.test(formattedSoalHtml),
          hasMath: /<math\b/i.test(formattedSoalHtml),
        };

        // If the first row already includes the first option (OPSI) or answer key (JAWABAN)
        if (
          stripHtmlTagsForCheck(rawOpsi).length > 0 ||
          stripHtmlTagsForCheck(rawJawaban).length > 0
        ) {
          appendOptionToActive(rawOpsi, rawJawaban);
        }
      } else if (activeQuestion) {
        // Continuation row (NO is empty) -> append option or continuation of soal/pembahasan
        if (cleanSoalCheck.length > 0 && stripHtmlTagsForCheck(rawOpsi).length === 0) {
          const extraSoal = hasArabicCharacters(rawSoal)
            ? wrapArabicRtlIfPresent(rawSoal)
            : rawSoal;
          activeQuestion.soalHtml += `\n${extraSoal}`;
        }
        if (
          stripHtmlTagsForCheck(rawOpsi).length > 0 ||
          stripHtmlTagsForCheck(rawJawaban).length > 0
        ) {
          appendOptionToActive(rawOpsi, rawJawaban);
        }
        if (rawPembahasan && stripHtmlTagsForCheck(rawPembahasan).length > 0) {
          activeQuestion.pembahasanHtml = activeQuestion.pembahasanHtml
            ? `${activeQuestion.pembahasanHtml}\n${rawPembahasan.trim()}`
            : rawPembahasan.trim();
        }
      }
    }

    finalizeActiveQuestion();
  }

  if (parsedQuestions.length === 0) {
    throw new Error(
      'Tidak ada butir soal yang berhasil dibaca dari tabel Word (.docx). Pastikan tabel memiliki kolom NO, SOAL, JENIS, OPSI, dan JAWABAN.'
    );
  }

  // Convert GarudaParsedQuestion[] into CsvQuestionRow[] for seamless saving into Bank Soal
  const csvRows: CsvQuestionRow[] = parsedQuestions.map((q) => {
    const getOpt = (ltr: 'A' | 'B' | 'C' | 'D' | 'E') =>
      q.options.find((o) => o.letter === ltr)?.htmlContent || '';

    return {
      id_soal: q.id_soal,
      jenis_soal: q.cbtTipeSoal,
      wacana: '',
      teks_soal: q.soalHtml,
      opsi_a: getOpt('A') || (q.jawabanText ? q.jawabanText : '-'),
      opsi_b: getOpt('B') || '-',
      opsi_c: getOpt('C'),
      opsi_d: getOpt('D'),
      opsi_e: getOpt('E'),
      kunci_jawaban: q.kunciJawaban.length > 0 ? q.kunciJawaban : ['A'],
      bobot: q.bobot,
      pembahasan: q.pembahasanHtml,
    };
  });

  const buildCsvString = (rows: CsvQuestionRow[]): string => {
    const header =
      'id_soal;jenis_soal;wacana;teks_soal;opsi_a;opsi_b;opsi_c;opsi_d;opsi_e;kunci_jawaban;bobot;pembahasan';
    const escapeCell = (val: string | number) => {
      const s = String(val ?? '');
      if (s.includes(';') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const lines = rows.map((r) =>
      [
        escapeCell(r.id_soal),
        escapeCell(r.jenis_soal),
        escapeCell(r.wacana || ''),
        escapeCell(r.teks_soal),
        escapeCell(r.opsi_a || ''),
        escapeCell(r.opsi_b || ''),
        escapeCell(r.opsi_c || ''),
        escapeCell(r.opsi_d || ''),
        escapeCell(r.opsi_e || ''),
        escapeCell(r.kunci_jawaban.join(',')),
        escapeCell(r.bobot || 2),
        escapeCell(r.pembahasan || ''),
      ].join(';')
    );
    return [header, ...lines].join('\n');
  };

  return {
    fileName,
    questions: parsedQuestions,
    csvRows,
    csvRepresentation: buildCsvString(csvRows),
    stats: {
      totalQuestions: parsedQuestions.length,
      pgCount: parsedQuestions.filter((q) => q.jenisCode === 1).length,
      pgKompleksCount: parsedQuestions.filter((q) => q.jenisCode === 2).length,
      menjodohkanCount: parsedQuestions.filter((q) => q.jenisCode === 3).length,
      isianCount: parsedQuestions.filter((q) => q.jenisCode === 4).length,
      uraianCount: parsedQuestions.filter((q) => q.jenisCode === 5).length,
      imagesExtracted: imagesExtractedCount,
      equationsConverted: equationsConvertedCount,
      arabicBlocksDetected: arabicBlocksDetectedCount,
    },
    warnings,
  };
}

/**
 * Generates and downloads a valid .docx file (built with JSZip) following the official
 * Garuda CBT table format (NO | SOAL | JENIS | OPSI | JAWABAN), complete with:
 * - Multi-row options per question (NO empty on option rows B, C, D, E)
 * - Word Equation OMML (<m:oMath>) for fractions, exponents & roots
 * - Arabic text with full Harakat (RTL)
 * - Superscript/Subscript (<w:vertAlign w:val="superscript"/>)
 */
export async function downloadSampleGarudaCbtDocxTemplate(): Promise<void> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`
  );

  const makeRowXml = (cellsXml: string[]) =>
    `<w:tr>${cellsXml.map((c) => `<w:tc><w:p>${c}</w:p></w:tc>`).join('')}</w:tr>`;
  const runText = (t: string) => `<w:r><w:t xml:space="preserve">${escapeXmlHtml(t)}</w:t></w:r>`;

  const rowsXml = [
    // Header Row: NO | SOAL | JENIS | OPSI | JAWABAN
    makeRowXml([
      runText('NO'),
      runText('SOAL'),
      runText('JENIS'),
      runText('OPSI'),
      runText('JAWABAN'),
    ]),

    // SOAL 1 (PG dengan Equation OMML Pecahan & Akar + Superscript)
    makeRowXml([
      runText('1'),
      `${runText('Dalam penelitian kuantitatif sosiologi, simpangan baku sampel dihitung dengan rumus ')}<m:oMath><m:rad><m:deg/><m:e><m:f><m:num><m:sSup><m:e><m:r><m:t>(x - μ)</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:num><m:den><m:r><m:t>n - 1</m:t></m:r></m:den></m:f></m:e></m:rad></m:oMath>${runText('. Jika nilai χ')}<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>2</w:t></w:r>${runText(' hitung ≥ χ')}<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>2</w:t></w:r>${runText(' tabel pada α = 0,05, maka kesimpulan hipotesisnya adalah...')}`,
      runText('1'),
      runText('Hipotesis nol (H0) diterima dan tidak ada hubungan sosial'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Hipotesis alternatif (Ha) diterima karena terdapat hubungan signifikan'),
      runText('V'),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Populasi penelitian bersifat homogen mutlak'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Data memiliki korelasi negatif sempurna (r = -1)'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Sampel penelitian tidak memenuhi distribusi normal'),
      runText(''),
    ]),

    // SOAL 2 (PG dengan Teks Bahasa Arab & Harakat RTL)
    makeRowXml([
      runText('2'),
      `${runText('Perhatikan ayat tentang ukhuwah dan integrasi sosial berikut:')}</w:p><w:p>${runText('إِنَّمَا الْمُؤْمِنُونَ إِخْوَةٌ فَأَصْلِحُوا بَيْنَ أَخَوَيْكُمْ وَاتَّقُوا اللَّهَ لَعَلَّكُمْ تُرْحَمُونَ')}</w:p><w:p>${runText('Prinsip penyelesaian konflik sosial (islah) pada teks di atas disebut...')}`,
      runText('1'),
      runText('التَّعَاوُنُ وَالتَّسَامُحُ (Kerja sama dan toleransi sosial)'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('الإِصْلاحُ وَالْمُصَالَحَةُ (Rekonsiliasi dan perdamaian melalui mediasi)'),
      runText('V'),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('التَّنَافُسُ الإِيجَابِيُّ (Kompetisi terbuka antar kelompok)'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('الإِكْرَاهُ الاجْتِمَاعِيُّ (Koersi atau paksaan sepihak)'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('الاسْتِقْطَابُ الطَّبَقِيُّ (Polarisasi kelas sosial)'),
      runText(''),
    ]),

    // SOAL 3 (PG Kompleks — Jenis = 2, Dua Kunci Jawaban V)
    makeRowXml([
      runText('3'),
      runText('Pilih DUA faktor pendorong terjadinya mobilitas sosial vertikal ke atas (social climbing) pada masyarakat perkotaan modern!'),
      runText('2'),
      runText('Akses pendidikan tinggi yang inklusif dan berbasis meritokrasi'),
      runText('V'),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Sistem pelapisan sosial tertutup (closed social stratification)'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Inovasi kewirausahaan digital dan penguasaan teknologi informasi'),
      runText('V'),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Diskriminasi akses pekerjaan berdasarkan latar belakang primordial'),
      runText(''),
    ]),
    makeRowXml([
      runText(''),
      runText(''),
      runText(''),
      runText('Pembatasan hak mobilitas geografis antar wilayah'),
      runText(''),
    ]),
  ];

  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
            xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>TEMPLATE SOAL WORD (.DOCX) STANDAR GARUDA CBT</w:t></w:r></w:p>
    <w:tbl>
      ${rowsXml.join('\n      ')}
    </w:tbl>
  </w:body>
</w:document>`;

  zip.file('word/document.xml', docXml);

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Template-Soal-Garuda-CBT-Resmi.docx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
