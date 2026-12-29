import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import type { QuestionBank } from '../types';
import { buildDemoManagedBanks } from './demoBanks';
import { buildIfct0209ManagedBanks } from './ifct0209Banks';
import { buildIfct0210ManagedBanks } from './ifct0210Banks';

const collections: Record<string, QuestionBank[]> = {
  demo: buildDemoManagedBanks(),
  ifct0209: buildIfct0209ManagedBanks(),
  ifct0210: buildIfct0210ManagedBanks(),
};

for (const [name, banks] of Object.entries(collections)) {
  test(`${name}: la longitud de las opciones no delata la respuesta`, () => {
    const questions = banks.flatMap((b) => b.preguntas);
    let longest = 0;
    let shortest = 0;
    for (const q of questions) {
      const right = q.opciones[q.indiceCorrecta].length;
      const others = q.opciones.filter((_, i) => i !== q.indiceCorrecta).map((o) => o.length);
      assert.equal(new Set(q.opciones).size, q.opciones.length, `${q.id}: opciones repetidas`);
      if (right > Math.max(...others)) longest++;
      if (right < Math.min(...others)) shortest++;
      assert.ok(
        right - Math.max(...others) < 8 || right <= Math.max(...others) * 1.25,
        `${q.id}: la correcta destaca por larga`
      );
    }
    // Al azar sería el 25 %
    assert.ok(longest / questions.length <= 0.35, `la correcta es la más larga en ${longest}/${questions.length}`);
    assert.ok(shortest / questions.length <= 0.4, `la correcta es la más corta en ${shortest}/${questions.length}`);
    console.log(`${name}: más larga ${longest}, más corta ${shortest}, de ${questions.length}`);
  });
}

for (const name of ['ifct0209', 'ifct0210']) {
  test(`${name}: los JSON descargables coinciden con los bancos de la app`, () => {
    for (const file of readdirSync(`public/bancos-${name}`).filter((f) => f.endsWith('.json'))) {
      const json = JSON.parse(readFileSync(`public/bancos-${name}/${file}`, 'utf8')) as QuestionBank;
      const bank = collections[name].find((b) => b.id === json.id);
      assert.deepEqual(json.preguntas, JSON.parse(JSON.stringify(bank?.preguntas)), file);
    }
  });
}
