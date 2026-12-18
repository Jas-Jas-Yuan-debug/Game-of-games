import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest,preload} from './resources.mjs';

for (const name of ['geographygoldminer','barramanv3']) {
  test(name+' serves only preloaded game resources',async()=>{
    const responses=await preload(name);
    const request=(url,method='GET')=>handleRequest(responses,{
      request:()=>({url:()=>url,method:()=>method}),
      abort:()=>null,fulfill:response=>response.body
    });
    const base='http://localhost/'+name+'/';
    assert.ok(request(base+'index.html').includes('<html'));
    assert.ok(request('http://localhost/autopilot.js'));
    assert.ok(request(base+'policy.js'));
    assert.equal(request(base+'policy.js','POST'),null);
    for (const url of ['http://localhost//example.js',base+'unlisted.css',
        'https://example.org/'+name+'/index.html',base+'index.html?ignored',
        'http://localhost/blackline/index.html',base+'%2fexample.js']) {
      assert.equal(request(url),null);
    }
  });
}
test('unlisted game rejected before reading',()=>assert.rejects(preload('unknown')));
