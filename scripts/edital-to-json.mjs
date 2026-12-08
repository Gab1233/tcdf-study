#!/usr/bin/env node
// Converte o conteúdo programático copiado do edital (um parágrafo por linha)
// em uma árvore JSON: matéria → tópico → item.
//
// Uso: node scripts/edital-to-json.mjs <pasta-do-concurso>
// Lê  <pasta>/edital-conteudo.txt
// Grava <pasta>/edital.json
//
// Formato esperado de cada linha (padrão das bancas):
//   18.2.2.1 LÍNGUA PORTUGUESA: 1 Título do tópico: 1.1 Texto. 1.2 Texto. 2 Outro tópico: 2.1 Texto.

import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('Uso: node scripts/edital-to-json.mjs <pasta-do-concurso>');
  process.exit(1);
}

const SMALL_WORDS = new Set([
  'a',
  'à',
  'ao',
  'aos',
  'as',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'na',
  'nas',
  'no',
  'nos',
  'o',
  'os',
  'para',
]);

function titleCase(text) {
  return text
    .toLocaleLowerCase('pt-BR')
    .split(' ')
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word)
        ? word
        : word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1),
    )
    .join(' ');
}

function parseSubject(line) {
  const header = /^(\d+(?:\.\d+)+) (.+?): 1 /.exec(line);
  if (!header) throw new Error(`Linha sem cabeçalho reconhecível: ${line.slice(0, 80)}`);
  const [, ref, rawName] = header;
  const note = /\((.+)\)/.exec(rawName)?.[1] ?? null;
  const name = titleCase(rawName.replace(/\s*\(.+\)\s*/, '').trim());
  const rest = line.slice(header[0].length - 2);

  const topics = [];
  let pos = 0;
  for (let t = 1; pos < rest.length; t++) {
    const label = `${t} `;
    if (!rest.startsWith(label, pos))
      throw new Error(`${ref}: esperava o tópico ${t} em "${rest.slice(pos, pos + 60)}"`);
    const colon = rest.indexOf(`: ${t}.1 `, pos);
    if (colon < 0) throw new Error(`${ref}: tópico ${t} sem item ${t}.1`);
    const topic = {
      ref: `${ref}/${t}`,
      nome: rest.slice(pos + label.length, colon).trim(),
      itens: [],
    };

    const nextColon = rest.indexOf(`: ${t + 1}.1 `, colon);
    const nextTopic = nextColon < 0 ? rest.length : rest.lastIndexOf(` ${t + 1} `, nextColon);

    let cursor = colon + 2;
    for (let k = 1; cursor < nextTopic; k++) {
      const itemLabel = `${t}.${k} `;
      if (!rest.startsWith(itemLabel, cursor))
        throw new Error(`${ref}: esperava ${t}.${k} em "${rest.slice(cursor, cursor + 60)}"`);
      const nextItem = rest.indexOf(` ${t}.${k + 1} `, cursor);
      const end = nextItem >= 0 && nextItem < nextTopic ? nextItem : nextTopic;
      topic.itens.push({
        ref: `${ref}/${t}.${k}`,
        texto: rest.slice(cursor + itemLabel.length, end).trim(),
      });
      cursor = end + 1;
    }
    topics.push(topic);
    pos = nextTopic + 1;
  }

  return { ref, nome: name, observacao: note, topicos: topics };
}

const source = fs.readFileSync(path.join(dir, 'edital-conteudo.txt'), 'utf8');
const materias = source
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map(parseSubject);
const output = {
  gerado: 'scripts/edital-to-json.mjs — não edite à mão; edite edital-conteudo.txt',
  materias,
};
fs.writeFileSync(path.join(dir, 'edital.json'), JSON.stringify(output, null, 2) + '\n', 'utf8');

for (const m of materias) {
  const items = m.topicos.reduce((sum, topic) => sum + topic.itens.length, 0);
  console.log(
    `${m.ref.padEnd(10)} ${m.nome.padEnd(46)} ${String(m.topicos.length).padStart(2)} tópicos ${String(items).padStart(3)} itens`,
  );
}
