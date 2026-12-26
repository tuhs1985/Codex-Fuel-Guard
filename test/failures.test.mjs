import test from 'node:test';
test('Windows TAP reports only bounded launcher codes and numeric data',()=>{
  assert.deepEqual(failures("not ok 2 - x\r\n    actual: 5\r\n    error: FG_LAUNCH_1 private\r\n  ...\r\n"),
    [{locations:[],actual:5,launcher:'FG_LAUNCH_1'}]);
});
import assert from 'node:assert/strict';
import {failures} from '../scripts/failures.mjs';
test('CI failure details preserve locations without private TAP content',()=>{
  assert.deepEqual(failures("not ok 7 - secret\n  ---\n    location: 'C:\\Users\\private\\test\\stress\\x.mjs:23:1'\n    code: 'ERR_ASSERTION'\n    actual: 42\n    expected: 'secret'\n    stack: /private/src/core.mjs:2:4\n  ...\n"),[
    {locations:['test/stress/x.mjs:23:1','src/core.mjs:2:4'],code:'ERR_ASSERTION',actual:42}]);
});
