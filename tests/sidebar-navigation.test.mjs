import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createRequire} from 'node:module'

const require=createRequire(import.meta.url)
const source=fs.readFileSync(new URL('../src/components/sidebar.tsx',import.meta.url),'utf8')
const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const exports={}
const dependencies={
  'next/navigation':{usePathname:()=>'/dashboard/attendance'},
  'next/link':{default:({children,...props})=>React.createElement('a',props,children)},
}
vm.runInNewContext(code,{exports,require:id=>dependencies[id]??require(id)})

function render(role){
  return renderToStaticMarkup(React.createElement(exports.Sidebar,{role}))
}

test('trainer sidebar shows My Attendance in desktop navigation and includes the mobile shortcut',()=>{
  const html=render('trainer')
  assert.match(html,/My Attendance/)
  assert.doesNotMatch(html,/Trainer attendance/i)
  assert.equal((html.match(/href="\/dashboard\/attendance"/g)??[]).length,2)
  assert.match(html,/href="\/dashboard\/attendance" aria-current="page"/)
})

test('admin sidebar keeps Trainer attendance and service providers have neither attendance link',()=>{
  const admin=render('admin')
  assert.match(admin,/Trainer attendance/)
  assert.doesNotMatch(admin,/My Attendance/)
  assert.equal((admin.match(/href="\/dashboard\/attendance"/g)??[]).length,2)
  assert.doesNotMatch(render('service_provider'),/My Attendance|Trainer attendance|href="\/dashboard\/attendance"/i)
})

test('breadcrumbs and quick links use the role-specific attendance label',()=>{
  for(const [role,label] of [['admin','Trainer attendance'],['trainer','My Attendance']]){
    assert.equal(exports.activeNavigation('/dashboard/attendance',role).name,label)
    assert.equal(exports.activeNavigation('/dashboard/attendance/history',role).name,label)
    const shortcuts=exports.navItems.filter(item=>item.href==='/dashboard/attendance'&&item.roles.includes(role))
    assert.equal(shortcuts.length,1)
    assert.equal(shortcuts[0].name,label)
  }
  assert.equal(exports.activeNavigation('/dashboard/attendance','service_provider').href,'/dashboard')
})
