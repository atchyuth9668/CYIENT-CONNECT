import {readFileSync,existsSync} from 'node:fs'
const mode=process.argv.includes('--production')?'production':'preview'
const localEnv=new URL('./.env.local',import.meta.url)
if(process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT==='1'||(existsSync(localEnv)&&/^EXPO_PUBLIC_CYIENT_ANDROID_PILOT=1$/m.test(readFileSync(localEnv,'utf8')))){console.error('Personal Android pilot cannot be submitted to EAS. Remove the generated .env.local first.');process.exit(1)}
const productionRef='fhjbbcoqyefetqpggnvo'
const must=['EXPO_PUBLIC_SUPABASE_URL','EXPO_PUBLIC_SUPABASE_ANON_KEY','EXPO_PUBLIC_API_URL','EXPO_PUBLIC_EAS_PROJECT_ID']
const missing=must.filter(k=>!process.env[k]||/YOUR_|placeholder|example\.|invalid/i.test(process.env[k]))
if(missing.length){console.error('Missing build configuration: '+missing.join(', '));process.exit(1)}
function https(k){const u=new URL(process.env[k]);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw new Error('Use a valid HTTPS URL for '+k);return u}
try {
 const supabase=https('EXPO_PUBLIC_SUPABASE_URL'),api=https('EXPO_PUBLIC_API_URL')
 if(!supabase.hostname.endsWith('.supabase.co'))throw new Error('Use the correct Supabase project URL.')
 if(!api.pathname.endsWith('/api/mobile/v1'))throw new Error('Mobile API URL must end in /api/mobile/v1.')
 if(!/^[0-9a-f-]{36}$/i.test(process.env.EXPO_PUBLIC_EAS_PROJECT_ID))throw new Error('Configure the real EAS project UUID.')
 const key=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
 if(key.startsWith('sb_secret_'))throw new Error('Never use a Supabase secret key in mobile builds.')
 if(key.split('.').length===3){const claim=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString());if(claim.role!=='anon')throw new Error('Only the public anon key is allowed.');if(claim.ref&&claim.ref!==supabase.hostname.split('.')[0])throw new Error('Key and Supabase project differ.')}
 else if(!key.startsWith('sb_publishable_'))throw new Error('Use a Supabase publishable or anon key.')
 if(mode==='preview'&&(supabase.hostname.startsWith(productionRef+'.')||api.hostname==='cyient-connect.vercel.app'))throw new Error('Preview builds must target a separate staging backend.')
 if(mode==='production'&&(supabase.hostname!==productionRef+'.supabase.co'||api.hostname!=='cyient-connect.vercel.app'))throw new Error('Production project and API need to match CYIENT Connect.')
 const cfg=JSON.parse(readFileSync(new URL('./app.json',import.meta.url),'utf8'))
 if(!cfg.expo.android.package||!cfg.expo.ios.bundleIdentifier)throw new Error('Configure stable application IDs.')
 console.log(mode+' configuration passes. Native signing and physical-device testing are still required.')
}catch(e){console.error(e.message);process.exit(1)}
