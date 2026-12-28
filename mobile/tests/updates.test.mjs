import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {VERSION,newerVersion,releaseFromGitHub,RELEASE_REPO,checkUpdate} from '../updates.ts'
test('installed version matches the package and build',()=>{
 const app=JSON.parse(readFileSync(new URL('../app.json',import.meta.url),'utf8'))
 assert.equal(VERSION,app.expo.version)
 const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
 assert.equal(VERSION,pkg.version)
 assert.ok(Number.isInteger(app.expo.android.versionCode)&&app.expo.android.versionCode>=4)
 assert.equal(newerVersion('2.10.0','2.2.0'),true)
 assert.equal(newerVersion('2.1.9','2.2.0'),false)
 assert.equal(newerVersion('2.2.0','2.2.0'),false)
})
test('only a newer official Android release with the exact APK is offered',()=>{
 const tag='android-v2.3.0',url='https://github.com/'+RELEASE_REPO+'/releases/download/'+tag+'/CYIENT-Connect.apk'
 const good={tag_name:tag,draft:false,prerelease:false,body:'Update',assets:[{name:'CYIENT-Connect.apk',browser_download_url:url}]}
 assert.deepEqual(releaseFromGitHub(good,'2.2.0'),{version:'2.3.0',url,notes:'Update'})
 assert.equal(releaseFromGitHub({...good,prerelease:true},'2.2.0'),null)
 assert.equal(releaseFromGitHub({...good,tag_name:'android-v2.2.0'}),null)
 assert.equal(releaseFromGitHub({...good,assets:[{name:'CYIENT-Connect.apk',browser_download_url:'https://evil.example/app.apk'}]},'2.2.0'),null)
})
test('offline/network failures do not report a false update',async()=>{
 assert.equal(await checkUpdate(VERSION,async()=>({status:404,ok:false})),null)
 await assert.rejects(()=>checkUpdate(VERSION,async()=>({status:503,ok:false})),/Unable/)
})

test('v2.3.0 users are offered the exact v2.4.0 APK',()=>{
 const tag='android-v2.4.0',url='https://github.com/'+RELEASE_REPO+'/releases/download/'+tag+'/CYIENT-Connect.apk'
 const release={tag_name:tag,draft:false,prerelease:false,assets:[{name:'CYIENT-Connect.apk',browser_download_url:url}]}
 assert.equal(releaseFromGitHub(release,'2.3.0').version,'2.4.0')
 assert.equal(releaseFromGitHub(release,'2.4.0'),null)
})
