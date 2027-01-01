// One process per voice isolates the two eSpeak language frontends.
const {join}=require('node:path')
const base=join(__dirname,'runtime')
const {OfflineTts}=require(process.platform==='win32'?join(base,'node_modules/sherpa-onnx-node'):'sherpa-onnx-node')
const voice=process.argv[2]==='hi'?'hi_IN-priyamvada':'en_US-ljspeech'
const dir=join(base,'vits-piper-'+voice+'-medium-int8')
const tts=new OfflineTts({model:{vits:{model:join(dir,voice+'-medium.onnx'),tokens:join(dir,'tokens.txt'),dataDir:join(dir,'espeak-ng-data')},numThreads:2}})
process.on('message',({text,id})=>{
  try {
    const {sampleRate,samples}=tts.generate({text,sid:0,speed:1,enableExternalBuffer:false})
    process.send({id,sampleRate,samples:Float32Array.from(samples)})
  } catch {process.send({id,error:true})}
})
process.on('disconnect',()=>process.exit())
