const {join}=require('node:path')
const root=join(__dirname,'runtime','wake')
const sherpa=require(process.platform==='win32'?join(__dirname,'runtime/node_modules/sherpa-onnx-node'):'sherpa-onnx-node')
const file=k=>join(root,k+'-epoch-12-avg-2-chunk-16-left-64.int8.onnx')
const kws=new sherpa.KeywordSpotter({
  featConfig:{sampleRate:16000,featureDim:80},
  modelConfig:{transducer:{encoder:file('encoder'),decoder:file('decoder'),joiner:file('joiner')},
    tokens:join(root,'tokens.txt'),numThreads:1,provider:'cpu'},
  keywordsFile:join(__dirname,'wake.txt'),keywordsScore:3.7,keywordsThreshold:0.05,numTrailingBlanks:0,maxActivePaths:6
})
process.on('message',({id,pcm})=>{
  const s=kws.createStream()
  s.acceptWaveform({sampleRate:16000,samples:Float32Array.from(pcm,x=>x/32768)})
  s.acceptWaveform({sampleRate:16000,samples:new Float32Array(10000)})
  s.inputFinished()
  while(kws.isReady(s)){
    kws.decode(s)
    const match=kws.getResult(s)
    if(match.keyword){process.send({id,match:true});return}
  }
  process.send({id,match:false})
})
process.on('disconnect',()=>process.exit())
