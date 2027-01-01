// Build from the repository root with Node 24, curl, unzip, zip and NSIS 3.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import pngToIco from 'png-to-ico'
import { NtExecutable, NtExecutableResource, Resource, Data } from 'resedit'

const version='45.8.3'
const hash='ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600'
const archive='electron-v'+version+'-win32-x64.zip'
const run=(bin,args,opts={})=>execFileSync(bin,args,{stdio:'inherit',...opts})
mkdirSync('build',{recursive:true})
const file='build/'+archive
if (!existsSync(file)) run('curl',['-fL','--retry','3','-o',file,'https://github.com/electron/electron/releases/download/v'+version+'/'+archive])
if (createHash('sha256').update(readFileSync(file)).digest('hex')!==hash) throw Error('Electron checksum mismatch')
run(process.execPath,['desktop/prepare.mjs','--installer'])
const out='build/Nova'
rmSync(out,{recursive:true,force:true})
run('unzip',['-q',file,'-d',out])
rmSync(out+'/resources/default_app.asar')
const app=out+'/resources/app'
for (const name of ['package.json','dist','desktop/main.mjs','desktop/preload.cjs','desktop/store.mjs','desktop/voice.mjs','desktop/engines.mjs','desktop/listener.cjs','desktop/speaker.cjs','desktop/wake.txt','desktop/runtime','desktop/NOTICES.md','desktop/hi.args','desktop/hi-long.args']) {
  cpSync(name,join(app,name),{recursive:true,filter:path=>!path.endsWith('-linux')})
}
const ico=await pngToIco('dist/assets/icon512.png')
writeFileSync('build/Nova.ico',ico)
const exe=NtExecutable.from(readFileSync(out+'/electron.exe'),{ignoreCert:true})
const res=NtExecutableResource.from(exe)
const icons=Data.IconFile.from(ico).icons.map(i=>i.data)
for (const group of Resource.IconGroupEntry.fromEntries(res.entries))
  Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,icons)
for (const vi of Resource.VersionInfo.fromEntries(res.entries)) {
  vi.setFileVersion(2,0,0,0,1033)
  vi.setProductVersion(2,0,0,0,1033)
  vi.setStringValues({lang:1033,codepage:1200},{FileDescription:'Nova Desktop',ProductName:'Nova',InternalName:'Nova',
    OriginalFilename:'Nova.exe',CompanyName:'xiondevelopment',LegalCopyright:'Nova • See bundled licenses'})
  vi.outputToResourceEntries(res.entries)
}
res.outputResource(exe)
writeFileSync(out+'/Nova.exe',Buffer.from(exe.generate()))
rmSync(out+'/electron.exe')
// Only remove known application files during uninstall. Preserve user-added files.
const entries=readdirSync(out,{recursive:true,withFileTypes:true})
const uninstall=entries.sort((a,b)=>b.parentPath.length-a.parentPath.length).map(f=>{
  const path=join(f.parentPath,f.name).slice(out.length).replaceAll('/','\\')
  return (f.isDirectory()?'RMDir':'Delete')+' "$INSTDIR'+path+'"'
})
writeFileSync('build/remove.nsh',uninstall.join('\n')+'\n')
run('makensis',['-V3','desktop/setup.nsi'])
rmSync('build/Nova-Portable-x64.zip',{force:true})
run('zip',['-qr','Nova-Portable-x64.zip','Nova'],{cwd:'build'})
