import { indexOf, latin1, startsWith } from './bytes.js';
import { Zip } from './zip.js';
import { limited, TooBig } from './inflate.js';
import { Package } from './package.js';
import { readDocx } from './docx.js';
import { readOdt } from './odt.js';
import { readPdf } from './pdf.js';
import { readText } from './text.js';

export const EXTENSIONS = ['docx', 'docm', 'dotx', 'odt', 'pdf', 'txt', 'md'];

const decode = (b) => {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
};

/** Read any supported file. Accepts bytes, or a string for plain text. */
export function read(input, name = '') {
  if (typeof input === 'string') return readText(input, /\.(md|markdown)$/i.test(name));
  const b = input;
  if (!b.length) throw new Error('This file is empty');
  try {
    return limited(() => {
      if (indexOf(b, '%PDF-', 0, Math.min(b.length, 1024)) >= 0) return readPdf(b);
      if (startsWith(b, '\xd0\xcf\x11\xe0')) throw new Error('This is an old .doc file, or a locked one. Open it in Word and save it as .docx first');
      if (startsWith(b, '{\\rtf')) throw new Error('This is an RTF file. Save it as .docx first');
      if (startsWith(b, 'PK\x03\x04')) {
        const z = Zip.read(b);
        if (z.has('mimetype') && /opendocument\.text/.test(latin1(z.get('mimetype')))) return readOdt(b);
        if (z.has('[Content_Types].xml') && /(^|\/)word\//i.test(new Package(b).main() ?? '')) return readDocx(b);
        throw new Error('Only Word, OpenDocument, PDF and text files can be compared');
      }
      if (b.subarray(0, 4000).some((c) => c === 0) && !(b[0] >= 0xfe)) throw new Error('Only Word, OpenDocument, PDF and text files can be compared');
      return readText(decode(b), /\.(md|markdown)$/i.test(name));
    });
  } catch (e) {
    if (e instanceof TooBig) throw new Error('This file unpacks to far more than a document should, so it was not opened');
    throw e;
  }
}
