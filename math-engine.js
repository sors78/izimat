/* IZIMAT — self-contained school-level math engine.
 * No eval(), Function(), network requests, or runtime dependencies.
 */

const FUNCTIONS = new Set([
  'sqrt','cbrt','abs','sin','cos','tan','cot','asin','acos','atan',
  'sinh','cosh','tanh','ln','log','lg','log10','log2','logbase','exp',
  'floor','ceil','round','min','max','root','gcd','lcm','sign','arcsin','arccos','arctan','percent'
]);

const CONSTANTS = { pi: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2 };

function tokenize(source) {
  const s = String(source).replace(/[−–]/g, '-').replace(/×/g, '*').replace(/[÷·]/g, '/')
    .replace(/π/g, 'pi')
    .replace(/([a-zA-Z0-9.)]+)([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/g, (_,a,b) => a + '^(' + [...b].map(c=>c==='⁻'?'-':'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('') + ')')
    
    .replace(/log([₀₁₂₃₄₅₆₇₈₉]+)/gi, (_,b) => 'log_' + [...b].map(c=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).join(''))
    .replace(/([₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹]+)√\(([^()]*)\)/g, (_,d,x) => 'root(' + x + ';' + [...d].map(c=>'₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)%10).join('') + ')')
    .replace(/√\(([^()]*)\)/g, 'sqrt($1)')
    .replace(/√\s*((?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?)/gi, 'sqrt($1)')
    .replace(/√/g, 'sqrt');
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    const num = s.slice(i).match(/^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?/i);
    if (num) {
      const value = Number(num[0].replace(',', '.'));
      if (!Number.isFinite(value)) throw new Error('Некорректное число');
      out.push({ type: 'number', value }); i += num[0].length; continue;
    }
    const ident = s.slice(i).match(/^[a-zA-Z_][a-zA-Z_0-9]*/);
    if (ident) { out.push({ type: 'id', value: ident[0].toLowerCase() }); i += ident[0].length; continue; }
    if ('+-*/^%!,();'.includes(ch)) { out.push({ type: ch, value: ch }); i++; continue; }
    if (ch === '=') throw new Error('В калькуляторе используйте выражение без «=». Для уравнений откройте раздел «Уравнения».');
    throw new Error(`Неизвестный символ: «${ch}»`);
  }
  out.push({ type: 'eof' });
  return out;
}

class Parser {
  constructor(source) { this.tokens = tokenize(source); this.pos = 0; }
  peek() { return this.tokens[this.pos]; }
  take(type) {
    const t = this.peek();
    if (type && t.type !== type) throw new Error(`Ожидался символ «${type}»`);
    this.pos++; return t;
  }
  parse() {
    if (this.peek().type === 'eof') throw new Error('Введите математическое выражение');
    const node = this.expression(0);
    if (this.peek().type !== 'eof') throw new Error(`Лишний символ: «${this.peek().value}»`);
    return node;
  }
  expression(minPrec) {
    let left = this.prefix();
    while (true) {
      const t = this.peek();
      if (t.type === '!') {
        if (5 < minPrec) break;
        this.take('!'); left = { type: 'call', name: 'factorial', args: [left] }; continue;
      }
      let op = t.type, prec, rightAssoc = false, implicit = false;
      if (['+','-','*','/','%','^'].includes(op)) {
        prec = ({ '+':1, '-':1, '*':2, '/':2, '%':2, '^':4 })[op];
        rightAssoc = op === '^';
      } else if (this.startsPrimary(t)) {
        op = '*'; prec = 2; implicit = true;
      } else break;
      if (prec < minPrec) break;
      if (!implicit) this.take();
      const right = this.expression(prec + (rightAssoc ? 0 : 1));
      left = { type: 'binary', op, left, right };
    }
    return left;
  }
  startsPrimary(t) {
    return t.type === 'number' || t.type === '(' || t.type === 'id';
  }
  prefix() {
    const t = this.peek();
    if (t.type === '+' || t.type === '-') {
      this.take(); return { type: 'unary', op: t.type, value: this.expression(3) };
    }
    if (t.type === 'number') { this.take(); return { type: 'number', value: t.value }; }
    if (t.type === '(') {
      this.take('('); const n = this.expression(0); this.take(')'); return n;
    }
    if (t.type === 'id') {
      this.take(); const name = t.value;
      if (this.peek().type === '(') {
        if (!FUNCTIONS.has(name) && !/^log_\d+$/.test(name)) throw new Error(`Неизвестная функция: ${name}`);
        this.take('('); const args = [];
        if (this.peek().type !== ')') {
          do { args.push(this.expression(0)); if (this.peek().type !== ';') break; this.take(';'); } while (true);
        }
        this.take(')');
        return { type: 'call', name, args };
      }
      if (Object.hasOwn(CONSTANTS, name)) return { type: 'number', value: CONSTANTS[name] };
      if (name === 'x' || name === 'y') return { type: 'variable', name };
      if (/^log_\d+$/.test(name)) throw new Error(`Запишите ${name}(аргумент)`);
      throw new Error(`Неизвестная переменная или константа: ${name}`);
    }
    if (t.type === 'eof') throw new Error('Выражение неожиданно закончилось');
    throw new Error(`Неожиданный символ: «${t.value}»`);
  }
}

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) throw new Error('Факториал определён для целых неотрицательных чисел');
  if (n > 170) throw new Error('Слишком большое значение факториала');
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
function gcd(a, b) { a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b)); while (b) [a, b] = [b, a % b]; return a; }
function assertArgs(name, args, min, max = min) {
  if (args.length < min || args.length > max) throw new Error(`Функция ${name} принимает ${min === max ? min : `${min}–${max}`} аргумента`);
}
function safeNumber(value) {
  if (Number.isNaN(value)) throw new Error('Выражение не имеет действительного значения');
  if (!Number.isFinite(value)) throw new Error('Слишком большое или неопределённое значение');
  return value;
}

export function evaluateAst(node, vars = {}, options = {}) {
  const angleMode = options.angleMode || 'rad';
  const angle = angleMode === 'deg' ? Math.PI / 180 : 1;
  if (node.type === 'number') return node.value;
  if (node.type === 'variable') {
    if (!Object.hasOwn(vars, node.name)) throw new Error(`Для переменной ${node.name} не задано значение`);
    return vars[node.name];
  }
  if (node.type === 'unary') { const v = evaluateAst(node.value, vars, options); return node.op === '-' ? -v : v; }
  if (node.type === 'binary') {
    const a = evaluateAst(node.left, vars, options), b = evaluateAst(node.right, vars, options);
    switch (node.op) {
      case '+': return safeNumber(a + b);
      case '-': return safeNumber(a - b);
      case '*': return safeNumber(a * b);
      case '/': if (b === 0) throw new Error('Деление на ноль'); return safeNumber(a / b);
      case '%': if (b === 0) throw new Error('Остаток от деления на ноль'); return safeNumber(a % b);
      case '^': return safeNumber(a ** b);
      default: throw new Error('Неизвестная операция');
    }
  }
  if (node.type === 'call') {
    const n = node.name;
    if (n === 'factorial') { assertArgs('!', node.args, 1); return factorial(evaluateAst(node.args[0], vars, options)); }
    const a = node.args.map(x => evaluateAst(x, vars, options));
    if (/^log_\d+$/.test(n)) { assertArgs(n, a, 1); const base = Number(n.slice(4)); return logValue(a[0], base); }
    switch (n) {
      case 'sqrt': assertArgs(n,a,1); if (a[0] < 0) throw new Error('Корень чётной степени из отрицательного числа не является действительным'); return Math.sqrt(a[0]);
      case 'cbrt': assertArgs(n,a,1); return Math.cbrt(a[0]);
      case 'root': assertArgs(n,a,2); return rootValue(a[0], a[1]);
      case 'abs': assertArgs(n,a,1); return Math.abs(a[0]);
      case 'sin': assertArgs(n,a,1); return Math.sin(a[0] * angle);
      case 'cos': assertArgs(n,a,1); return Math.cos(a[0] * angle);
      case 'tan': assertArgs(n,a,1); if (Math.abs(Math.cos(a[0] * angle)) < 1e-14) throw new Error('Тангенс не определён для этого угла'); return Math.tan(a[0] * angle);
      case 'cot': assertArgs(n,a,1); if (Math.abs(Math.sin(a[0] * angle)) < 1e-14) throw new Error('Котангенс не определён для этого угла'); return 1 / Math.tan(a[0] * angle);
      case 'asin': case 'arcsin': assertArgs(n,a,1); if (Math.abs(a[0]) > 1) throw new Error('Арксинус определён только при -1 ≤ x ≤ 1'); return Math.asin(a[0]) / angle;
      case 'acos': case 'arccos': assertArgs(n,a,1); if (Math.abs(a[0]) > 1) throw new Error('Арккосинус определён только при -1 ≤ x ≤ 1'); return Math.acos(a[0]) / angle;
      case 'atan': case 'arctan': assertArgs(n,a,1); return Math.atan(a[0]) / angle;
      case 'sinh': assertArgs(n,a,1); return Math.sinh(a[0]);
      case 'cosh': assertArgs(n,a,1); return Math.cosh(a[0]);
      case 'tanh': assertArgs(n,a,1); return Math.tanh(a[0]);
      case 'ln': assertArgs(n,a,1); return logValue(a[0], Math.E);
      case 'lg': case 'log10': case 'log':
        assertArgs(n,a,1,2); return a.length === 1 ? logValue(a[0], 10) : logValue(a[0], a[1]);
      case 'log2': assertArgs(n,a,1); return logValue(a[0], 2);
      case 'logbase': assertArgs(n,a,2); return logValue(a[0], a[1]);
      case 'exp': assertArgs(n,a,1); return safeNumber(Math.exp(a[0]));
      case 'floor': assertArgs(n,a,1); return Math.floor(a[0]);
      case 'ceil': assertArgs(n,a,1); return Math.ceil(a[0]);
      case 'round': assertArgs(n,a,1,2); return a.length === 1 ? Math.round(a[0]) : Number(a[0].toFixed(Math.max(0, Math.min(12, Math.trunc(a[1])))));
      case 'min': if (!a.length) throw new Error('Укажите хотя бы одно число'); return Math.min(...a);
      case 'max': if (!a.length) throw new Error('Укажите хотя бы одно число'); return Math.max(...a);
      case 'gcd': case 'lcm': assertArgs(n,a,2); if(!a.every(Number.isSafeInteger))throw new Error('Функция '+n+' принимает только безопасные целые числа'); return n==='gcd'?gcd(a[0],a[1]):(a[0]===0||a[1]===0?0:Math.abs(a[0]*a[1])/gcd(a[0],a[1]));
      case 'sign': assertArgs(n,a,1); return Math.sign(a[0]);
      case 'percent': assertArgs(n,a,1); return a[0] / 100;
      default: throw new Error(`Функция ${n} пока не поддерживается`);
    }
  }
  throw new Error('Ошибка структуры выражения');
}

function logValue(value, base) {
  if (!(value > 0)) throw new Error('Аргумент логарифма должен быть больше нуля');
  if (!(base > 0) || base === 1) throw new Error('Основание логарифма должно быть положительным и не равным 1');
  return safeNumber(Math.log(value) / Math.log(base));
}
function rootValue(value, degree) {
  if (!Number.isFinite(degree) || !Number.isInteger(degree)) throw new Error('Степень корня должна быть конечным целым числом');
  if (degree === 0) throw new Error('Степень корня не может быть равна нулю');
  if (value < 0 && Number.isInteger(degree) && Math.abs(degree % 2) === 1) return -((-value) ** (1 / degree));
  if (value < 0) throw new Error('Корень чётной степени из отрицательного числа не является действительным');
  return safeNumber(value ** (1 / degree));
}

export function parseExpression(source) { return new Parser(source).parse(); }
export function calculate(source, options = {}) { return safeNumber(evaluateAst(parseExpression(source), {}, options)); }

const EPS = 1e-10;
function trimPoly(p) {
  const a = p.slice();
  while (a.length > 1 && Math.abs(a[a.length - 1]) < EPS) a.pop();
  return a;
}
function addPoly(a,b,scale=1) { const r = Array(Math.max(a.length,b.length)).fill(0); for(let i=0;i<r.length;i++) r[i]=(a[i]||0)+scale*(b[i]||0); return trimPoly(r); }
function mulPoly(a,b) {
  if (a.length + b.length - 2 > 12) throw new Error('Для точного алгебраического преобразования поддерживаются многочлены не выше 12-й степени');
  const r = Array(a.length+b.length-1).fill(0);
  a.forEach((v,i)=>b.forEach((w,j)=>r[i+j]+=v*w)); return trimPoly(r);
}
export function toPolynomial(node) {
  if (node.type === 'number') return [node.value];
  if (node.type === 'variable' && node.name === 'x') return [0,1];
  if (node.type === 'unary') { const p=toPolynomial(node.value); return node.op==='-'?p.map(v=>-v):p; }
  if (node.type === 'binary') {
    const a=toPolynomial(node.left), b=toPolynomial(node.right);
    switch(node.op) {
      case '+': return addPoly(a,b);
      case '-': return addPoly(a,b,-1);
      case '*': return mulPoly(a,b);
      case '/': if(b.length!==1 || Math.abs(b[0])<EPS) throw new Error('В многочлене можно делить только на ненулевую константу'); return a.map(v=>v/b[0]);
      case '^': {
        // Показатель может быть не просто цифрой, а выражением с константами,
        // логарифмами и скобками: x^(5-log₂(8)+7) -> x^9.
        const exponent = constValue(node.right);
        if (exponent === null || !Number.isInteger(exponent) || exponent < 0 || exponent > 12)
          throw new Error('Для многочлена показатель должен быть целым числом от 0 до 12');
        let r=[1]; for(let i=0;i<exponent;i++) r=mulPoly(r,a); return r;
      }
      default: throw new Error('Остаток от деления не входит в алгебраический многочлен');
    }
  }
  throw new Error('Выражение содержит функцию или переменную, не являющуюся многочленом');
}

function constValue(node) {
  try { return evaluateAst(node, {}); } catch { return null; }
}
function solveLinearPoly(p) {
  const a=p[1]||0, b=p[0]||0;
  if (Math.abs(a)<EPS) return Math.abs(b)<EPS ? { all:true, roots:[] } : { none:true, roots:[] };
  return { roots:[-b/a], degree:1 };
}
function solveQuadraticPoly(p) {
  const c=p[0]||0, b=p[1]||0, a=p[2]||0;
  if (Math.abs(a)<EPS) return solveLinearPoly([c,b]);
  let d=b*b-4*a*c;
  const tol=1e-12*(b*b+Math.abs(4*a*c)+1);
  if (d < -tol) return { roots:[], degree:2, discriminant:d };
  if (Math.abs(d)<=tol) return { roots:[-b/(2*a)], degree:2, discriminant:0 };
  d=Math.max(0,d); const sd=Math.sqrt(d); const q=-0.5*(b+Math.sign(b||1)*sd);
  const roots=q===0?[-b/(2*a)]:[q/a,c/q];
  return { roots:roots.sort((x,y)=>x-y), degree:2, discriminant:d };
}
function polyEval(p,x) { let r=0; for(let i=p.length-1;i>=0;i--) r=r*x+p[i]; return r; }
function polyScale(p,x) { let r=0, ax=Math.abs(x), pow=1; for(const c of p){r+=Math.abs(c)*pow;pow*=ax;} return Math.max(1,r); }
function bisectPoly(p,lo,hi) {
  let flo=polyEval(p,lo);
  for(let i=0;i<120;i++) { const mid=(lo+hi)/2, fm=polyEval(p,mid); if(Math.abs(fm)<1e-13*polyScale(p,mid) || Math.abs(hi-lo)<1e-12*(1+Math.abs(mid))) return mid; if(Math.sign(flo)===Math.sign(fm)){lo=mid;flo=fm;} else hi=mid; }
  return (lo+hi)/2;
}
function polynomialRoots(p) {
  p=trimPoly(p); const degree=p.length-1;
  if(degree<=0) return [];
  if(degree===1) return [-p[0]/p[1]];
  if(degree===2) return solveQuadraticPoly(p).roots;
  const lead=Math.abs(p[degree]);
  const bound=1+Math.max(...p.slice(0,-1).map(v=>Math.abs(v)/lead));
  const derivative=p.slice(1).map((v,i)=>v*(i+1));
  const critical=polynomialRoots(derivative).filter(x=>x>-bound && x<bound).sort((a,b)=>a-b);
  const cuts=[-bound,...critical,bound]; const roots=[];
  const add=(x)=>{ if(Number.isFinite(x) && !roots.some(r=>Math.abs(r-x)<1e-7*(1+Math.abs(x)))) roots.push(x); };
  for(const x of critical) if(Math.abs(polyEval(p,x))<1e-8*polyScale(p,x)) add(x);
  for(let i=0;i<cuts.length-1;i++) {
    const lo=cuts[i], hi=cuts[i+1], fl=polyEval(p,lo), fh=polyEval(p,hi);
    if(Math.abs(fl)<1e-12*polyScale(p,lo)) add(lo);
    if(Math.abs(fh)<1e-12*polyScale(p,hi)) add(hi);
    if(Number.isFinite(fl)&&Number.isFinite(fh)&&fl!==0&&fh!==0&&Math.sign(fl)!==Math.sign(fh)) add(bisectPoly(p,lo,hi));
  }
  return roots.sort((a,b)=>a-b);
}

function linearForm2(node) {
  if(node.type==='number') return {x:0,y:0,c:node.value};
  if(node.type==='variable') return node.name==='x'?{x:1,y:0,c:0}:{x:0,y:1,c:0};
  if(node.type==='unary') { const q=linearForm2(node.value), k=node.op==='-'?-1:1; return {x:q.x*k,y:q.y*k,c:q.c*k}; }
  if(node.type==='binary') {
    const a=linearForm2(node.left), b=linearForm2(node.right);
    if(node.op==='+'||node.op==='-') { const k=node.op==='+'?1:-1; return {x:a.x+k*b.x,y:a.y+k*b.y,c:a.c+k*b.c}; }
    if(node.op==='*') {
      const aConst=Math.abs(a.x)+Math.abs(a.y)<EPS, bConst=Math.abs(b.x)+Math.abs(b.y)<EPS;
      if(aConst) return {x:b.x*a.c,y:b.y*a.c,c:b.c*a.c};
      if(bConst) return {x:a.x*b.c,y:a.y*b.c,c:a.c*b.c};
    }
    if(node.op==='/') { if(Math.abs(b.x)+Math.abs(b.y)<EPS && Math.abs(b.c)>EPS) return {x:a.x/b.c,y:a.y/b.c,c:a.c/b.c}; }
  }
  throw new Error('Система должна содержать только линейные выражения вида ax + by = c');
}

function findSimpleTransform(left,right) {
  const sides=[[left,right],[right,left]];
  for(const [side,other] of sides) {
    const target=constValue(other); if(target===null) continue;
    if(side.type==='binary' && side.op==='^') {
      const base=constValue(side.left);
      if(base!==null && base>0 && base!==1 && target>0) {
        const exp=toPolynomial(side.right);
        if(exp.length<=2) return {poly:addPoly(exp,[Math.log(target)/Math.log(base)],-1), note:`Так как ${base} > 0 и ${base} ≠ 1, приравниваем показатели: показатель = log_${base}(${target}).`};
      }
    }
    if(side.type==='call' && side.name==='exp' && side.args.length===1 && target>0) {
      const p=toPolynomial(side.args[0]); if(p.length<=2) return {poly:addPoly(p,[Math.log(target)] ,-1), note:`Применяем обратную функцию: показатель = ln(${target}).`};
    }
    if(side.type==='call') {
      const name=side.name; let base=null, arg=null;
      if(/^log_\d+$/.test(name)) { base=Number(name.slice(4)); arg=side.args[0]; }
      else if(name==='ln') { base=Math.E; arg=side.args[0]; }
      else if(['lg','log10','log','log2','logbase'].includes(name)) {
        if(name==='logbase') { arg=side.args[0]; base=constValue(side.args[1]); }
        else if(name==='log' && side.args.length===2) { arg=side.args[0]; base=constValue(side.args[1]); }
        else { arg=side.args[0]; base=name==='log2'?2:10; }
      }
      if(arg && base!==null && base>0 && base!==1) {
        const p=toPolynomial(arg); if(p.length<=2) return {poly:addPoly(p,[-(base**target)],1), note:`Переходим от логарифма к показательной форме: аргумент = ${base}^(${target}).`};
      }
    }
  }
  return null;
}

export function splitEquation(source) {
  const s=String(source).trim(); let depth=0, eq=-1;
  for(let i=0;i<s.length;i++) { if(s[i]==='(') depth++; else if(s[i]===')') depth--; else if(s[i]==='=' && depth===0) { if(eq!==-1) throw new Error('Используйте только один знак равенства'); eq=i; } }
  if(eq<0) throw new Error('В уравнении должен быть знак «=»');
  return [s.slice(0,eq).trim(),s.slice(eq+1).trim()];
}

function collectVariables(node, target = new Set()) {
  if (node.type === 'variable') target.add(node.name);
  if (node.type === 'unary') collectVariables(node.value, target);
  if (node.type === 'binary') { collectVariables(node.left, target); collectVariables(node.right, target); }
  if (node.type === 'call') node.args.forEach(arg => collectVariables(arg, target));
  return target;
}

export function solveEquation(source, options = {}) {
  const [lhs,rhs]=splitEquation(source);
  const left=parseExpression(lhs), right=parseExpression(rhs);
  const variables = new Set([...collectVariables(left), ...collectVariables(right)]);
  if ([...variables].some(name => name !== 'x')) throw new Error('В этом разделе используйте переменную x. Для x и y откройте «Системы».');
  let poly, transformNote=null, numericOnly=false;
  try { poly=addPoly(toPolynomial(left),toPolynomial(right),-1); }
  catch {
    const transformed=findSimpleTransform(left,right);
    if(transformed) { poly=transformed.poly; transformNote=transformed.note; }
    else numericOnly=true;
  }
  if(!numericOnly) {
    poly=trimPoly(poly);
    const degree=poly.length-1;
    if(degree===0) return {kind:Math.abs(poly[0])<EPS?'all':'none', roots:[], steps:[`Переносим все слагаемые в левую часть: получаем ${poly[0]} = 0.`,Math.abs(poly[0])<EPS?'Равенство верно при любом x.':'Получили неверное числовое равенство: решений нет.']};
    let result;
    if(degree===1) result=solveLinearPoly(poly);
    else if(degree===2) result=solveQuadraticPoly(poly);
    else result={roots:polynomialRoots(poly),degree};
    const steps=[`Переносим всё в левую часть: ${formatPolynomial(poly)} = 0.`];
    if(transformNote) steps.unshift(transformNote);
    if(degree===1) steps.push(`${formatNumber(poly[1])}x ${poly[0]>=0?'+':''}${formatNumber(poly[0])} = 0. Выражаем x: x = ${formatNumber(-poly[0])} / ${formatNumber(poly[1])}.`);
    if(degree===2) steps.push(`Находим дискриминант: D = b² − 4ac = ${formatNumber(result.discriminant)}.` , result.discriminant<0?'Так как D < 0, действительных корней нет.':result.discriminant===0?'Так как D = 0, один корень: x = −b / (2a).':'Так как D > 0, используем формулу x = (−b ± √D) / (2a).');
    if(degree>2) steps.push(`Степень многочлена: ${degree}. Для многочленов выше второй степени действительные корни находятся численно: изолируем интервалы с помощью производных и уточняем корни методом бисекции. Результат приближённый.`);
    return { kind:result.roots.length?'roots':'none', roots:result.roots.map(x=>Math.abs(x)<1e-12?0:x), degree, steps, approximate:degree>2, discriminant:result.discriminant };
  }
  const f=(x)=>evaluateAst(left,{x},options)-evaluateAst(right,{x},options);
  const numerical = numericRoots(f);
  if (numerical.all) return {kind:'all',roots:[],approximate:true,steps:['На проверенных точках выражения совпадают на общей области определения.','Решение бесконечное; для окончательной записи необходимо явно указать ОДЗ исходного уравнения.']};
  const roots=numerical.roots;
  return {kind:roots.length?'roots':'none',roots,approximate:true,steps:['Уравнение содержит логарифмические, показательные, дробно-рациональные или другие нелинейные функции.','Используется численный поиск на интервале [−100; 100] с проверкой области определения и уточнением методом бисекции.','Численные корни являются приближёнными; для строгого доказательства требуется преобразование с учётом ОДЗ.']};
}

function numericRoots(fn) {
  const roots=[];
  const add=x=>{if(Number.isFinite(x)&&!roots.some(r=>Math.abs(r-x)<1e-6*(1+Math.abs(x)))) roots.push(x);};
  const lo=-100, hi=100, steps=8000, dx=(hi-lo)/steps;
  let prevX=lo, prevY, zeroRun=0, hasIntervalOfZeros=false;
  try{prevY=fn(prevX);}catch{prevY=NaN;}
  for(let i=1;i<=steps;i++) {
    const x=lo+i*dx; let y; try{y=fn(x);}catch{y=NaN;}
    if(Number.isFinite(y)&&Math.abs(y)<1e-10) { add(x); zeroRun++; if(zeroRun>=5) hasIntervalOfZeros=true; }
    else zeroRun=0;
    if(Number.isFinite(prevY)&&Number.isFinite(y)&&Math.sign(prevY)!==Math.sign(y)) {
      let a=prevX,b=x,fa=prevY;
      for(let j=0;j<90;j++){const m=(a+b)/2;let fm;try{fm=fn(m);}catch{break;}if(!Number.isFinite(fm))break;if(Math.abs(fm)<1e-12||Math.abs(b-a)<1e-12){a=b=m;break;}if(Math.sign(fa)===Math.sign(fm)){a=m;fa=fm;}else b=m;}
      const candidate=(a+b)/2;
      try { const residual=fn(candidate); if(Number.isFinite(residual) && Math.abs(residual)<1e-7) add(candidate); } catch {}
    }
    prevX=x;prevY=y;
  }
  if (hasIntervalOfZeros) return {all:true, roots:[]};
  // Newton seeds can recover some tangent/even-multiplicity roots missed by sign changes.
  for(let seed=-100;seed<=100;seed+=2.5) {
    let x=seed;
    for(let i=0;i<35;i++) {
      let y,yp; try{y=fn(x);yp=(fn(x+1e-5)-fn(x-1e-5))/2e-5;}catch{break;}
      if(!Number.isFinite(y)||!Number.isFinite(yp)||Math.abs(yp)<1e-12)break;
      const nx=x-y/yp; if(!Number.isFinite(nx)||Math.abs(nx)>1e5)break;
      if(Math.abs(nx-x)<1e-11){x=nx;break;} x=nx;
    }
    try{if(x>=lo && x<=hi && Math.abs(fn(x))<1e-7) add(x);}catch{}
  }
  return {all:false, roots:roots.sort((a,b)=>a-b)};
}

export function solveLinearSystem(eq1, eq2) {
  const [a1,b1]=splitEquation(eq1), [a2,b2]=splitEquation(eq2);
  const p=linearForm2(parseExpression(a1)), q=linearForm2(parseExpression(b1));
  const r=linearForm2(parseExpression(a2)), s=linearForm2(parseExpression(b2));
  const A=p.x-q.x, B=p.y-q.y, C=q.c-p.c;
  const D=r.x-s.x, E=r.y-s.y, F=s.c-r.c;
  const det=A*E-B*D;
  const scale=Math.max(1,Math.abs(A),Math.abs(B),Math.abs(D),Math.abs(E));
  if(Math.abs(det)<1e-12*scale*scale) {
    const consistent=Math.abs(A*F-D*C)<1e-9 && Math.abs(B*F-E*C)<1e-9;
    return {kind:consistent?'infinite':'none',steps:['Приводим систему к виду a₁x + b₁y = c₁ и a₂x + b₂y = c₂.',consistent?'Уравнения задают одну и ту же прямую: решений бесконечно много.':'Определитель равен нулю, а уравнения несовместны: решений нет.']};
  }
  const x=(C*E-B*F)/det, y=(A*F-C*D)/det;
  return {kind:'unique',x,y,steps:['Приводим систему к стандартному виду:','Используем определитель Δ = a₁b₂ − a₂b₁.','По формулам Крамера: x = (c₁b₂ − b₁c₂) / Δ; y = (a₁c₂ − c₁a₂) / Δ.']};
}

export function formatNumber(value, precision=10) {
  if (!Number.isFinite(value)) return String(value);
  if (Object.is(value,-0) || Math.abs(value)<1e-13) value=0;
  const abs=Math.abs(value);
  if ((abs!==0 && abs<1e-7)||abs>=1e12) {
    const [rawMantissa, rawExponent] = value.toExponential(Math.max(0, precision-1)).split('e');
    const mantissa = rawMantissa.includes('.') ? rawMantissa.replace(/0+$/, '').replace(/\.$/, '') : rawMantissa;
    return `${mantissa}e${Number(rawExponent)}`;
  }
  return Number(value.toPrecision(precision)).toString();
}
function formatPolynomial(p) {
  return p.map((c,i)=>({c,i})).filter(o=>Math.abs(o.c)>EPS).reverse().map(({c,i},idx)=>{
    const abs=Math.abs(c), coeff=i===0||Math.abs(abs-1)>EPS?formatNumber(abs):'';
    const term=coeff+(i===0?'':i===1?'x':`x^${i}`);
    return `${idx===0?(c<0?'−':''):(c<0?' − ':' + ')}${term}`;
  }).join('') || '0';
}

// Calculus helpers. Derivatives are symbolic ASTs; definite integrals use adaptive Simpson quadrature.
export function differentiate(source, variable, options) {
  variable=variable||'x'; options=options||{};
  const ast=typeof source==='string'?parseExpression(source):source;
  const angleScale=options.angleMode==='deg'?Math.PI/180:1;
  const num=value=>({type:'number',value});
  const call=(name,args)=>({type:'call',name,args});
  const bin=(op,left,right)=>({type:'binary',op,left,right});
  const mul=(a,b)=>bin('*',a,b), div=(a,b)=>bin('/',a,b), add=(a,b)=>bin('+',a,b), sub=(a,b)=>bin('-',a,b);
  const scale=(node,value)=>value===1?node:mul(num(value),node);
  const d=n=>{
    if(n.type==='number')return num(0);
    if(n.type==='variable')return num(n.name===variable?1:0);
    if(n.type==='unary')return {type:'unary',op:n.op,value:d(n.value)};
    if(n.type==='binary'){
      const u=n.left,v=n.right,du=d(u),dv=d(v);
      switch(n.op){
        case '+':return add(du,dv);
        case '-':return sub(du,dv);
        case '*':return add(mul(du,v),mul(u,dv));
        case '/':return div(sub(mul(du,v),mul(u,dv)),bin('^',v,num(2)));
        case '^':
          if(v.type==='number')return mul(mul(v,bin('^',u,num(v.value-1))),du);
          if(u.type==='number')return mul(mul(n,num(Math.log(u.value))),dv);
          return mul(n,add(mul(dv,call('ln',[u])),div(mul(v,du),u)));
      }
    }
    if(n.type==='call'){
      const u=n.args[0],du=d(u),negative=node=>({type:'unary',op:'-',value:node});
      if(/^log_\d+$/.test(n.name)){const base=Number(n.name.slice(4));return div(du,mul(u,num(Math.log(base))));}
      switch(n.name){
        case 'sin':return scale(mul(call('cos',[u]),du),angleScale);
        case 'cos':return scale(mul(negative(call('sin',[u])),du),angleScale);
        case 'tan':return scale(div(du,bin('^',call('cos',[u]),num(2))),angleScale);
        case 'cot':return scale(div(negative(du),bin('^',call('sin',[u]),num(2))),angleScale);
        case 'asin':case 'arcsin':return scale(div(du,call('sqrt',[sub(num(1),bin('^',u,num(2)))])),1/angleScale);
        case 'acos':case 'arccos':return scale(negative(div(du,call('sqrt',[sub(num(1),bin('^',u,num(2)))]))),1/angleScale);
        case 'atan':case 'arctan':return scale(div(du,add(num(1),bin('^',u,num(2)))),1/angleScale);
        case 'ln':return div(du,u);
        case 'lg':case 'log10':return div(du,mul(u,num(Math.LN10)));
        case 'log2':return div(du,mul(u,num(Math.LN2)));
        case 'log':case 'logbase':
          if(n.args.length===1)return div(du,mul(u,num(Math.LN10)));
          if(n.args.length!==2)throw Error('Для производной логарифма укажите аргумент и основание');
          {const base=n.args[1],db=d(base),lnBase=call('ln',[base]),lnArg=call('ln',[u]);return div(sub(mul(div(du,u),lnBase),mul(lnArg,div(db,base))),bin('^',lnBase,num(2)));}
        case 'exp':return mul(n,du);
        case 'sqrt':return div(du,mul(num(2),n));
        case 'cbrt':return div(du,mul(num(3),bin('^',n,num(2))));
        case 'root':
          if(n.args.length!==2||n.args[1].type!=='number')throw Error('Производная корня поддерживает постоянную степень корня');
          {const degree=n.args[1].value;if(degree===0)throw Error('Степень корня не может быть равна нулю');return div(du,mul(num(degree),bin('^',call('root',[u,num(degree)]),num(degree-1))));}
        case 'sinh':return mul(call('cosh',[u]),du);
        case 'cosh':return mul(call('sinh',[u]),du);
        case 'tanh':return div(du,bin('^',call('cosh',[u]),num(2)));
      }
    }
    throw Error('Символьная производная этой конструкции пока не поддерживается');
  };
  return d(ast);
}
export function evaluateDerivative(source,x,options){options=options||{};return evaluateAst(differentiate(source,'x',options),{x},options);}
export function stringifyAst(node){
  if(node.type==='number')return formatNumber(node.value,12);
  if(node.type==='variable')return node.name;
  if(node.type==='unary')return '('+node.op+stringifyAst(node.value)+')';
  if(node.type==='binary')return '('+stringifyAst(node.left)+node.op+stringifyAst(node.right)+')';
  if(node.type==='call'){if(node.name==='factorial')return stringifyAst(node.args[0])+'!';return node.name+'('+node.args.map(stringifyAst).join(';')+')';}
  throw Error('Неизвестный узел математического выражения');
}
export function integrateDefinite(source,a,b,options){
  options=options||{};const tolerance=options.tolerance===undefined?1e-9:options.tolerance,maxDepth=options.maxDepth===undefined?20:options.maxDepth,angleMode=options.angleMode||'rad';
  if(!Number.isFinite(a)||!Number.isFinite(b))throw Error('Пределы интегрирования должны быть конечными');
  if(!Number.isFinite(tolerance)||tolerance<=0)throw Error('Точность интегрирования должна быть положительным конечным числом');
  if(!Number.isInteger(maxDepth)||maxDepth<1||maxDepth>30)throw Error('Глубина интегрирования должна быть целым числом от 1 до 30');
  if(a===b)return 0;
  const sign=a<=b?1:-1;if(a>b)[a,b]=[b,a];
  const ast=parseExpression(source);
  const f=x=>{const value=evaluateAst(ast,{x},{angleMode});if(!Number.isFinite(value))throw Error('Подынтегральная функция не определена на отрезке интегрирования');return value;};
  const sim=(l,r,fl,fm,fr)=>(r-l)*(fl+4*fm+fr)/6;
  const recurse=(l,r,fl,fm,fr,whole,eps,depth)=>{
    const m=(l+r)/2,lm=(l+m)/2,rm=(m+r)/2,flm=f(lm),frm=f(rm),left=sim(l,m,fl,flm,fm),right=sim(m,r,fm,frm,fr),delta=left+right-whole;
    if(depth<=0||Math.abs(delta)<=15*eps)return left+right+delta/15;
    return recurse(l,m,fl,flm,fm,left,eps/2,depth-1)+recurse(m,r,fm,frm,fr,right,eps/2,depth-1);
  };
  const fa=f(a),fb=f(b),m=(a+b)/2,fm=f(m);
  return sign*recurse(a,b,fa,fm,fb,sim(a,b,fa,fm,fb),tolerance,maxDepth);
}
const SUPERSCRIPT_DIGITS={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','-':'⁻','+':'⁺'};
const SUBSCRIPT_DIGITS={'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉'};
export function formatMathNotation(source){
  let text=String(source);
  text=text.replace(/\blogbase\(([^();]+);\s*(\d+)\)/gi,(_,arg,base)=>'log'+[...base].map(c=>SUBSCRIPT_DIGITS[c]).join('')+'('+arg+')');
  text=text.replace(/\blog\(([^();]+);\s*(\d+)\)/gi,(_,arg,base)=>'log'+[...base].map(c=>SUBSCRIPT_DIGITS[c]).join('')+'('+arg+')');
  text=text.replace(/\blog_(\d+)\s*\(/gi,(_,base)=>'log'+[...base].map(c=>SUBSCRIPT_DIGITS[c]).join('')+'(');
  text=text.replace(/\blog(\d+)\s*\(/gi,(_,base)=>'log'+[...base].map(c=>SUBSCRIPT_DIGITS[c]).join('')+'(');
  text=text.replace(/\broot\(([^();]+);\s*(\d+)\)/gi,(_,radicand,degree)=>[...degree].map(c=>SUPERSCRIPT_DIGITS[c]).join('')+'√('+radicand+')');
  text=text.replace(/\bsqrt\(([^()]*)\)/gi,'√($1)');
  text=text.replace(/\^\((-?\d+)\)/g,(_,power)=>[...power].map(c=>SUPERSCRIPT_DIGITS[c]).join(''));
  text=text.replace(/\^(-?\d+)(?![\w.])/g,(_,power)=>[...power].map(c=>SUPERSCRIPT_DIGITS[c]).join(''));
  text=text.replace(/\bpi\b/gi,'π');
  return text.replace(/\s*\*\s*/g,' · ');
}
