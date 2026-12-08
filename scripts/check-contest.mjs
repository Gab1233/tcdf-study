#!/usr/bin/env node
// Confere a coerência de um pacote de concurso (contest.json + edital.json).
// Uso: node scripts/check-contest.mjs <pasta-do-concurso>

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('Uso: node scripts/check-contest.mjs <pasta-do-concurso>');
  process.exit(1);
}
const read = (file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
const contest = read('contest.json');
const edital = read('edital.json');

// 1. Cada tópico do edital pertence a exatamente uma frente.
const topicRefs = edital.materias.flatMap((m) => m.topicos.map((t) => t.ref));
const owner = new Map();
for (const frente of contest.frentes) {
  for (const ref of frente.edital) {
    const covered = ref.includes('/') ? [ref] : topicRefs.filter((t) => t.startsWith(`${ref}/`));
    assert.ok(covered.length > 0, `${frente.id}: referência ${ref} não existe no edital`);
    for (const t of covered) {
      assert.ok(!owner.has(t), `${t} está em duas frentes: ${owner.get(t)} e ${frente.id}`);
      owner.set(t, frente.id);
    }
  }
}
const orphan = topicRefs.filter((t) => !owner.has(t));
assert.deepEqual(orphan, [], `tópicos do edital sem frente: ${orphan.join(', ')}`);

// 2. Cada frente está no bloco que contém as suas matérias.
for (const frente of contest.frentes) {
  const bloco = contest.pontuacao.blocos.find((b) => b.id === frente.bloco);
  assert.ok(bloco, `${frente.id}: bloco ${frente.bloco} inexistente`);
  for (const ref of frente.edital) {
    assert.ok(
      bloco.materias.includes(ref.split('/')[0]),
      `${frente.id}: ${ref} não pertence ao bloco ${bloco.id}`,
    );
  }
}

// 3. Folgas A e B somam a carga do ciclo; plantões também.
for (const dia of ['A', 'B']) {
  const total = contest.frentes.reduce(
    (sum, f) =>
      sum + (f.dia === dia ? f.minutosFolga : 0) + (dia === 'B' ? (f.minutosPonteB ?? 0) : 0),
    0,
  );
  assert.equal(
    total,
    contest.ciclo.minutosFolga,
    `Folga ${dia} soma ${total} min, esperado ${contest.ciclo.minutosFolga}`,
  );
  const plantao = contest.ciclo.plantoes[dia].reduce((sum, p) => sum + p.minutos, 0);
  assert.equal(
    plantao,
    contest.ciclo.minutosPlantao,
    `Plantão ${dia} soma ${plantao} min, esperado ${contest.ciclo.minutosPlantao}`,
  );
  for (const p of contest.ciclo.plantoes[dia])
    for (const id of p.frentes)
      assert.ok(
        contest.frentes.some((f) => f.id === id),
        `plantão ${dia}: frente ${id} inexistente`,
      );
}

// 4. Blocos somam a prova objetiva.
const itens = contest.pontuacao.blocos.reduce((sum, b) => sum + b.itens, 0);
assert.equal(itens, contest.pontuacao.objetiva.itens, 'blocos não somam o total de itens');

// 5. IPE = 0,50P + 0,25V + 0,25D, com P = itens ÷ 18 × 100, V = volume × 20, D = dificuldade × 20.
const maxItens = Math.max(...contest.frentes.map((f) => f.ipe.itens));
for (const f of contest.frentes) {
  const ipe =
    0.5 * (f.ipe.itens / maxItens) * 100 + 0.25 * f.ipe.volume * 20 + 0.25 * f.ipe.dificuldade * 20;
  assert.ok(
    Math.abs(ipe - f.ipe.valor) < 0.06,
    `${f.id}: IPE calculado ${ipe.toFixed(1)} ≠ ${f.ipe.valor}`,
  );
}

// 6. Fases em ordem, sem buraco, terminando antes da prova.
contest.fases.forEach((fase, i) => {
  assert.ok(fase.inicio <= fase.fim, `fase ${fase.nome}: início depois do fim`);
  if (i > 0) {
    const prev = new Date(`${contest.fases[i - 1].fim}T00:00:00Z`);
    prev.setUTCDate(prev.getUTCDate() + 1);
    assert.equal(
      fase.inicio,
      prev.toISOString().slice(0, 10),
      `fase ${fase.nome} não emenda na anterior`,
    );
  }
});
assert.ok(contest.fases.at(-1).fim < contest.datas.prova, 'fase depois da prova');

// 6b. Metas de questões por fase: somam os totais e líquidos = inéditas × aproveitamento.
const { totais } = contest.questoes;
for (const campo of ['ineditas', 'repetidas', 'liquidos']) {
  const soma = contest.fases.reduce((s, f) => s + f.questoes[campo], 0);
  assert.equal(
    soma,
    totais[campo],
    `metas: ${campo} das fases somam ${soma}, esperado ${totais[campo]}`,
  );
}
for (const f of contest.fases) {
  const q = f.questoes;
  assert.equal(
    Math.round((q.ineditas * q.aproveitamento) / 100),
    q.liquidos,
    `fase ${f.nome}: líquidos ≠ inéditas × aproveitamento`,
  );
}

// 6c. Envelope de horas: blocos + fora dos blocos = total; trajetória dentro da prova e crescente.
{
  const o = contest.orcamento;
  const soma =
    Object.values(o.blocos).reduce((s, m) => s + m, 0) +
    o.foraDosBlocos.reduce((s, x) => s + x.minutos, 0);
  assert.equal(soma, o.total, `envelope soma ${soma} min, esperado ${o.total}`);
  assert.deepEqual(
    Object.keys(o.blocos).sort(),
    contest.pontuacao.blocos.map((b) => b.id).sort(),
    'envelope sem os blocos da prova',
  );
  for (const linha of ['marcoCompetitivo', 'excelencia']) {
    const pts = contest.trajetoria[linha];
    pts.forEach(([dia, nota], i) => {
      assert.ok(
        dia > contest.datas.inicioPlano && dia < contest.datas.prova,
        `${linha}: ${dia} fora do plano`,
      );
      assert.ok(
        nota >= 0 && nota <= contest.pontuacao.objetiva.itens,
        `${linha}: nota ${nota} fora da prova`,
      );
      if (i > 0)
        assert.ok(
          dia > pts[i - 1][0] && nota >= pts[i - 1][1],
          `${linha}: fora de ordem em ${dia}`,
        );
    });
  }
}

// 7. Discursiva: nota máxima pelos critérios = pontos da prova.
const disc = contest.pontuacao.discursiva;
const maxNota = disc.criterios.reduce((s, c) => s + c.peso * disc.escala[1], 0) / disc.divisor;
assert.ok(
  Math.abs(maxNota - disc.pontos) < 1e-9,
  `discursiva: nota máxima ${maxNota} ≠ ${disc.pontos}`,
);

const totalItens = edital.materias.reduce(
  (s, m) => s + m.topicos.reduce((t, x) => t + x.itens.length, 0),
  0,
);
console.log(
  `OK ${contest.id}: ${contest.frentes.length} frentes, ${topicRefs.length} tópicos, ${totalItens} itens do edital, folgas ${contest.ciclo.minutosFolga} min, plantões ${contest.ciclo.minutosPlantao} min.`,
);
