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

test('in-app installer only accepts newer official release URLs and a valid APK checksum',async()=>{
 const {updateDownloadURLs,parseReleaseChecksum}=await import('../updates.ts')
 const release={version:'2.6.0',url:'https://github.com/'+RELEASE_REPO+'/releases/download/android-v2.6.0/CYIENT-Connect.apk',notes:''}
 assert.equal(updateDownloadURLs(release,'2.5.0').checksum,'https://github.com/'+RELEASE_REPO+'/releases/download/android-v2.6.0/SHA256SUMS.txt')
 assert.throws(()=>updateDownloadURLs({...release,url:'https://example.com/download.apk'},'2.5.0'),/Invalid/)
 assert.throws(()=>updateDownloadURLs(release,'2.6.0'),/not a newer/)
 const h='a'.repeat(64)
 assert.equal(parseReleaseChecksum(h+'  release/CYIENT-Connect.apk\n'),h)
 assert.equal(parseReleaseChecksum(h.toUpperCase()+' *CYIENT-Connect.apk'),h)
 assert.throws(()=>parseReleaseChecksum(h+'  unknown.apk'),/checksum/)
 assert.throws(()=>parseReleaseChecksum(h+' CYIENT-Connect.apk\n'+h+' CYIENT-Connect.apk'),/checksum/)
})

test('temporary native transfer failures retry and recover, while repeated failure is bounded',async()=>{
 const {retryTransfer}=await import('../updates.ts')
 let calls=0,waits=[]
 assert.equal(await retryTransfer(async()=>{if(++calls<3)throw Error('request cancelled');return 'verified'},3,async ms=>{waits.push(ms)}),'verified')
 assert.deepEqual(waits,[1000,2000])
 calls=0
 await assert.rejects(()=>retryTransfer(async()=>{calls++;throw Error('offline')},2,async()=>{}),/offline/)
 assert.equal(calls,2)
})
test('2.6.0 users can update to 2.6.1 with the exact official download',()=>{
 const tag='android-v2.6.1',url='https://github.com/'+RELEASE_REPO+'/releases/download/'+tag+'/CYIENT-Connect.apk'
 assert.equal(releaseFromGitHub({tag_name:tag,draft:false,prerelease:false,assets:[{name:'CYIENT-Connect.apk',browser_download_url:url}]},'2.6.0').url,url)
})

test('private 2.9.0 pilot is offered the newer official 2.9.1 signed update',()=>{
 const tag='android-v2.9.1',url='https://github.com/'+RELEASE_REPO+'/releases/download/'+tag+'/CYIENT-Connect.apk'
 const release={tag_name:tag,draft:false,prerelease:false,assets:[{name:'CYIENT-Connect.apk',browser_download_url:url}]}
 assert.equal(releaseFromGitHub(release,'2.9.0').version,'2.9.1')
 assert.equal(releaseFromGitHub(release,'2.9.1'),null)
})

test('2.9.1 receives the next permanently signed pilot release',()=>{
 const tag='android-v2.9.2',url='https://github.com/'+RELEASE_REPO+'/releases/download/'+tag+'/CYIENT-Connect.apk'
 const release={tag_name:tag,draft:false,prerelease:false,assets:[{name:'CYIENT-Connect.apk',browser_download_url:url}]}
 assert.equal(releaseFromGitHub(release,'2.9.1').version,'2.9.2')
 assert.equal(releaseFromGitHub(release,'2.9.2'),null)
})

test('2.9.2 receives only the official 2.9.3 APK and 2.9.3 is not offered its own release',()=>{
 const tag='android-v2.9.3',url='https://github.com/'+RELEASE_REPO+'/releases/download/'+tag+'/CYIENT-Connect.apk'
 const release={tag_name:tag,draft:false,prerelease:false,assets:[{name:'CYIENT-Connect.apk',browser_download_url:url}]}
 assert.equal(releaseFromGitHub(release,'2.9.2').url,url)
 assert.equal(releaseFromGitHub(release,'2.9.3'),null)
})
test('2.10.0 ships without the third-party crash monitoring SDK',()=>{
 const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
 const lock=JSON.parse(readFileSync(new URL('../package-lock.json',import.meta.url),'utf8'))
 const app=JSON.parse(readFileSync(new URL('../app.json',import.meta.url),'utf8'))
 assert.equal(lock.version,pkg.version)
 assert.equal(lock.packages[''].version,pkg.version)
 assert.equal(app.expo.android.versionCode,16)
 assert.equal(app.expo.version,'2.10.0')
 assert.equal(Object.keys(lock.packages).some(name=>/sentry/i.test(name)),false)
 assert.equal(JSON.stringify(app.expo.plugins).includes('@sentry/'),false)
})

test('published 2.9.3 can upgrade to the exact next official release, not a draft candidate',()=>{
 const tag='android-v2.10.0',url='https://github.com/'+RELEASE_REPO+'/releases/download/'+tag+'/CYIENT-Connect.apk'
 const release={tag_name:tag,draft:false,prerelease:false,assets:[{name:'CYIENT-Connect.apk',browser_download_url:url}]}
 assert.equal(releaseFromGitHub(release,'2.9.3').url,url)
 assert.equal(releaseFromGitHub({...release,draft:true},'2.9.3'),null)
 assert.equal(releaseFromGitHub({...release,prerelease:true},'2.9.3'),null)
 assert.equal(releaseFromGitHub(release,'2.10.0'),null)
})
