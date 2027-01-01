// Only an explicit user utterance enters this parser. Generated replies never do.
const wake=/^(?:hey|hay|hi|hello|हे|हाय|हेलो|है)[,،!\s-]+(?:nova|nover|n(o|u)va|नोवा|नुवा|नोवह|नोभा)(?:$|[\s,.!?।-]+)/iu
export const awakened=text=>wake.test(text.trim())
export const stripWake=text=>text.trim().replace(/^["“]/,'').replace(wake,'').replace(/^(?:nova|नोवा)[,\s]+/i,'').replace(/[.?!।"”]+$/,'').trim()
export const isHindi=text=>/[\u0900-\u097f]/.test(text)||/\b(karo|kholo|kaam|mujhe|baje|aaj|kal|batao|dikhao|yaad|kaise|kya|hai|mera|meri|samay|dhanyavad|namaste|chalao|likho|banao|rakho|suno|karna|badhao|ghatao)\b/i.test(text)
export const yes=q=>/^(yes|yes please|confirm|save|save it|okay|ok|do it|haan|han|ha|हाँ|हां|जी हाँ|कर दो|करो|जी|ठीक है|सेव करो|kar do)$/i.test(stripWake(q))
export const no=q=>/^(no|cancel|never mind|no thanks|nahi|nahin|रद्द करो|नहीं|कैंसल|छोड़ो|मत करो)$/i.test(stripWake(q))
const slots=[
 ['calculator','calculator|कैलकुलेटर|कैलक्युलेटर|कैलकुलेटर ऐप'],['notepad','notepad|note pad|नोटपैड|नोट पैड'],['paint','paint|पेंट'],
 ['explorer','(?:file )?explorer|फाइल एक्सप्लोरर|फ़ाइल एक्सप्लोरर'],['browser','browser|ब्राउज़र|ब्राउजर'],['chrome','(?:google )?chrome|क्रोम|गूगल क्रोम'],
 ['documents','(?:my )?documents|डॉक्यूमेंट्स|डॉक्यूमेंट'],['downloads','downloads?|डाउनलोड्स|डाउनलोड'],['desktop','desktop|डेस्कटॉप'],['pictures','pictures|photos|फोटो'],
 ['home','home|overview|होम'],['calendar','calendar|कैलेंडर'],['tasks','(?:my )?tasks|टास्क'],['notes','notes|नोट्स'],['settings','settings|सेटिंग्स'],['chat','chat|चैट'],['updates','updates|अपडेट्स']
]
export function pcIntent(raw){
 const q=stripWake(raw).toLowerCase().replace(/^please /,'').replace(/\s+/g,' ')
 for(const [id,pattern] of slots){
  if(new RegExp('^(?:(?:open|show|start|launch|kholo|चलाओ|खोलो) (?:the )?(?:'+pattern+')(?: folder)?|(?:'+pattern+')(?: folder| फोल्डर| फ़ोल्डर)?(?: ko| को)? (?:open karo|open kar do|kholo|khol do|chalao|खोलो|खोल दो|चलाओ|ओपन करो|ओपन कर दो))$','iu').test(q))
   return {type:['home','calendar','tasks','notes','settings','chat','updates'].includes(id)?'view':'pc',id}
 }
 if(/^(?:volume up|(?:turn |increase |raise )(?:the )?volume(?: up)?|(?:volume|आवाज|आवाज़|वॉल्यूम|वॉल्युम|awaaz) (?:badhao|बढ़ाओ|बढाओ|तेज करो|तेज़ करो|up))$/.test(q))return {type:'pc',id:'louder'}
 if(/^(?:volume down|(?:turn |decrease |lower )(?:the )?volume(?: down)?|(?:volume|आवाज|आवाज़|वॉल्यूम|वॉल्युम|awaaz) (?:ghatao|kam karo|कम करो|घटाओ|down))$/.test(q))return {type:'pc',id:'quieter'}
 if(/^(?:toggle mute|mute|unmute|म्यूट करो|म्यूट|unmute volume|mute volume)$/.test(q))return {type:'pc',id:'mute'}
 const folder=q.match(/^(?:(?:create|make) (?:a )?(?:new )?folder (?:called |named )?|(?:folder|फोल्डर|फ़ोल्डर) (?:banao|बनाओ) )(.+)$/i)||q.match(/^(.+?) (?:naam ka |नाम का )?(?:folder|फोल्डर|फ़ोल्डर) (?:banao|बनाओ)$/)
 if(folder)return {type:'pc',id:'folder',value:stripWake(raw).slice(q.indexOf(folder[1]),q.indexOf(folder[1])+folder[1].length)}
 const file=q.match(/^(?:find|search for|search|ढूंढो|ढूँढो|खोजो) (?:a )?(?:file|फाइल|फ़ाइल) (?:named )?(.+)$/i)||q.match(/^(.+?) (?:file|फाइल|फ़ाइल) (?:dhundo|ढूंढो|ढूँढो|खोजो)$/i)
 if(file)return {type:'pc',id:'find',value:file[1]}
}
const nums='एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह'.split(' ')
const roman='ek do teen char paanch chhe saat aath nau das gyarah barah'.split(' ')
const english='one two three four five six seven eight nine ten eleven twelve'.split(' ')
const hour=n=>Number(n)||Math.max(...[nums,roman,english].map(list=>list.indexOf(n.toLowerCase().replace(/^(?:पाँच|पाँज|पाछ|पाज|पाच|पच|पांज)$/,'पांच').replace('छः','छह').replace('छे','छह').replace('panch','paanch').replace('chaar','char'))+1))
function timing(text){
 let q=text.replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406)).replace(/आज/g,'today').replace(/परसों/g,'day after tomorrow').replace(/कल/g,'tomorrow')
 q=q.replace(/(सुबह|शाम|साम|रात|दोपहर|subah|shaam|sham|raat|dopahar|evening|morning)?\s*(?:को |के |ko )?(साढ़े |saadhe )?([\p{L}\p{M}\d]+)(?::(\d\d))?\s*(?:बजे|भजे|बजकर|baje|bajey)/giu,(orig,period,half,n,m)=>{
  const h=hour(n)
  if(!h||h>23)return orig
  const ampm=h>12?'':!period?'':/सुबह|subah|morning/i.test(period)?' am':' pm'
  return ' at '+h+':'+(m||(half?'30':'00'))+ampm+' '
 })
 return q.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+([ap])\.?\s?m\.?/gi,(_,n,a)=>hour(n)+' '+a+'m')
 .replace(/(\d)\s*([ap])\.\s*m\.?/gi,'$1 $2m').replace(/(\d+)\s*(?:मिनट|min(?:ute)?s?)\s*(?:बाद|baad)/gi,'in $1 minutes').replace(/\s+/g,' ').trim()
}
export function interpret(raw){
 let q=stripWake(raw).replace(/[,،]+/g,' ').replace(/\s+/g,' ').trim()
 const translated=q.match(/^(today|tomorrow) (morning|evening|afternoon) (?:at )?(\d{1,2})(?: o['’]clock)? (?:you have to |remind me to )?(.+)$/i)
 if(translated)return {query:'remind me to '+translated[4]+' '+translated[1]+' at '+translated[3]+(/morning/i.test(translated[2])?' am':' pm')}
 const pc=pcIntent(q)
 if(pc)return pc
 if(/^(stop listening|go to sleep|microphone off|सुनना बंद करो|सो जाओ|sunna band karo|so jao)$/i.test(q))return {type:'off'}
 if(/^(stop timer|cancel timer|टाइमर बंद करो|timer band karo)$/i.test(q))return {type:'timer',minutes:0}
 if(/(?:timer|टाइमर|focus session|पोमोडोरो)/i.test(q)&&!/^(what|how|why)/i.test(q)){
  const m=q.match(/([\p{L}\p{M}\d]+)\s*(?:min(?:ute)?s?|मिनट)/iu)
  if(m&&hour(m[1]))return {type:'timer',minutes:Math.min(180,hour(m[1]))}
 }
 if(/^(नमस्ते|हेलो|हाय|नमस्कार|kaise ho|कैसी हो|कैसे हो|hello|hi|hey|namaste)$/i.test(q))return {type:'greet'}
 if(/(?:कितने बजे|समय क्या|टाइम क्या|time kya|kitne baje|aaj ki tarikh|आज की तारीख)/i.test(q))return {type:'clock'}
 const note=q.match(/^(?:नोट|note) (?:बनाओ|लिखो|करो|कर लो|सेव करो|likho|banao|kar lo|karo|save karo) (.+)$/i)
 if(note)return {query:'note '+note[1]}
 const memory=q.match(/^(?:याद रखो|याद रखना|yaad rakho|yaad rakhna)(?: कि| ki)? (.+)$/i)
 if(memory)return {query:'remember that '+memory[1]}
 if(/(?:क्या याद है|kya yaad hai|मेरे बारे में क्या)/i.test(q))return {query:'what do you remember'}
 if(/(?:याद दिला|याद कराना|yaad dila|reminder (?:lagao|set karo)|रिमाइंडर|रिमाइंड|टास्क बनाओ|task banao)/i.test(q)){
  const action=q.replace(/ (?:कोग|कोप|कोख) (?:फों|फोन) /g,' को फोन ').replace(/(?:मुझे|मुझको|mujhe|मेरे लिए|please|की याद दिलाना|याद दिला(?:ना|ओ| दो| देना)?|याद कराना|(?:ki )?yaad dila(?:na|o| do| dena)?|(?:रिमाइंडर|रिमाइंड|reminder)(?: सेट करो| लगाओ| lagao| set karo| करो)?|टास्क बनाओ|task banao)/gi,' ')
  return {query:'remind me to '+timing(action).replace(/^(?:कि |ki )/i,'').replace(/ (?:की|का|के|ka|ki)$/i,'')}
 }
 if(/(?:आज|कल|aaj|kal|mera|मेरा|मेरे|क्या|kya|अगला|मुझे|कौन|दिन|बताओ|दिखाओ|batao|dikhao)/i.test(q)){
  const day=/कल|kal/i.test(q)?'tomorrow':'today'
  if(/summary|update|सारांश|अपडेट|रिपोर्ट/i.test(q))return {query:'daily summary '+day}
  if(/plan|प्लान|योजना|शेड्यूल/i.test(q))return {query:'plan my day '+day}
  if(/अगला|next|ab kya/i.test(q))return {query:'what should I do next'}
  if(/काम|kaam|task|टास्क|मीटिंग|meeting/i.test(q))return {query:'show my tasks '+day}
  if(/notes|नोट्स/i.test(q))return {query:'show notes'}
 }
 const done=q.match(/^(.+?) (?:पूरा हो गया|हो गया|complete karo|पूरा करो|ho gaya|कम्प्लीट करो)$/i)
 if(done)return {query:'complete '+done[1]}
 const move=q.match(/^(?:इसे|इसी को|ise|isko) (.+?) (?:कर दो|kar do|पर रखो)$/i)
 if(move)return {query:'move it to '+timing(move[1])}
 return {query:/remind|task|tomorrow|meeting|schedule|at \d/i.test(q)?timing(q):q}
}
