import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCsvDocument, escapeCsvCell } from './csv-export';

describe('csv-export formula neutralization', () => {
  it('prefixes leading formula triggers with a single quote', () => {
    assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
    assert.equal(escapeCsvCell('+1+2'), `"'+1+2"`);
    assert.equal(escapeCsvCell('-cmd'), `"'-cmd"`);
    assert.equal(escapeCsvCell('@HYPERLINK("http://x")'), `"'@HYPERLINK(""http://x"")"`);
    assert.equal(escapeCsvCell('\t=1+1'), `"'\t=1+1"`);
    assert.equal(escapeCsvCell('\r+1'), `"'\r+1"`);
  });

  it('escapes double quotes and preserves normal Arabic and English strings', () => {
    assert.equal(escapeCsvCell('أحمد العتيبي'), `"أحمد العتيبي"`);
    assert.equal(escapeCsvCell('He said "hi"'), `"He said ""hi"""`);
    assert.equal(escapeCsvCell(null), `""`);
    assert.equal(escapeCsvCell(undefined), `""`);
  });

  it('builds a UTF-8 BOM CSV document with CRLF line endings', () => {
    const doc = buildCsvDocument(['Name', 'Score'], [['=BAD', 95]]);
    assert.equal(doc, `\uFEFF"Name","Score"\r\n"'=BAD","95"`);
  });
});
