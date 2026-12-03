/* IZIMAT 3.0 PRO — versioned IndexedDB project and settings storage. */
import Dexie from 'dexie';
import { ConstructionWorkspace } from './construction-workspace.js';
import { createSolid } from './stereometry-engine.js';

export const PROJECT_SCHEMA_VERSION=2;
const MAX_PROJECT_JSON_BYTES=5*1024*1024;
export const db=new Dexie('izimat-pro');

db.version(1).stores({
  projects:'++id,name,type,updatedAt,createdAt',
  history:'++id,projectId,createdAt,kind'
});
db.version(2).stores({
  projects:'++id,name,type,updatedAt,createdAt,schemaVersion',
  history:'++id,projectId,createdAt,kind',
  settings:'key'
}).upgrade(tx=>tx.table('projects').toCollection().modify(project=>{
  const now=new Date().toISOString();
  project.name=typeof project.name==='string'&&project.name.trim()?project.name.trim().slice(0,100):'Без названия';
  project.createdAt=typeof project.createdAt==='string'&&!Number.isNaN(Date.parse(project.createdAt))?project.createdAt:now;
  project.updatedAt=typeof project.updatedAt==='string'&&!Number.isNaN(Date.parse(project.updatedAt))?project.updatedAt:project.createdAt;
  project.schemaVersion=PROJECT_SCHEMA_VERSION;
}));

const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const finiteTree=(value,path='project')=>{
  if(typeof value==='number'){if(!Number.isFinite(value))throw new Error('Некорректное числовое значение: '+path);return;}
  if(Array.isArray(value)){value.forEach((v,i)=>finiteTree(v,path+'['+i+']'));return;}
  if(isRecord(value)){Object.entries(value).forEach(([k,v])=>finiteTree(v,path+'.'+k));return;}
  if(value===undefined||typeof value==='function'||typeof value==='symbol'||typeof value==='bigint')throw new Error('Неподдерживаемые данные: '+path);
};
function validateWorkspace(state){
  if(state==null)return;
  if(!isRecord(state)||state.schemaVersion!==1||!Array.isArray(state.objects)||!Number.isInteger(state.nextId)||state.nextId<1)
    throw new Error('Файл содержит неподдерживаемые данные построений.');
  const ids=new Map();
  for(const item of state.objects){
    if(!isRecord(item)||!Number.isInteger(item.id)||item.id<1||ids.has(item.id))throw new Error('В построениях обнаружен некорректный или повторяющийся ID.');
    if(item.parents!==undefined&&(!Array.isArray(item.parents)||item.parents.some(id=>!Number.isInteger(id))) )throw new Error('Повреждён список зависимостей построений.');
    ids.set(item.id,item);
  }
  const marks=new Map();
  const visit=item=>{
    const mark=marks.get(item.id)||0;
    if(mark===1)throw new Error('В файле обнаружен цикл зависимостей построений.');
    if(mark===2)return;
    marks.set(item.id,1);
    for(const id of item.parents||[]){const parent=ids.get(id);if(!parent)throw new Error('В файле отсутствует зависимый геометрический объект.');visit(parent);}
    marks.set(item.id,2);
  };
  state.objects.forEach(visit);
  const max=state.objects.reduce((m,o)=>Math.max(m,o.id),0);
  if(state.nextId<=max)throw new Error('Повреждён счётчик nextId идентификаторов построений.');
  new ConstructionWorkspace().restore(state);
}
function normalizeProject(project,sourceVersion=PROJECT_SCHEMA_VERSION){
  if(!isRecord(project))throw new Error('В JSON отсутствует объект проекта.');
  if(typeof project.name!=='string'||!project.name.trim()||project.name.length>100||
     project.type!=='stereometry'||!isRecord(project.solid)||typeof project.solid.type!=='string'||
     !project.solid.type||!isRecord(project.solid.parameters))
    throw new Error('Структура стереометрического проекта неполная или повреждена.');
  finiteTree(project.solid.parameters,'solid.parameters');
  try{createSolid(project.solid.type,project.solid.parameters);}
  catch(error){throw new Error('Параметры геометрической модели некорректны: '+error.message);}
  if(project.plane!==null&&project.plane!==undefined&&
     (!isRecord(project.plane)||!['A','B','C','D'].every(k=>Number.isFinite(project.plane[k]))))
    throw new Error('В проекте некорректно задана секущая плоскость.');
  validateWorkspace(project.workspace);
  if(project.camera!==undefined&&project.camera!==null)finiteTree(project.camera,'camera');
  if(project.display!==undefined)finiteTree(project.display,'display');
  if(![1,PROJECT_SCHEMA_VERSION].includes(sourceVersion))throw new Error('Версия данных проекта не поддерживается.');
  const now=new Date().toISOString();
  const createdAt=typeof project.createdAt==='string'&&!Number.isNaN(Date.parse(project.createdAt))?project.createdAt:now;
  const updatedAt=typeof project.updatedAt==='string'&&!Number.isNaN(Date.parse(project.updatedAt))?project.updatedAt:createdAt;
  return {...project,id:undefined,name:project.name.trim(),createdAt,updatedAt,schemaVersion:PROJECT_SCHEMA_VERSION,...(sourceVersion===1?{migratedFrom:1}:{})};
}
export function normalizeImportedProject(source){
  const raw=typeof source==='string'?source:JSON.stringify(source);
  if(new TextEncoder().encode(raw).length>MAX_PROJECT_JSON_BYTES)throw new Error('Файл проекта превышает допустимый размер 5 МБ.');
  const parsed=typeof source==='string'?JSON.parse(source):source;
  if(!isRecord(parsed)||parsed.format!=='izimat-project'||![1,PROJECT_SCHEMA_VERSION].includes(parsed.schemaVersion))
    throw new Error('Формат или версия файла проекта не поддерживается.');
  return normalizeProject(parsed.project,parsed.schemaVersion);
}
export async function listProjects(){return db.projects.orderBy('updatedAt').reverse().toArray();}
export async function saveProject(project){
  if(!isRecord(project))throw new TypeError('Данные проекта должны быть объектом.');
  const sourceVersion=Number.isInteger(project.schemaVersion)?project.schemaVersion:PROJECT_SCHEMA_VERSION;
  const normalized=normalizeProject(project,sourceVersion);
  const now=new Date().toISOString();
  const record={...normalized,updatedAt:now};
  if(project.id!==undefined&&project.id!==null){
    const id=Number(project.id);
    if(!Number.isInteger(id)||id<1||!(await db.projects.get(id)))throw new Error('Проект для обновления не найден.');
    record.id=id;await db.projects.put(record);return id;
  }
  delete record.id;return db.projects.add(record);
}
export async function loadProject(id){
  const n=Number(id);if(!Number.isInteger(n)||n<1)return undefined;
  const stored=await db.projects.get(n);
  if(!stored)return undefined;
  const sourceVersion=Number.isInteger(stored.schemaVersion)?stored.schemaVersion:1;
  const normalized=normalizeProject(stored,sourceVersion);
  return {...normalized,id:n};
}
export async function renameProject(id,name){
  const n=Number(id),next=String(name||'').trim();
  if(!Number.isInteger(n)||n<1)throw new TypeError('Некорректный ID проекта.');
  if(!next||next.length>100)throw new TypeError('Название должно содержать от 1 до 100 символов.');
  if(!await db.projects.update(n,{name:next,updatedAt:new Date().toISOString()}))throw new Error('Проект не найден.');
  return true;
}
export async function duplicateProject(id){
  const source=await loadProject(id);if(!source)throw new Error('Проект не найден.');
  return saveProject({...source,id:undefined,name:source.name+' — копия',createdAt:new Date().toISOString()});
}
export async function deleteProject(id){
  const n=Number(id);if(!Number.isInteger(n)||n<1)throw new TypeError('Некорректный ID проекта.');
  return db.transaction('rw',db.projects,db.history,async()=>{await db.projects.delete(n);await db.history.where('projectId').equals(n).delete();});
}
export async function addProjectHistory(projectId,kind,payload){return db.history.add({projectId:Number(projectId),kind:String(kind),payload,createdAt:new Date().toISOString()});}
export const getProjectHistory=projectId=>db.history.where('projectId').equals(Number(projectId)).sortBy('createdAt');
export async function saveSetting(key,value){return db.settings.put({key:String(key),value,updatedAt:new Date().toISOString()});}
export async function getSetting(key,fallback=null){const entry=await db.settings.get(String(key));return entry?entry.value:fallback;}
export async function exportProject(id){
  const project=await loadProject(id);if(!project)throw new Error('Проект не найден.');
  const {id:databaseId,...portableProject}=project;
  return JSON.stringify({format:'izimat-project',schemaVersion:PROJECT_SCHEMA_VERSION,exportedAt:new Date().toISOString(),project:portableProject},null,2);
}
export async function importProject(source){const project=normalizeImportedProject(source);return saveProject(project);}
export function projectStorageError(error){
  const message=String(error?.message||error||'');
  if(/version|VersionError|upgrade/i.test(message))return 'База проектов создана в другой версии приложения. Обновите страницу или откройте её в совместимой версии.';
  if(/quota|QuotaExceeded/i.test(message))return 'Недостаточно места в хранилище браузера для сохранения проекта.';
  if(/SecurityError|InvalidStateError|indexeddb|database|transaction/i.test(message))return 'Локальная база проектов недоступна. Проверьте настройки хранения сайта и повторите попытку.';
  return message||'Не удалось выполнить операцию с проектом.';
}
