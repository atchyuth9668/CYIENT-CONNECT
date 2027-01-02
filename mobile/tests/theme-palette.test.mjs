import test from 'node:test'
import assert from 'node:assert/strict'
import {light,dark} from '../themePalette.ts'
const luminance=v=>{const q=v.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return q[0]*.2126+q[1]*.7152+q[2]*.0722}
const contrast=(a,b)=>{const pair=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (pair[0]+.05)/(pair[1]+.05)}
test('core text, action and status colors maintain readable contrast in both themes',()=>{
 for(const c of [light,dark])for(const [fg,bg] of [['ink','surface'],['ink','bg'],['muted','surface'],['muted','bg'],['muted','surfaceAlt'],['primary','surface'],['primary','primarySoft'],['onPrimary','primary'],['heroText','navy'],['heroMuted','navy'],['success','successSoft'],['warning','warningSoft'],['danger','dangerSoft']]){
  assert.ok(contrast(c[fg],c[bg])>=4.5,fg+' on '+bg+' in '+(c.dark?'dark':'light')+' theme: '+contrast(c[fg],c[bg]))
 }
})
