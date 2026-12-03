/* IZIMAT 3.0 PRO — versioned IndexedDB project and settings storage. */
import Dexie from 'dexie';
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
  project.schemaVersion=project.schemaVersion||1;
}));

export async function listProjects(){return db.projects.orderBy('updatedAt').reverse().toArray();}
export async function saveProject(project){
  if(!project||typeof project!=='object')throw new TypeError('Project must be an object');
  const now=new Date().toISOString(),record={...project,name:String(project.name||'Без названия').slice(0,100),updatedAt:now,createdAt:project.createdAt||now,schemaVersion:2};
  if(record.id){await db.projects.put(record);return record.id;}
  return db.projects.add(record);
}
export const loadProject=id=>db.projects.get(Number(id));
export async function renameProject(id,name){
  const next=String(name||'').trim();if(!next)throw new TypeError('Название проекта не может быть пустым');
  await db.projects.update(Number(id),{name:next.slice(0,100),updatedAt:new Date().toISOString()});
}
export async function duplicateProject(id){
  const source=await loadProject(id);if(!source)throw new Error('Проект не найден');
  const copy={...source,id:undefined,name:source.name+' — копия',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  return saveProject(copy);
}
export async function deleteProject(id){
  return db.transaction('rw',db.projects,db.history,async()=>{
    await db.projects.delete(Number(id));
    await db.history.where('projectId').equals(Number(id)).delete();
  });
}
export async function addProjectHistory(projectId,kind,payload){
  return db.history.add({projectId:Number(projectId),kind,payload,createdAt:new Date().toISOString()});
}
export const getProjectHistory=projectId=>db.history.where('projectId').equals(Number(projectId)).sortBy('createdAt');
export async function saveSetting(key,value){return db.settings.put({key:String(key),value,updatedAt:new Date().toISOString()});}
export async function getSetting(key,fallback=null){const entry=await db.settings.get(String(key));return entry?entry.value:fallback;}
export async function exportProject(id){
  const project=await loadProject(id);if(!project)throw new Error('Проект не найден');
  return JSON.stringify({format:'izimat-project',schemaVersion:2,project},null,2);
}
export async function importProject(source){
  const parsed=typeof source==='string'?JSON.parse(source):source;
  if(parsed?.format!=='izimat-project'||!parsed.project||![1,2].includes(parsed.schemaVersion))throw new Error('Файл проекта имеет неподдерживаемый формат');
  const copy={...parsed.project,id:undefined,schemaVersion:2};return saveProject(copy);
}
