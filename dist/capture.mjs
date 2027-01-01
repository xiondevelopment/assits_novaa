class NovaCapture extends AudioWorkletProcessor{
  constructor(){super();this.index=0;this.frame=new Int16Array(512)}
  process(inputs){
    const signal=inputs[0]?.[0]
    if(signal)for(const value of signal){
      this.frame[this.index++]=Math.round(Math.max(-1,Math.min(1,value))*32767)
      if(this.index===512){this.port.postMessage(this.frame);this.index=0}
    }
    return true
  }
}
registerProcessor('nova-capture',NovaCapture)
