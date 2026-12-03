/* IZIMAT 3.0 PRO — IndexedDB project persistence through Dexie. */
import Dexie from 'dexie';
export const db=new Dexie('izimat-pro');
db.version(1).stores({
  projects:'++id,name,type,updatedAt,createdAt',
  history:'++id,projectId,createdAt,kind'
});
export async function listProjects(){return db.projects.orderBy('updatedAt').reverse().toArray();}
export async function saveProject(project){
  if(!project||typeof project!=='object')throw new TypeError('Project must be an object');
  const now=new Date().toISOString(),record={...project,name:String(project.name||'Без названия').slice(0,100),updatedAt:now,createdAt:project.createdAt||now,schemaVersion:1};
  if(record.id){await db.projects.put(record);return record.id;}
  return db.projects.add(record);
}
export const loadProject=id=>db.projects.get(Number(id));
export async function duplicateProject(id){
  const source=await loadProject(id);if(!source)throw new Error('Проект не найден');
  const copy={...source,id:undefined,name:source.name+' — копия',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  return saveProject(copy);
}
export const deleteProject=id=>db.projects.delete(Number(id));
export async function addProjectHistory(projectId,kind,payload){
  return db.history.add({projectId:Number(projectId),kind,payload,createdAt:new Date().toISOString()});
}
export const getProjectHistory=projectId=>db.history.where('projectId').equals(Number(projectId)).sortBy('createdAt');
export async function exportProject(id){
  const project=await loadProject(id);if(!project)throw new Error('Проект не найден');
  return JSON.stringify({format:'izimat-project',schemaVersion:1,project},null,2);
}
export async function importProject(source){
  const parsed=typeof source==='string'?JSON.parse(source):source;
  if(parsed?.format!=='izimat-project'||!parsed.project||parsed.schemaVersion!==1)throw new Error('Файл проекта имеет неподдерживаемый формат');
  const copy={...parsed.project,id:undefined};return saveProject(copy);
}
