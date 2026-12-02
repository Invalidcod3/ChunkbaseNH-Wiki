// Install only into ignored .demo/. Official portable PHP and MediaWiki must be downloaded first.
import {mkdir,cp,readFile,writeFile,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {prepareWikiRuntime} from './prepare-wiki-runtime.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
await prepareWikiRuntime(path.join(root,'runtime'));
const demo=path.join(root,'.demo'),wiki=path.join(demo,'mediawiki-1.43.9'),php=path.join(demo,'php','php.exe');
async function exists(file){try{await access(file);return true;}catch{return false;}}
if(!await exists(php)||!await exists(path.join(wiki,'maintenance/run.php')))throw Error('Run tools/download-demo.ps1 first.');
function maintenance(args,input){
  const result=spawnSync(php,['maintenance/run.php',...args],{cwd:wiki,encoding:'utf8',input});
  if(result.status!==0)throw Error(result.stdout+'\n'+result.stderr);
  console.log(result.stdout.trim());
}
await mkdir(path.join(demo,'data'),{recursive:true});
if(!await exists(path.join(wiki,'LocalSettings.php'))){
  const password=randomBytes(24).toString('base64url');
  await writeFile(path.join(demo,'admin-password.txt'),password+'\n');
  maintenance(['install','--dbtype=sqlite','--dbpath='+path.join(demo,'data'),'--dbname=chunkbasenh',
    '--server=http://127.0.0.1:8088','--scriptpath=','--lang=zh-hans','--skins=Vector','--pass='+password,'ChunkbaseNH Demo','DemoAdmin']);
}
await cp(path.join(root,'mediawiki/ChunkbaseNH'),path.join(wiki,'extensions/ChunkbaseNH'),{recursive:true});
const settings=path.join(wiki,'LocalSettings.php');let content=await readFile(settings,'utf8');
if(!content.includes('// ChunkbaseNH local demo')){
  content+=`\n// ChunkbaseNH local demo\n$wgDefaultSkin = 'vector-2022';\n$wgChunkbaseNHEmbedUrl = 'http://127.0.0.1:4174/embed.html';\nwfLoadExtension( 'ChunkbaseNH' );\n$wgGroupPermissions['*']['edit'] = false;\n$wgGroupPermissions['*']['createaccount'] = false;\n$wgJobRunRate = 0;\n$wgEnableUploads = false;\n`;
  await writeFile(settings,content);
}
for(const [title,file] of [['Template:ChunkbaseNH','mediawiki/Template-ChunkbaseNH.wikitext'],['Main Page','mediawiki/demo/Main_Page.wikitext'],['多地图演示','mediawiki/demo/Multi.wikitext'],['参数错误演示','mediawiki/demo/Errors.wikitext'],['自由探索','mediawiki/demo/Explore.wikitext']]){
  maintenance(['edit','--user=DemoAdmin','--summary=Update local ChunkbaseNH demo',title],await readFile(path.join(root,file),'utf8'));
}
maintenance(['rebuildLocalisationCache','--lang=zh-hans','--force']);
maintenance(['runJobs','--maxjobs=100']);
content=await readFile(settings,'utf8');
content=content.replace(/\n\/\/ Demo cache epoch\n\$wgCacheEpoch = '[0-9]+';\n/g,'\n');
content+='\n// Demo cache epoch\n$wgCacheEpoch = '+JSON.stringify(new Date().toISOString().replace(/[^0-9]/g,'').slice(0,14)).replaceAll('"',"'")+';\n';
await writeFile(settings,content);
console.log('Demo prepared. Start with: node tools/start-demo.mjs');
