import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planWindows } from '../shared/planner';

// Diciembre 2026: el 8 (martes) es feriado; el 7 (lunes) es puente turístico.
const HOL = new Set(['2026-12-07', '2026-12-08', '2026-12-25']);

test('con 3 días libres arma la ventana más larga combinando finde y feriados', () => {
  const w = planWindows({ windowStart: '2026-12-01', windowEnd: '2026-12-20', daysOff: 3, tripDays: null }, HOL);
  // Mejor opción: sáb 5 → dom 13 (9 días) pidiendo sólo mié 9, jue 10 y vie 11
  assert.equal(w[0].start, '2026-12-05');
  assert.equal(w[0].end, '2026-12-13');
  assert.equal(w[0].days, 9);
  assert.equal(w[0].workdaysUsed, 3);
  assert.deepEqual(w[0].holidays, ['2026-12-07', '2026-12-08']);
  assert.ok(w.every((x) => x.workdaysUsed <= 3));
});

test('con duración fija prioriza las que gastan menos días hábiles', () => {
  const w = planWindows({ windowStart: '2026-12-01', windowEnd: '2026-12-20', daysOff: null, tripDays: 4 }, HOL);
  assert.equal(w[0].workdaysUsed, 0); // sáb 5 → mar 8 (finde + puente + feriado)
  assert.equal(w[0].start, '2026-12-05');
});

test('no repite ventanas casi iguales y respeta el límite', () => {
  const w = planWindows({ windowStart: '2027-01-01', windowEnd: '2027-03-31', daysOff: 2, tripDays: null }, new Set(), 5);
  assert.equal(w.length, 5);
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) assert.notEqual(w[i].start, w[j].start);
});
