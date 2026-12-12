const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync('js/answers.js', 'utf8');
const context = vm.createContext({ console, T: {}, qs: () => context.questions, DB: { store: { subjects: [{id:'s1',name_bn:'বিষয়'}] }, refreshBank: async()=>{} }, subj: () => ({name_bn:'বিষয়'}), download: (name, content) => { context.file = {name,content}; }, toast:()=>{}, AUTH: { client: { rpc: async (_, args) => { context.payload = args; return {data:{updated:args.p_rows.length},error:null};} } }, questions: [] });
vm.runInContext(`const TYPE = { very_short:{label:'অতি সংক্ষিপ্ত',short:'অতি সংক্ষিপ্ত',section:'অতি সংক্ষিপ্ত প্রশ্নোত্তর',extraSection:'অতিরিক্ত অতি সংক্ষিপ্ত প্রশ্নোত্তর'}, short:{label:'সংক্ষিপ্ত',short:'সংক্ষিপ্ত',section:'সংক্ষিপ্ত প্রশ্নোত্তর',extraSection:'অতিরিক্ত সংক্ষিপ্ত প্রশ্নোত্তর'}, broad:{label:'রচনামূলক',short:'রচনামূলক'}, practical:{label:'ব্যবহারিক (Practical)',short:'ব্যবহারিক'}, mcq:{label:'নৈর্ব্যক্তিক (MCQ)',short:'MCQ'} }; const typeLabel = q => (q.is_extra ? 'অতিরিক্ত ' : '') + (TYPE[q.base_type]?.label || q.base_type || '');`, context);
vm.runInContext(code, context);
const run = source => vm.runInContext(source, context);
context.questions = [
  {id:'q1',subject_id:'s1',chapter_id:'c1',chapter_num:1,chapter_title:'অধ্যায় ১',q_no:1,base_type:'short',is_extra:false,question_bn:'একই প্রশ্ন?',answer_bn:''},
  {id:'q2',subject_id:'s1',chapter_id:'c1',chapter_num:1,chapter_title:'অধ্যায় ১',q_no:1,base_type:'broad',is_extra:false,question_bn:'একই প্রশ্ন?',answer_bn:''},
  {id:'q3',subject_id:'s1',chapter_id:'c1',chapter_num:1,chapter_title:'অধ্যায় ১',q_no:2,base_type:'short',is_extra:true,question_bn:'অতিরিক্ত প্রশ্ন?',answer_bn:''}
];
assert.equal(run(`matchAnswerRows([{question_bn:'একই প্রশ্ন?',answer_bn:'উত্তর'}])[0].reason`),'একাধিক প্রশ্ন মিলে গেছে — id দিন');
assert.equal(run(`matchAnswerRows([{subject:'বিষয়',chapter:'অধ্যায় ১',q_no:'1',question_type:'রচনামূলক',answer_bn:'উত্তর'}])[0].question.id`),'q2');
assert.equal(run(`matchAnswerRows([{question_bn:'অতিরিক্ত প্রশ্ন?',type:'extra:short',answer_bn:'উত্তর'}])[0].question.id`),'q3');
assert.equal(run(`matchAnswerRows([{id:'q1',question_type:'broad',answer_bn:'উত্তর'}])[0].reason`),'প্রশ্নের ধরন মিলছে না');
assert.equal(run(`matchAnswerRows([{id:'q1',question_type:'nonsense',answer_bn:'উত্তর'}])[0].reason`),'প্রশ্নের ধরন বোঝা যায়নি');
assert.equal(run(`matchAnswerRows([{id:'bad',question_bn:'অতিরিক্ত প্রশ্ন?',answer_bn:'উত্তর'}])[0].question`),null);
assert.equal(run(`matchAnswerRows([{id:'q1',answer_bn:'উত্তর'}])[0].reason`),'');
assert.equal(run(`matchAnswerRows(parseCSV('id,question_type,answer_bn\\nq3,"অতিরিক্ত সংক্ষিপ্ত","উত্তর, ঠিক"').rows)[0].answer_bn`),'উত্তর, ঠিক');
run('downloadAnswerTemplate()');
assert.match(context.file.content.split('\r\n')[0],/question_type/);
assert.match(context.file.content,/অতিরিক্ত সংক্ষিপ্ত/);
assert.equal(run('parseCSV(file.content).rows.length'),3);
context.questions = Array.from({length:730},(_,i)=>({...context.questions[0],id:'id'+i}));
run('downloadAnswerTemplate()');assert.equal(run('parseCSV(file.content).rows.length'),730);
(async()=>{await run(`uploadAnswers(matchAnswerRows([{id:'id0',question_type:'short',answer_bn:'Answer'}]))`);assert.deepEqual(Object.keys(context.payload.p_rows[0]).sort(),['answer_bn','answer_en','id']);console.log('PASS: CSV type, safe matching, legacy rows, complete template, answer-only upload');})().catch(e=>{console.error(e);process.exit(1)});
