// Fetch the pinned CPU engines and voices for a Windows build or smoke test.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdirSync,copyFileSync,readFileSync,existsSync,cpSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
const cache='build/voice-cache', dest='desktop/runtime'
mkdirSync(cache,{recursive:true})
mkdirSync(dest,{recursive:true})
function asset(file,url,hash) {
  const path=join(cache,file)
  if (!existsSync(path)) execFileSync('curl',['-fsSL','--retry','3',url,'-o',path],{stdio:'inherit'})
  if (createHash('sha256').update(readFileSync(path)).digest('hex')!==hash) throw Error('Checksum mismatch for '+file)
  return path
}
function unpack(archive,folder) {
  mkdirSync(folder,{recursive:true})
  if(archive.endsWith('.zip') && process.platform!=='win32') execFileSync('unzip',['-oq',archive,'-d',folder])
  else execFileSync('tar',['-xf',archive,'-C',folder])
}
const gh='https://github.com/'
const wh=asset('wh.zip',gh+'ggml-org/whisper.cpp/releases/download/v1.8.2/whisper-bin-x64.zip','b1514ebc099765e39fa37eb780b92a140a94c86bb0b3b3d98226b38825979732')
unpack(wh,cache+'/wh')
cpSync(cache+'/wh/Release',dest+'/asr',{recursive:true,filter:p=>!p.endsWith('.exe')||p.endsWith('whisper-cli.exe')})
copyFileSync(asset('whisper.bin','https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin','ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb'),dest+'/asr/whisper.bin')
const ll='llama-b6500-bin-win-cpu-x64.zip'
unpack(asset(ll,gh+'ggml-org/llama.cpp/releases/download/b6500/'+ll,'73e00267e852e666a6fce2c3fb7a2603dd1934a37259f3f45c2c1b6983fa605a'),cache+'/ll')
cpSync(cache+'/ll',dest+'/chat',{recursive:true,filter:p=>!p.endsWith('.exe')||p.endsWith('llama-cli.exe')})
for (const [voice,hash] of [['hi_IN-priyamvada','2997c7bbc211e524af83dfdffe7712942f10bd76c079a526af2e09d1f36a92f2'],['en_US-ljspeech','24dc3bd77dd48c291e52c297878d3437c9492f245d823d7f6a06c4bbb67f4b6b']]) {
  const name='vits-piper-'+voice+'-medium-int8.tar.bz2'
  unpack(asset(name,gh+'k2-fsa/sherpa-onnx/releases/download/tts-models/'+name,hash),dest)
}
const native='sherpa-onnx-win-x64-1.13.8.tgz'
unpack(asset(native,'https://registry.npmjs.org/sherpa-onnx-win-x64/-/'+native,'fe522f02a5c113c2567a43982107ef41ae517f9a431931e90731e7e4d4341073'),cache+'/native')
cpSync(cache+'/native/package',dest+'/node_modules/sherpa-onnx-win-x64',{recursive:true})
cpSync('node_modules/sherpa-onnx-node',dest+'/node_modules/sherpa-onnx-node',{recursive:true})
for(const ref of ['ggml-org/llama.cpp/b6500/LICENSE','openai/whisper/main/LICENSE','ggml-org/whisper.cpp/v1.8.2/LICENSE','k2-fsa/sherpa-onnx/v1.13.8/LICENSE','microsoft/onnxruntime/main/LICENSE','espeak-ng/espeak-ng/master/COPYING']){
  const file=ref.split('/')[1]+'.txt'
  if(!existsSync(cache+'/'+file))execFileSync('curl',['-fsSL','--retry','3','https://raw.githubusercontent.com/'+ref,'-o',cache+'/'+file])
  copyFileSync(cache+'/'+file,dest+'/'+file)
}
if(process.argv.includes('--installer'))asset('vc_redist.x64.exe','https://aka.ms/vs/17/release/vc_redist.x64.exe','cc0ff0eb1dc3f5188ae6300faef32bf5beeba4bdd6e8e445a9184072096b713b')
const kws='sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01'
unpack(asset('kws.tar.bz2',gh+'k2-fsa/sherpa-onnx/releases/download/kws-models/'+kws+'.tar.bz2','f170013b4716e41b62b9bfd809687c207cef798ef9bc6534d524e17af9b6561a'),cache)
mkdirSync(dest+'/wake',{recursive:true})
for(const f of readdirSync(cache+'/'+kws))if(f.endsWith('.int8.onnx')||['tokens.txt','README.md'].includes(f))copyFileSync(cache+'/'+kws+'/'+f,dest+'/wake/'+f)
