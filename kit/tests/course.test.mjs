import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configureCourse, SERIES, moduleOf } from '../engine/theme.js';
import { profile, seriesFor, setLang } from '../engine/lang.js';

test('course.json drives the series name, references and modules', () => {
  configureCourse({ series: { zh: '线性代数', en: 'Linear Algebra' }, refs: { zh: 'Strang', en: 'Strang' }, modules: { mt: { zh: '期中', en: 'Midterm', outDir: 'Midterm' }, bad: { zh: 'x' } } });
  setLang('zh');
  assert.equal(profile().seriesLine, '线性代数 · Linear Algebra');
  assert.equal(profile().refs, '参考资料：Strang');
  assert.equal(profile('en').refs, 'References: Strang');
  assert.deepEqual(seriesFor('mt01'), { line: '期中 · Midterm', short: '期中' });
  assert.equal(moduleOf('mt01').outDir, 'Midterm');
  assert.equal(moduleOf('ba01'), null, 'module prefixes must be two letters');
  configureCourse({ series: { en: 'Only English' }, refs: { zh: '', en: '' } });
  assert.deepEqual({ ...SERIES }, { zh: 'Only English', en: 'Only English' });
  assert.equal(profile().seriesLine, 'Only English', 'no "A · A" when both names are equal');
  assert.equal(profile().refs, '', 'empty references hide the line');
  assert.equal(moduleOf('mt01'), null, 'modules are replaced, not merged');
});
