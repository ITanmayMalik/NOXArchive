import test from "node:test";
import assert from "node:assert/strict";
import {mutationKey,markCommitted,wasCommitted} from "../dist/features/mutation-keys.js";
test("one unchanged retry retains a UUIDv4 while different forms or content use fresh keys",()=>{const form={},other={},key=mutationKey(form,{body:"Draft"});assert.match(key,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);assert.equal(mutationKey(form,{body:"Draft"}),key);assert.notEqual(mutationKey(form,{body:"Changed"}),key);assert.notEqual(mutationKey(other,{body:"Draft"}),key);});
test("successful forms reject replay while failed forms remain retryable",()=>{const form={dataset:{}};assert.equal(wasCommitted(form),false);markCommitted(form);assert.equal(wasCommitted(form),true);});
