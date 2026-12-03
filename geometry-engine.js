/* izimat geometry engine: validated Euclidean, coordinate and solid geometry. */
const finite=(v,n)=>{if(!Number.isFinite(v))throw Error(`${n}: значение должно быть конечным числом`);return v;};
const positive=(v,n)=>{finite(v,n);if(v<=0)throw Error(`${n} должно быть больше нуля`);return v;};
const near=(a,b,t=1e-10)=>Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b));
const point=(p,label)=>{if(!p||typeof p!=='object')throw Error(`${label}: требуется точка с координатами x и y`);finite(p.x,`${label}.x`);finite(p.y,`${label}.y`);return p;};
export function triangle({a,b,c}){
  [a,b,c].forEach((v,i)=>positive(v,['a','b','c'][i]));
  if(a+b<=c||a+c<=b||b+c<=a)throw Error('Нарушено неравенство треугольника');
  const p=(a+b+c)/2,area=Math.sqrt(p*(p-a)*(p-b)*(p-c));
  const angle=(opposite,side1,side2)=>Math.acos(Math.max(-1,Math.min(1,(side1*side1+side2*side2-opposite*opposite)/(2*side1*side2))))*180/Math.PI;
  return {perimeter:2*p,semiperimeter:p,area,ha:2*area/a,hb:2*area/b,hc:2*area/c,angles:[angle(a,b,c),angle(b,a,c),angle(c,a,b)],inradius:area/p,circumradius:a*b*c/(4*area)};
}
export function rightTriangle({a,b,c}){
  if(c==null){positive(a,'Катет a');positive(b,'Катет b');c=Math.hypot(a,b);}
  else{
    positive(c,'Гипотенуза');
    if(a==null&&b!=null){positive(b,'Катет b');if(b>=c||near(b,c))throw Error('Катет должен быть меньше гипотенузы');a=Math.sqrt(c*c-b*b);}
    if(b==null&&a!=null){positive(a,'Катет a');if(a>=c||near(a,c))throw Error('Катет должен быть меньше гипотенузы');b=Math.sqrt(c*c-a*a);}
    if(a==null||b==null)throw Error('Недостаточно данных для прямоугольного треугольника');
    positive(a,'Катет a');positive(b,'Катет b');
    if(!near(a*a+b*b,c*c,1e-9))throw Error('Стороны не удовлетворяют теореме Пифагора');
  }
  return {...triangle({a,b,c}),a,b,c,area:a*b/2,perimeter:a+b+c};
}
export function polygon({vertices}){
  if(!Array.isArray(vertices)||vertices.length<3)throw Error('Нужно не менее трёх вершин');
  vertices.forEach((p,i)=>point(p,`Вершина ${i+1}`));
  const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const onSegment=(a,b,p)=>Math.min(a.x,b.x)-1e-10<=p.x&&p.x<=Math.max(a.x,b.x)+1e-10&&Math.min(a.y,b.y)-1e-10<=p.y&&p.y<=Math.max(a.y,b.y)+1e-10;
  const intersects=(a,b,c,d)=>{
    const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
    if(((o1>1e-10&&o2< -1e-10)||(o1< -1e-10&&o2>1e-10))&&((o3>1e-10&&o4< -1e-10)||(o3< -1e-10&&o4>1e-10)))return true;
    return (Math.abs(o1)<=1e-10&&onSegment(a,b,c))||(Math.abs(o2)<=1e-10&&onSegment(a,b,d))||(Math.abs(o3)<=1e-10&&onSegment(c,d,a))||(Math.abs(o4)<=1e-10&&onSegment(c,d,b));
  };
  for(let i=0;i<vertices.length;i++){
    const a=vertices[i],b=vertices[(i+1)%vertices.length];
    if(Math.hypot(b.x-a.x,b.y-a.y)<=1e-12)throw Error('Соседние вершины многоугольника не должны совпадать');
    for(let j=i+1;j<vertices.length;j++){const adjacent=j===i+1||(i===0&&j===vertices.length-1);if(!adjacent&&intersects(a,b,vertices[j],vertices[(j+1)%vertices.length]))throw Error('Многоугольник самопересекается');}
  }
  let twice=0,perimeter=0;
  for(let i=0;i<vertices.length;i++){const p=vertices[i],q=vertices[(i+1)%vertices.length];twice+=p.x*q.y-q.x*p.y;perimeter+=Math.hypot(q.x-p.x,q.y-p.y);}
  if(Math.abs(twice)<=1e-12)throw Error('Площадь многоугольника равна нулю');
  return {area:Math.abs(twice)/2,signedArea:twice/2,perimeter,centroid:centroid(vertices)};
}
function centroid(v){let A=0,x=0,y=0;for(let i=0;i<v.length;i++){const p=v[i],q=v[(i+1)%v.length],k=p.x*q.y-q.x*p.y;A+=k;x+=(p.x+q.x)*k;y+=(p.y+q.y)*k;}if(Math.abs(A)<1e-12)throw Error('Площадь многоугольника равна нулю');return {x:x/(3*A),y:y/(3*A)};}
export function coordinateGeometry({a,b}){point(a,'Точка A');point(b,'Точка B');const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<=1e-14)throw Error('Для построения прямой нужны две различные точки');return {distance:d,midpoint:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},slope:Math.abs(dx)<1e-14?null:dy/dx,line:Math.abs(dx)<1e-14?{type:'vertical',x:a.x}:{type:'slope-intercept',m:dy/dx,k:a.y-dy/dx*a.x}};}
export function vectorGeometry({u,v}){point(u,'Вектор u');point(v,'Вектор v');const dot=u.x*v.x+u.y*v.y,nu=Math.hypot(u.x,u.y),nv=Math.hypot(v.x,v.y);positive(nu,'Длина вектора u');positive(nv,'Длина вектора v');return {dot,normU:nu,normV:nv,angle:Math.acos(Math.max(-1,Math.min(1,dot/(nu*nv))))*180/Math.PI,cross2D:u.x*v.y-u.y*v.x};}
export function circleGeometry({r}){positive(r,'Радиус');return {area:Math.PI*r*r,circumference:2*Math.PI*r,diameter:2*r};}
export function solidGeometry(type,p){const {a,b,c,r,h,l,S,P}=p;switch(type){case'cube':positive(a,'a');return {volume:a**3,surface:6*a*a,spaceDiagonal:a*Math.sqrt(3),faceDiagonal:a*Math.sqrt(2)};case'cuboid':[a,b,c].forEach((v,i)=>positive(v,['a','b','c'][i]));return {volume:a*b*c,surface:2*(a*b+b*c+a*c),diagonal:Math.hypot(a,b,c)};case'cylinder':positive(r,'r');positive(h,'h');return {volume:Math.PI*r*r*h,lateral:2*Math.PI*r*h,surface:2*Math.PI*r*(r+h)};case'cone':positive(r,'r');positive(h,'h');{const g=l==null?Math.hypot(r,h):positive(l,'Образующая');if(!near(g*g,r*r+h*h,1e-8))throw Error('Образующая конуса должна удовлетворять g² = r² + h²');return {slantHeight:g,volume:Math.PI*r*r*h/3,lateral:Math.PI*r*g,surface:Math.PI*r*(r+g)};}case'sphere':positive(r,'r');return {volume:4*Math.PI*r**3/3,surface:4*Math.PI*r*r};case'prism':positive(S,'S основания');positive(h,'h');positive(P,'P основания');return {volume:S*h,lateral:P*h,surface:2*S+P*h};case'pyramid':positive(S,'S основания');positive(h,'h');{const volume=S*h/3;return {volume};}case'regular-pyramid':positive(S,'S основания');positive(P,'P основания');positive(l,'апофема');{const inradius=2*S/P;if(l<inradius&&!near(l,inradius,1e-10))throw Error('Апофема боковой грани должна быть не меньше апофемы основания');const height=Math.sqrt(Math.max(0,l*l-inradius*inradius));return {height,volume:S*height/3,lateral:P*l/2,surface:S+P*l/2};}default:throw Error('Неизвестный тип тела');}}
export function circleLineIntersection({x0,y0,r,A,B,C}){finite(x0,'x₀');finite(y0,'y₀');finite(A,'A');finite(B,'B');finite(C,'C');positive(r,'r');const norm=Math.hypot(A,B);positive(norm,'Нормаль прямой');const d=(A*x0+B*y0+C)/norm;if(Math.abs(d)>r&&!near(Math.abs(d),r))return {count:0,points:[]};const foot={x:x0-A*(A*x0+B*y0+C)/(norm*norm),y:y0-B*(A*x0+B*y0+C)/(norm*norm)};if(near(Math.abs(d),r))return {count:1,points:[foot]};const t=Math.sqrt(r*r-d*d)/norm;return {count:2,points:[{x:foot.x-B*t,y:foot.y+A*t},{x:foot.x+B*t,y:foot.y-A*t}]};}
