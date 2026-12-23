import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseRosterCsv,csvCell,stockStatus,date,isOverdue,assessmentInput} from '../src/lib/operations.ts'
test('CSV parser preserves leading zeroes, quote escaping and comma-containing names',()=>{
 assert.deepEqual(parseRosterCsv('\uFEFFroll_number,full_name\r\n001,"Rao, Anu"\r\n002,"S. ""Sam"""'),[{roll_number:'001',full_name:'Rao, Anu'},{roll_number:'002',full_name:'S. "Sam"'}])
})
test('CSV rejects malformed, duplicate or unsupported input',()=>{
 for(const s of ['name,roll\nA,1','full_name,roll_number\nA,01\nB,01','full_name,roll_number\n"A,01','full_name,roll_number\n"A"x,01','full_name,roll_number\nA,1,2']) assert.throws(()=>parseRosterCsv(s))
})
test('CSV exports escape spreadsheet formulas',()=>{assert.equal(csvCell('=1+1'),'"\'=1+1"');assert.equal(csvCell('A "B"'),'"A ""B"""')})
test('usable stock, calendar validation, due date and assessment validation',()=>{
 assert.equal(stockStatus({quantity:5,damaged:3,minimum_stock:3,archived:false}),'Low stock')
 assert.equal(stockStatus({quantity:5,damaged:3,minimum_stock:3,archived:true}),'Archived')
 assert.equal(date.safeParse('2027-02-29').success,false)
 assert.equal(isOverdue('2026-12-01','reported','2026-12-02'),true)
 assert.equal(isOverdue('2026-12-01','approved','2026-12-02'),false)
 assert.equal(assessmentInput.safeParse({score:6}).success,false)
})
