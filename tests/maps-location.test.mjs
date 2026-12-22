import test from 'node:test'
import assert from 'node:assert/strict'
import {extractMapsCoordinates,resolveMapsLocation,validateMapsUrl} from '../src/lib/maps-location.ts'
const expected={latitude:17.71,longitude:83.31}
test('extracts coordinates from Google Maps query and pin URLs',()=>{
  assert.deepEqual(extractMapsCoordinates('https://maps.google.com/?q=17.71,83.31'),expected)
  assert.deepEqual(extractMapsCoordinates('https://www.google.com/maps/search/?api=1&query=17.71%2C83.31'),expected)
  assert.deepEqual(extractMapsCoordinates('https://www.google.co.in/maps/place/School/@17.7,83.3,17z/data=!3d17.71!4d83.31'),expected)
  assert.deepEqual(extractMapsCoordinates('https://www.google.com/maps/@17.71,83.31,17z'),expected)
  assert.equal(extractMapsCoordinates('https://www.google.com/maps?q=91,181'),null)
})
test('validates Google origin, HTTPS and excludes directions',()=>{
  for(const url of ['http://maps.google.com/?q=17.71,83.31','https://www.google.com.evil.test/maps?q=17.71,83.31','https://maps.app.goo.gl@evil.test/a','https://goo.gl/anything','https://www.google.com/maps/dir/A/B','https://www.google.com:8080/maps?q=17.71,83.31'])
    assert.throws(()=>validateMapsUrl(url))
})
test('expands short sharing links through safe redirect',async()=>{
  let calls=0
  const mock=async (url,opts)=>{
    calls++;assert.equal(opts.redirect,'manual')
    assert.equal(url,'https://maps.app.goo.gl/example')
    return new Response(null,{status:302,headers:{location:'https://www.google.com/maps/place/School/data=!3d17.71!4d83.31'}})
  }
  assert.deepEqual(await resolveMapsLocation('https://maps.app.goo.gl/example',mock),expected)
  assert.equal(calls,1)
})
test('blocks non-Google redirects and does not invent missing coordinates',async()=>{
  let calls=0
  await assert.rejects(resolveMapsLocation('https://maps.app.goo.gl/example',async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://example.com/private'}})}),/Could not read/)
  assert.equal(calls,1)
  await assert.rejects(resolveMapsLocation('https://www.google.com/maps/place/School'),/Could not read/)
})

const suppliedShare='https://maps.app.goo.gl/syntheticExample?g_st=ac'
const schoolFeature='0x123456789abcdef:0xabcdef0123456789'
const schoolCid='12379813738877118345'
const schoolPlace='https://www.google.com/maps/place/Example+School/data=!4m2!3m1!1s'+schoolFeature+'!18m1!1e1'
const schoolPoint={latitude:17.71,longitude:83.31}
const schoolEmbed='https://www.google.com/maps/embed?origin=mfe&pb=!1m3!3m2!1m1!4s'+schoolCid+'!3m1!1sen!5m1!1sen'
const schoolEntry=[schoolFeature,'Example School, Example City',[schoolPoint.latitude,schoolPoint.longitude],schoolCid]
const anotherEntry=['0x123:0x456','Nearby school',[17.4620672,78.4039936],String(0x456)]
function embedPage(entries=[schoolEntry]){
  // Minimal fixture of Google's actual place-record shape, plus an unrelated
  // viewport and a nearby place. Do not extract either unrelated coordinate.
  return new Response('<html><script>function onEmbedLoad(){initEmbed('+JSON.stringify([null,[[243580.846,78.4039936,17.4620672]],entries,anotherEntry])+');}</script></html>',{headers:{'content-type':'text/html; charset=UTF-8'}})
}
test('resolves an Android sharing link with a place identifier and no coordinates',async()=>{
  const calls=[]
  const mock=async(url,opts)=>{
    calls.push(url);assert.equal(opts.redirect,'manual')
    if(url===suppliedShare)return new Response(null,{status:302,headers:{location:schoolPlace+'?g_st=ac'}})
    if(url==='https://www.google.com/maps?cid='+schoolCid+'&output=embed&hl=en')return new Response(null,{status:301,headers:{location:schoolEmbed}})
    if(url===schoolEmbed)return embedPage()
    throw new Error('Unexpected outbound request')
  }
  assert.deepEqual(await resolveMapsLocation(suppliedShare,mock),schoolPoint)
  assert.equal(calls.length,3)
})
test('full place and CID links are resolved without mistakenly using a map viewport',async()=>{
  const viewport='https://www.google.com/maps/place/School/@17.4620672,78.4039936,15z/data=!1s'+schoolFeature
  assert.equal(extractMapsCoordinates(viewport),null)
  const mock=async url=>{assert.equal(new URL(url).searchParams.get('cid'),schoolCid);return embedPage()}
  assert.deepEqual(await resolveMapsLocation(viewport,mock),schoolPoint)
  assert.deepEqual(await resolveMapsLocation('https://maps.google.com/maps?cid='+schoolCid,mock),schoolPoint)
  assert.equal(extractMapsCoordinates('https://www.google.com/maps/place/School/@17.4620672,78.4039936,15z'),null)
})
test('rejects unrelated place identities, conflicting positions, and page centre only',async()=>{
  for(const rows of [[anotherEntry],[[schoolFeature,'School',[91,83.31],schoolCid]], [schoolEntry,[schoolFeature,'School',[17,82],schoolCid]], [[schoolFeature,'School',[17.71,83.31],'12345']]]){
    await assert.rejects(resolveMapsLocation(schoolPlace,async()=>embedPage(rows)),/Could not read/)
  }
  await assert.rejects(resolveMapsLocation(schoolPlace,async()=>new Response('<html><meta content="https://maps.google.com/maps/api/staticmap?center=17.4620672,78.4039936"></html>',{headers:{'content-type':'text/html'}})),/Could not read/)
})
test('embed redirects cannot escape the Google allowlist or change the selected CID',async()=>{
  for(const location of ['https://evil.example/maps/embed?pb=!4s'+schoolCid,'https://www.google.com/maps/embed?pb=!4s1','https://www.google.com@evil.example/maps/embed?pb=!4s'+schoolCid]){
    let calls=0
    await assert.rejects(resolveMapsLocation(schoolPlace,async()=>{calls++;return new Response(null,{status:301,headers:{location}})}),/Could not read/)
    assert.equal(calls,1)
  }
})
test('embed parser bounds downloads, rejects non-HTML and leaves ambiguous CIDs unresolved',async()=>{
  await assert.rejects(resolveMapsLocation(schoolPlace,async()=>new Response('a'.repeat(270000),{headers:{'content-type':'text/html'}})),/Could not read/)
  await assert.rejects(resolveMapsLocation(schoolPlace,async()=>new Response('initEmbed([])',{headers:{'content-type':'application/octet-stream'}})),/Could not read/)
  let calls=0
  await assert.rejects(resolveMapsLocation(schoolPlace+'?cid=123',async()=>{calls++;return embedPage()}),/Could not read/)
  assert.equal(calls,0)
})
