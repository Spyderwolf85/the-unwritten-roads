import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const base=new URL('../',import.meta.url);
const html=await readFile(new URL('./index.html',base),'utf8');
const mapping=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
export async function resolve(name,context,next){
  if(Object.hasOwn(mapping,name)){
    const uri=mapping[name];
    return next(uri.startsWith('data:')?uri:new URL(uri,base).href,context);
  }
  return next(name,context);
}
export async function load(url,context,next){
  if(url.startsWith('file:')&&url.endsWith('.js')&&url.startsWith(base.href)){
    return {format:'module',source:await readFile(fileURLToPath(url)),shortCircuit:true};
  }
  return next(url,context);
}
