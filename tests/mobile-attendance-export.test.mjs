import test from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import {attendanceExport,reportTables} from '../src/lib/mobile-attendance-export.ts'
const base={trainer_id:'a',school_id:'school',trainer_name:'=SAMPLE',school_name:'School',attendance_date:'2026-12-01',status:'regularized',request_status:'approved',is_working:true,on_leave:false,late_arrival:true,early_departure:false,check_in_time:'2026-12-01T04:30:00Z',effective_in:'2026-12-01T04:00:00Z',duration_minutes:420}
const month={month_start:'2026-12-01',rows:[base,{...base,trainer_id:'b',trainer_name:'Other',status:'absent',check_in_time:null,duration_minutes:null}],requests:[]}
test('monthly export uses canonical policy and filters selected staff',async()=>{
 assert.equal(reportTables(month,[])[0].rows.length,2)
 const tables=reportTables(month,['a'])
 assert.equal(tables[0].rows.length,1);assert.equal(tables[1].rows[0][4],'10:00');assert.equal(tables[1].rows[0][6],'09:30')
 const bytes=await attendanceExport(month,['a'],'xlsx'),book=new ExcelJS.Workbook()
 await book.xlsx.load(bytes);assert.equal(book.worksheets.length,3)
 assert.equal(book.getWorksheet('Summary').getCell('A2').value,'=SAMPLE')
 assert.equal(book.getWorksheet('Summary').rowCount,2)
 assert.equal(Buffer.from(await attendanceExport(month,[],'pdf')).subarray(0,4).toString(),'%PDF')
 assert.equal(await attendanceExport(month,['missing'],'pdf'),null)
})
