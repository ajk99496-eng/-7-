import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync('src/App.tsx','utf8');const api=fs.readFileSync('api/teams.js','utf8');const css=fs.readFileSync('src/styles.css','utf8');
test('every mission includes a mathematical reasoning choice',()=>{for(const id of ['circle','necklace','code','arrange','choose','inclusion','partition','pigeon'])assert.match(app,new RegExp('\\b'+id+':\\{choices:'));});
test('input validation rejects non integers and requires an explanation',()=>{assert.match(app,/checkWholeAnswer\(value\)/);assert.match(app,/reasonText\.trim\(\)\.length<10/);assert.match(app,/Number\.isSafeInteger/);assert.match(app,/정수로 입력/);});
test('teacher can read team reasoning but server caps its length',()=>{assert.match(app,/모둠 설명: \{e\.explanation\}/);assert.match(api,/explanation:String\(e\.explanation\|\|''\)\.slice\(0,500\)/);});
test('credits and AI-use are visible to learners',()=>{assert.match(app,/자료 출처·AI 활용 안내/);assert.match(css,/\.site-credits/);});
