// Run ON THE OWNER'S COMPUTER, not in CI. Never prints or commits signing secrets.
import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {randomBytes} from 'node:crypto'
const repo='atchyuth9668/CYIENT-CONNECT'
const dir=join(homedir(),'.cyient-connect','release')
const key=join(dir,'cyient-release.jks'),passwordFile=join(dir,'password.txt')
function run(cmd,args,opts={}){
 const r=spawnSync(cmd,args,{encoding:'utf8',stdio:['pipe','pipe','inherit'],...opts})
 if(r.error||r.status!==0)throw Error(cmd+' could not complete. Check your installation and authentication.')
 return r.stdout.trim()
}
try{
 run('gh',['auth','status'])
 const listed=run('gh',['secret','list','--repo',repo,'--json','name'])
 const names=JSON.parse(listed).map(x=>x.name)
 if(names.includes('CYIENT_ANDROID_KEYSTORE_B64')||names.includes('CYIENT_ANDROID_KEYSTORE_PASSWORD')){
  if(!names.includes('CYIENT_ANDROID_KEYSTORE_B64')||!names.includes('CYIENT_ANDROID_KEYSTORE_PASSWORD'))throw Error('Incomplete signing configuration. Do not overwrite a key. Ask the repository owner to finish setup.')
  console.log('Permanent signing secrets already exist. No changes made.');process.exit(0)
 }
 mkdirSync(dir,{recursive:true,mode:0o700})
 if(existsSync(key)!==existsSync(passwordFile))throw Error('Signing backup incomplete; do not replace an existing key.')
 if(!existsSync(key)){
  const password=randomBytes(32).toString('base64url')
  const win=process.platform==='win32',jbr=join(process.env.ProgramFiles||'C:\\Program Files','Android','Android Studio','jbr','bin','keytool.exe')
  const keytool=process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin',win?'keytool.exe':'keytool'):win&&existsSync(jbr)?jbr:'keytool'
  run(keytool,['-genkeypair','-storetype','JKS','-keystore',key,'-storepass:env','CYIENT_SIGNING_PASSWORD','-keypass:env','CYIENT_SIGNING_PASSWORD','-alias','androiddebugkey','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=CYIENT Connect Android Release','-noprompt'],{env:{...process.env,CYIENT_SIGNING_PASSWORD:password}})
  writeFileSync(passwordFile,password,{mode:0o600})
 }
 const password=readFileSync(passwordFile,'utf8').trim()
 // Pipe both values through stdin so they never appear in command arguments or logs.
 run('gh',['secret','set','CYIENT_ANDROID_KEYSTORE_B64','--repo',repo],{input:readFileSync(key).toString('base64')})
 run('gh',['secret','set','CYIENT_ANDROID_KEYSTORE_PASSWORD','--repo',repo],{input:password})
 console.log('Permanent signing configured. Keep a secure offline backup of '+dir+' (both files). Do not share or commit them.')
 console.log('Run the Android personal pilot workflow on the android-pilot branch to produce the signed release.')
}catch(e){console.error(e.message);process.exit(1)}
