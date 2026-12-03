import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, solveEquation, solveLinearSystem, formatNumber, formatMathNotation, stringifyAst, differentiate, evaluateDerivative, integrateDefinite } from './math-engine.js';

const near = (a,b,tol=1e-8) => assert.ok(Math.abs(a-b) < tol, `${a} is not near ${b}`);

test('basic arithmetic, precedence and implicit multiplication', () => {
  assert.equal(calculate('2 + 3 * 4'), 14);
  assert.equal(calculate('2^3^2'), 512);
  assert.equal(calculate('2*3 + 1'), 7);
  assert.equal(calculate('2(3+4)'), 14);
  assert.equal(calculate('(2+3)(4-1)'), 15);
  assert.equal(calculate('5!'), 120);
  assert.equal(calculate('percent(25)'), .25);
  assert.equal(calculate('1,5 + 2.5'), 4);
});

test('roots and logarithms', () => {
  assert.equal(calculate('sqrt(81)'), 9);
  assert.equal(calculate('√81'), 9);
  assert.equal(calculate('root(27;3)'), 3);
  near(calculate('log(8;2)'),3);
  near(calculate('log_2(16)'),4);
  near(calculate('ln(e)'),1);
  assert.throws(() => calculate('ln(0)'), /Аргумент логарифма/);
});

test('trigonometry angle modes', () => {
  near(calculate('sin(90)', {angleMode:'deg'}),1);
  near(calculate('sin(pi/2)'),1);
});

test('linear and quadratic equations are solved analytically', () => {
  let r=solveEquation('2x + 5 = 13'); assert.equal(r.kind,'roots'); near(r.roots[0],4); assert.equal(r.approximate,false);
  r=solveEquation('x^2 - 5x + 6 = 0'); assert.equal(r.roots.length,2); near(r.roots[0],2); near(r.roots[1],3);
  r=solveEquation('x^2 + 1 = 0'); assert.equal(r.kind,'none');
});

test('biquadratic-like polynomial and repeated roots', () => {
  let r=solveEquation('x^3 - 3x = 0'); assert.equal(r.roots.length,3); near(r.roots[0],-Math.sqrt(3),1e-6); near(r.roots[1],0,1e-6); near(r.roots[2],Math.sqrt(3),1e-6);
  r=solveEquation('(x-1)^2*(x+2)=0'); assert.equal(r.roots.length,2); near(r.roots[0],-2,1e-6); near(r.roots[1],1,1e-6);
  r=solveEquation('x^4 - 5x^2 + 4 = 0'); assert.equal(r.roots.length,4); [-2,-1,1,2].forEach((v,i)=>near(r.roots[i],v,1e-6));
});

test('simple exponential and logarithmic equations transform to polynomial form', () => {
  let r=solveEquation('2^(x+1)=16'); near(r.roots[0],3); assert.equal(r.approximate,false);
  r=solveEquation('log_2(x)=3'); near(r.roots[0],8); assert.equal(r.approximate,false);
});

test('numerical solver rejects tangent asymptotes and confines Newton search', () => {
  const r=solveEquation('tan(x)=0');
  assert.equal(r.roots.length,63);
  assert.ok(r.roots.every(x=>x>=-100 && x<=100));
});

test('linear system 2x2', () => {
  const r=solveLinearSystem('2x + y = 7','x - y = 2'); assert.equal(r.kind,'unique'); near(r.x,3); near(r.y,1);
  assert.equal(solveLinearSystem('x+y=2','2x+2y=4').kind,'infinite');
  assert.equal(solveLinearSystem('x+y=2','x+y=3').kind,'none');
});

test('guardrails for invalid syntax and division by zero', () => {
  assert.throws(() => calculate('1/0'), /Деление на ноль/);
  assert.throws(() => calculate('unknown(3)'), /Неизвестная функция/);
  assert.throws(() => solveEquation('x + 2'), /знак/);
  assert.throws(() => solveEquation('y + 2 = 0'), /переменную x/);
  assert.equal(solveEquation('x/x = 1').kind, 'all');
});

test('number formatting', () => {
  assert.equal(formatNumber(0),'0');
  assert.equal(formatNumber(1.23456789012345),'1.23456789');
  assert.equal(formatNumber(1.23e-12),'1.23e-12');
  assert.equal(formatNumber(1.2e16),'1.2e16');
});

test('visual mathematical notation: roots, indexed roots, logarithms and superscripts', () => {
  near(calculate('√(25)'), 5);
  near(calculate('³√(27)'), 3);
  near(calculate('log₂(8)'), 3);
  near(calculate('(2)⁴'), 16);
  near(calculate('(3)⁻²'), 1/9);
});


test('compound logarithmic expressions are evaluated inside powers', () => {
  near(calculate('2^(5-log₂(8)+7)'), 512);
  near(calculate('(3)^(lg(100)+ln(e))'), 27);
});

test('equations with a compound logarithmic exponent become polynomials', () => {
  const r = solveEquation('x^(5-log₂(8)+7)=512');
  assert.equal(r.kind, 'roots');
  assert.equal(r.roots.length, 1);
  near(r.roots[0], 2, 1e-6);
  assert.equal(r.approximate, true);
});

test('polynomial expressions up to degree twelve are supported', () => {
  const r = solveEquation('x^10 - 1024 = 0');
  assert.equal(r.kind, 'roots');
  assert.equal(r.roots.length, 2);
  near(r.roots[0], -2, 1e-6);
  near(r.roots[1], 2, 1e-6);
});

test('symbolic derivatives and definite integration',()=>{
  near(evaluateDerivative('x^3+2*x',2),14);
  near(evaluateDerivative('sin(x)',0),1);
  near(integrateDefinite('x^2',0,3),9,1e-7);
  near(integrateDefinite('sin(x)',0,Math.PI),2,1e-7);
  assert.ok(differentiate('x^2').type==='binary');
});


test('arbitrary subscript logarithms are parsed and evaluated in expressions and equations', () => {
  near(calculate('log₅(25)'), 2);
  near(calculate('LOG₅(125)'), 3);
  near(calculate('2^(log₅(25))'), 4);
  near(calculate('log_7(343)'), 3);
  const r = solveEquation('x^(log₅(125)) = 8');
  assert.equal(r.kind, 'roots');
  near(r.roots[0], 2);
});

test('symbolic derivatives respect angle mode and logarithm bases', () => {
  near(evaluateDerivative('sin(x)', 30, {angleMode:'deg'}), Math.cos(Math.PI/6)*Math.PI/180, 1e-10);
  near(evaluateDerivative('cos(x)', 60, {angleMode:'deg'}), -Math.sin(Math.PI/3)*Math.PI/180, 1e-10);
  near(evaluateDerivative('logbase(x;2)', 4), 1/(4*Math.LN2), 1e-10);
  near(evaluateDerivative('log₅(x)', 25), 1/(25*Math.log(5)), 1e-10);
  near(evaluateDerivative('log(x; x+1)', 2), 0.26368727633117056, 1e-10);
  near(evaluateDerivative('root(x;3)', 8), 1/12, 1e-10);
  near(evaluateDerivative('root(x;3)', -8), 1/12, 1e-10);
});

test('display math notation converts internal syntax without altering compound exponents', () => {
  assert.equal(formatMathNotation('log_5(25) + root(27;3) + x^2 + x^(-3)'), 'log₅(25) + ³√(27) + x² + x⁻³');
  assert.equal(formatMathNotation('x^(5-log₂(8)+7)'), 'x^(5-log₂(8)+7)');
  assert.equal(formatMathNotation('logbase(8;2) + pi*x'), 'log₂(8) + π · x');
  assert.equal(formatMathNotation('log_5(25) + LOG_12(144)'), 'log₅(25) + log₁₂(144)');
});

test('definite integration validates controls and rejects sampled singularities', () => {
  assert.throws(() => integrateDefinite('x', 0, 1, {tolerance:0}), /Точность/);
  assert.throws(() => integrateDefinite('x', 0, 1, {maxDepth:0}), /Глубина/);
  assert.throws(() => integrateDefinite('1/x', -1, 1), /Деление на ноль|не определена/);
  near(integrateDefinite('x^2', 3, 0), -9, 1e-7);
});

test('derivative AST can be rendered as readable math syntax',()=>{
  const rendered=formatMathNotation(stringifyAst(differentiate('x^2 + 3*x')));
  assert.ok(rendered.includes('x'));
  assert.ok(rendered.includes('3'));
});

test('root degree must be an integer and real-domain boundaries are enforced',()=>{
  assert.throws(()=>calculate('root(16;2.5)'),/целым числом/);
  assert.throws(()=>calculate('root(16;0)'),/не может быть равна нулю/);
  assert.throws(()=>calculate('root(-16;2)'),/отрицательного числа/);
  near(calculate('root(-27;3)'),-3);
});

test('inverse trigonometry and derivative rules',()=>{
  near(calculate('asin(1)'),Math.PI/2);
  near(calculate('acos(1)'),0);
  near(calculate('atan(1)'),Math.PI/4);
  assert.throws(()=>calculate('asin(1.01)'),/только при/);
  near(evaluateDerivative('exp(x)',0),1);
  near(evaluateDerivative('cosh(x)',0),0);
  near(evaluateDerivative('sinh(x)',0),1);
  near(evaluateDerivative('tanh(x)',0),1);
});
