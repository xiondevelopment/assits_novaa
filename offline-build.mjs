// Compile the standalone offline edition. No browser data is embedded.
import {readFileSync as bytes,writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
const text=name=>bytes('dist/'+name,'utf8')
const file=process.argv[2];if(!file)throw Error('Provide an output HTML path')
const data=(file,type)=>'data:'+type+';base64,'+bytes('dist/assets/'+file).toString('base64')
let js=['assets/icons.js','model.mjs','brain.mjs','database.mjs','app.mjs'].map(text).join('\n;\n').replace(/^import .*$/gm,'').replace(/^export /gm,'').replace(/^if\('serviceWorker' in navigator\).*$/gm,'')
js=js.replaceAll('assets/nova.svg',data('nova.svg','image/svg+xml')).replaceAll('assets/icon192.png',data('icon192.png','image/png')).replace("nova.daily.v1","nova.standalone.v1").replace('Workspace data</h2>',"Offline workspace</h2><p>Keep this file in a permanent folder and open it in the same browser each time. Use backups to transfer work to or from the online edition.</p>")
new Script(js)
const css=text('styles.css').replaceAll('assets/ridge.webp',data('ridge.webp','image/webp')).replaceAll('assets/Inter_400Regular.ttf',data('Inter_400Regular.ttf','font/ttf')).replaceAll('assets/Inter_700Bold.ttf',data('Inter_700Bold.ttf','font/ttf'))
const engine='<script>'+text('vendor/sql-wasm.js').replace(/<\/script/gi,'<\\/script')+'</script><script type="application/octet-stream" id="nova-sqlite">'+bytes('dist/vendor/sql-wasm.wasm').toString('base64')+'</script>'
const html=text('index.html').replaceAll('assets/nova.svg',data('nova.svg','image/svg+xml')).replace(/^<link rel="(manifest|preload|stylesheet)".*$/gm,'').replace(/^<script .*$/gm,'').replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>engine+'<script type="module">\n'+js.replace(/<\/script/gi,'<\\/script')+'\n</script>\n<!--\n'+text('assets/Inter-OFL.txt')+'\n'+text('assets/lucide-LICENSE.txt')+'\n'+text('vendor/sql.js-LICENSE.txt')+'\n-->\n</body>')
if(/(?:src|href)="assets\/|src="\.\/|url\("?assets/.test(html))throw Error('Unbundled reference')
writeFileSync(file,html)

