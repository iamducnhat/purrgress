import {test} from 'node:test'
import assert from 'node:assert/strict'
import source from '../contracts/examples/workflow.json' with {type:'json'}
import {extractProcedure,attachProcedure,inspectFlow} from '../lib/workflow.ts'
import {advance,replaceTask} from '../lib/subtasks.ts'
import {fromTemplate,withNextOccurrence} from '../lib/planner-tools.ts'
import {parseProjectPlanJson,validateProjectPlan} from '../lib/plan-validation.ts'
import {projectTemplate,instantiate,templateIssue,replaceBody,procedureTemplate,parseTemplate,readTemplate,mapWords,inferFields} from '../lib/templates.ts'

const task=source.tasks[1]
const valid=plan=>assert.ok(parseProjectPlanJson(JSON.stringify(plan)).plan)
test('chains join without duplicating values or permitting unfinished inputs',()=>{
 valid(source)
 assert.throws(()=>advance(task,'sign',1),/workflow_blocked/)
 let now=advance(task,'screens',4)
 now=advance(now,'cases',3)
 assert.deepEqual(inspectFlow(now.workflow,now.subtasks).waiting('approve').map(n=>n.id),['draw'])
 now=advance(now,'narrow',1)
 const done=advance(now,'sign',1)
 assert.equal(done.status,'done')
 assert.throws(()=>advance(done,'screens',2),/workflow_blocked/)
 assert.equal(advance(advance(done,'sign',0),'cases',1).status,'in_progress')
 const result=withNextOccurrence(source,replaceTask(source,{...done,repeat:'weekly'}))
 valid(result)
 assert.equal(result.tasks.at(-1).startDate,'2027-01-18')
 assert.equal(result.tasks.at(-1).dueDate,'2027-01-24')
 assert.equal(result.tasks.at(-1).subtasks.every(x=>!x.value),true)
 const shifted=fromTemplate(result,'Edition','2027-02-01')
 valid(shifted)
 assert.equal(shifted.tasks[1].startDate,'2027-02-08')
})
test('implicit chain edges participate in cycle checks, dangling and shared controls fail',()=>{
 for(const mutate of [
 t=>t.workflow.nodes[0].dependsOn.push('approve'),
 t=>t.workflow.nodes[1].dependsOn.push('approve'),
 t=>t.workflow.nodes[2].partIds.push('narrow'),
 t=>t.workflow.nodes[1].partIds.push('missing'),
 t=>t.workflow.nodes[1].chainId='absent',
 t=>t.workflow.nodes[2].dependsOn.push('missing'),
 t=>{t.startDate='2027-01-27'},
 t=>{delete t.subtasks}
 ]){
 const plan=structuredClone(source);mutate(plan.tasks[1])
 assert.equal(validateProjectPlan(plan).plan,null)
 }
})
test('attaching the same bundle twice preserves independent ids, controls and revision',()=>{
 const partial=advance(task,'screens',3)
 const recipe=extractProcedure(partial)
 const merged=attachProcedure(partial,recipe)
 const again=attachProcedure(merged,recipe)
 assert.equal(again.workflow.chains.length,6)
 assert.equal(new Set(again.subtasks.map(p=>p.id)).size,12)
 assert.equal(again.subtasks.filter(p=>p.value>0).length,1)
 assert.equal(again.subtasks[0].value,3)
 assert.equal(again.workflow.nodes.at(-1).dependsOn[0],again.workflow.nodes.at(-2).id)
 valid(replaceTask(source,again))
})
test('variables are typed, single-pass and isolated by scope, with numeric controls',()=>{
 const src=projectTemplate(source,'A sample')
 const body=mapWords(src.plan,(s,path)=>path==='/project/name'?'{{client}} · {{end}}':path==='/tasks/1/workflow/nodes/0/title'?'{{client}} · {{frames}}':s)
 const doc=replaceBody(src,body)
 doc.fields=inferFields(body)
 Object.assign(doc.fields[0],{default:'Sample'})
 Object.assign(doc.fields[1],{type:'number',targets:['sketch.screens'],default:'10'})
 readTemplate(doc)
 const options={today:'2027-02-02',start:'2027-02-01',environment:{client:'A'},values:{client:'$&/B',frames:'12'}}
 const p=instantiate(doc,options)
 assert.equal(p.project.name,'$&/B · 2027-03-14')
 assert.equal(p.tasks[1].workflow.nodes[0].title,'$&/B · 12')
 assert.equal(p.tasks[1].subtasks[0].steps,12)
 assert.equal(p.tasks[1].id,'sketch')
 assert.equal(instantiate(doc,{...options,values:{}}).tasks[1].workflow.nodes[0].title,'A · 10')
 assert.equal(doc.plan.tasks[1].subtasks[0].steps,4)
 assert.ok(!JSON.stringify(doc).includes('$&/B'))
 for(const bad of [{client:'{{frames}}'},{frames:'1'},{frames:'NaN'},{frames:'2.5'},{client:''}])assert.throws(()=>instantiate(doc,{...options,values:bad}))
 assert.throws(()=>parseTemplate('{"format":"a","format":"b"}'))
 assert.throws(()=>parseTemplate(JSON.stringify({...doc,environment:options.environment})))
 assert.ok(templateIssue({...doc,fields:[]}))
 assert.ok(templateIssue({...doc,fields:[...doc.fields,...doc.fields]}))
})
test('a standalone recipe omits history and always starts at zero',()=>{
 const doc=procedureTemplate(extractProcedure(advance(task,'screens',1)),'vi','Demo')
 assert.equal(doc.kind,'bundle')
 const r=parseTemplate(JSON.stringify(doc))
 assert.equal(r.procedure.subtasks[0].value,0)
 r.procedure.subtasks[0].value=1
 assert.throws(()=>readTemplate(r))
})

import {libraryOriginals} from '../lib/originals.ts'
import {LANGUAGES} from '../lib/languages.ts'
test('all seven originals start with a complete working example in every interface language',()=>{
 for(const language of LANGUAGES){
 const docs=Object.values(libraryOriginals(language))
 assert.equal(docs.length,7)
 for(const doc of docs){
 assert.equal(doc.language,language)
 assert.equal(templateIssue(doc),null,language+' '+doc.name)
 const plan=instantiate(doc,{today:'2027-01-31',start:'2027-01-31'})
 if('project'in plan)valid(plan)
 assert.ok(!JSON.stringify(plan).includes('{{'))
 }
 }
})
